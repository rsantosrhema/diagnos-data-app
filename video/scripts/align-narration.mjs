// Extrai os tempos por palavra da narração com o whisper.cpp (timestamps DTW) e casa cada
// palavra transcrita com o texto EXATO do roteiro (src/data/narration.json).
// Saída: src/data/words-<versão>.json, que alimenta src/timeline.ts.
//
// Funciona igual para a narração provisória (TTS) e para a locução real: basta trocar
// public/audio/narration-<versão>.wav e rodar `npm run align`.
//
// Variáveis: WHISPER_MODEL (caminho do .bin; padrão whisper.cpp/ggml-large-v3-turbo.bin),
//            WHISPER_DTW (preset do DTW; padrão large.v3.turbo).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "whisper.cpp/build/bin/whisper-cli");
const MODEL = process.env.WHISPER_MODEL ?? join(ROOT, "whisper.cpp/ggml-large-v3-turbo.bin");
const DTW = process.env.WHISPER_DTW ?? "large.v3.turbo";
const VARIANTS = (process.env.VARIANTS ?? "vertical,linkedin").split(",");
const narration = JSON.parse(readFileSync(join(ROOT, "src/data/narration.json"), "utf8"));

for (const f of [CLI, MODEL]) if (!existsSync(f)) throw new Error(`não encontrado: ${f} (ver README, "Narração")`);

// ── WAV ────────────────────────────────────────────────────────────────────
function readWav(file) {
  const buf = readFileSync(file);
  let offset = 12;
  let fmt = null;
  while (offset < buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      fmt = { channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    } else if (id === "data") {
      if (!fmt || fmt.bits !== 16) throw new Error(`${file}: use WAV PCM 16 bits`);
      const frames = size / 2 / fmt.channels;
      const mono = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < fmt.channels; c++) sum += buf.readInt16LE(body + (i * fmt.channels + c) * 2);
        mono[i] = sum / fmt.channels / 32768;
      }
      return { rate: fmt.rate, samples: mono };
    }
    offset = body + size + (size % 2);
  }
  throw new Error(`${file}: WAV sem bloco data`);
}

// Reamostra para 16 kHz (média por janela, suficiente para reconhecimento de fala)
function resample16k({ rate, samples }) {
  const ratio = rate / 16000;
  const out = new Float32Array(Math.floor(samples.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.max(a + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = a; j < b; j++) sum += samples[j] ?? 0;
    out[i] = sum / (b - a);
  }
  return out;
}

function wav16k(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

// Trechos de fala separados por pausas: o DTW do Whisper erra perto de pausas longas,
// então cada trecho é transcrito sozinho e o erro não atravessa a pausa.
const HOP = 160; // 10 ms a 16 kHz
const SILENCE_RMS = 0.006;
const MIN_PAUSE_FRAMES = 12; // 120 ms
const PAD = 0.06;

function speechMask(samples) {
  const frames = Math.floor(samples.length / HOP);
  const mask = new Uint8Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) e += samples[i] * samples[i];
    mask[f] = Math.sqrt(e / HOP) > SILENCE_RMS ? 1 : 0;
  }
  return mask;
}

function speechChunks(mask) {
  const chunks = [];
  let f = 0;
  while (f < mask.length) {
    while (f < mask.length && !mask[f]) f++;
    if (f >= mask.length) break;
    const start = f;
    let quiet = 0;
    while (f < mask.length && quiet < MIN_PAUSE_FRAMES) {
      quiet = mask[f] ? 0 : quiet + 1;
      f++;
    }
    chunks.push({ start: (start * HOP) / 16000, end: ((f - quiet) * HOP) / 16000 });
  }
  return chunks;
}

// ── Texto ──────────────────────────────────────────────────────────────────
// Formas faladas que o Whisper costuma escrever de outro jeito
const SPOKEN = { pra: "para", rhema: "rema" };

function norm(word) {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Palavras do roteiro: o texto de exibição e as formas faladas que o Whisper pode devolver
function scriptWords(variant) {
  const words = [];
  for (const line of narration.lines) {
    if (line.variants && !line.variants.includes(variant)) continue;
    line.text.split(/\s+/).filter(Boolean).forEach((text, index) => {
      const bare = text.replace(/[.,:;?!…]+$/, "");
      const spoken = SPOKEN[norm(bare)] ?? bare.replace(/-/g, " ");
      words.push({ line: line.id, index, text, keys: spoken.split(/\s+/).map(norm).filter(Boolean) });
    });
  }
  return words;
}

// ── Whisper ────────────────────────────────────────────────────────────────
function transcribe(samples, dir) {
  const chunks = speechChunks(speechMask(samples));
  const files = chunks.map((c, i) => {
    const a = Math.max(0, Math.floor((c.start - PAD) * 16000));
    const b = Math.min(samples.length, Math.ceil((c.end + PAD) * 16000));
    const file = join(dir, `chunk-${String(i).padStart(3, "0")}.wav`);
    writeFileSync(file, wav16k(samples.subarray(a, b)));
    return { file, offset: a / 16000, ...c };
  });
  execFileSync(
    CLI,
    ["-m", MODEL, "-l", "pt", "-ojf", "-dtw", DTW, "-np", "-mc", "0", ...files.flatMap((f) => ["-f", f.file])],
    { stdio: ["ignore", "ignore", "pipe"], maxBuffer: 64 * 1024 * 1024 },
  );
  const words = [];
  for (const chunk of files) {
    const json = JSON.parse(readFileSync(`${chunk.file}.json`, "utf8"));
    const local = [];
    for (const seg of json.transcription) {
      for (const tok of seg.tokens) {
        if (tok.text.startsWith("[_")) continue;
        const start = chunk.offset + (tok.t_dtw >= 0 ? tok.t_dtw * 10 : tok.offsets.from) / 1000;
        const end = chunk.offset + tok.offsets.to / 1000;
        if (tok.text.startsWith(" ") || local.length === 0) local.push({ raw: tok.text.trim(), start, end });
        else {
          const w = local[local.length - 1];
          w.raw += tok.text;
          w.end = end;
        }
      }
    }
    // Dentro do trecho: nenhuma palavra começa antes da fala nem termina depois dela
    for (const w of local) {
      w.start = Math.min(Math.max(w.start, chunk.start), chunk.end - 0.05);
      w.end = Math.min(Math.max(w.end, w.start + 0.05), chunk.end);
    }
    words.push(...local);
  }
  return {
    chunks,
    words: words.map((w) => ({ ...w, key: norm(w.raw) })).filter((w) => w.key.length > 0),
  };
}

function levenshtein(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

// ── Alinhamento (programação dinâmica sobre as chaves normalizadas) ─────────
function align(script, asr, chunks = []) {
  const flat = [];
  script.forEach((w, wi) => w.keys.forEach((key, ki) => flat.push({ wi, ki, key })));
  const n = flat.length;
  const m = asr.length;
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const move = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 1; i <= n; i++) { cost[i][0] = i; move[i][0] = 1; }
  for (let j = 1; j <= m; j++) { cost[0][j] = j; move[0][j] = 2; }
  const sim = (a, b) => {
    if (a === b) return 0;
    const ratio = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
    return ratio >= 0.6 ? 0.4 : 1.3;
  };
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = cost[i - 1][j - 1] + sim(flat[i - 1].key, asr[j - 1].key);
      const up = cost[i - 1][j] + 1;
      const left = cost[i][j - 1] + 1;
      const best = Math.min(diag, up, left);
      cost[i][j] = best;
      move[i][j] = best === diag ? 0 : best === up ? 1 : 2;
    }
  }
  const matchOf = new Array(n).fill(null);
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const mv = move[i][j];
    if (i > 0 && j > 0 && mv === 0) {
      if (sim(flat[i - 1].key, asr[j - 1].key) < 1) matchOf[i - 1] = j - 1;
      i--; j--;
    } else if (i > 0 && (j === 0 || mv === 1)) i--;
    else j--;
  }

  const out = script.map((w) => ({ line: w.line, index: w.index, text: w.text, start: null, end: null, matched: false }));
  flat.forEach((f, k) => {
    const j = matchOf[k];
    if (j === null) return;
    const o = out[f.wi];
    o.start = o.start === null ? asr[j].start : Math.min(o.start, asr[j].start);
    o.end = o.end === null ? asr[j].end : Math.max(o.end, asr[j].end);
    o.matched = true;
  });
  // Palavras sem par no Whisper: distribuídas entre os vizinhos casados
  for (let i = 0; i < out.length; i++) {
    if (out[i].start !== null) continue;
    let a = i - 1;
    while (a >= 0 && out[a].start === null) a--;
    let b = i;
    while (b < out.length && out[b].start === null) b++;
    let t0 = a >= 0 ? out[a].end : 0;
    // se há um trecho de fala que começa depois da palavra anterior, as palavras sem par começam nele
    const t1Guess = b < out.length ? out[b].start : Infinity;
    const onset = chunks.find((c) => c.start >= t0 - 0.02 && c.start < t1Guess);
    if (onset) t0 = Math.max(t0, onset.start);
    const t1 = b < out.length ? out[b].start : t0 + 0.4 * (b - a);
    const span = b - a;
    for (let k = a + 1; k < b; k++) {
      out[k].start = t0 + ((t1 - t0) * (k - a - 1)) / span + 0.02;
      out[k].end = t0 + ((t1 - t0) * (k - a)) / span;
    }
    i = b - 1;
  }
  // Uma palavra termina no máximo onde a seguinte começa
  for (let i = 0; i < out.length - 1; i++) out[i].end = Math.max(out[i].start + 0.05, Math.min(out[i].end, out[i + 1].start));
  return out.map((w) => ({ ...w, start: +w.start.toFixed(3), end: +w.end.toFixed(3) }));
}

const work = mkdtempSync(join(tmpdir(), "diagnos-align-"));
try {
  for (const variant of VARIANTS) {
    const source = join(ROOT, `public/audio/narration-${variant}.wav`);
    const audio = readWav(source);
    const { chunks, words: asr } = transcribe(resample16k(audio), work);
    const words = align(scriptWords(variant), asr, chunks);
    // Âncoras da montagem: a 1ª palavra de cada trecho começa onde o trecho começa (exato).
    // Só substitui palavras sem par no Whisper (ex.: "Rhema", que ele ouve como "Remadata").
    const anchorFile = join(ROOT, `src/data/anchors-${variant}.json`);
    if (existsSync(anchorFile)) {
      for (const a of JSON.parse(readFileSync(anchorFile, "utf8"))) {
        const i = words.findIndex((w) => w.line === a.line && w.index === 0);
        if (i < 0 || words[i].matched) continue;
        words[i].start = a.startSec;
        words[i].end = Math.max(a.startSec + 0.1, Math.min(words[i].end, words[i + 1]?.start ?? Infinity));
        words[i].anchored = true;
        // a palavra seguinte, se também sem par, é redistribuída entre esta e a próxima com par
        let j = i + 1;
        while (j < words.length && !words[j].matched && words[j].line === a.line) j++;
        const span = j - i;
        const t1 = words[j]?.start ?? words[i].end;
        for (let k = i + 1; k < j; k++) {
          words[k].start = +(a.startSec + ((t1 - a.startSec) * (k - i)) / span).toFixed(3);
          words[k].end = +Math.min(t1, words[k].start + 0.4).toFixed(3);
        }
        words[i].end = +Math.min(words[i].end, words[i + 1]?.start ?? Infinity).toFixed(3);
      }
    }
    const unmatched = words.filter((w) => !w.matched);
    const file = join(ROOT, `src/data/words-${variant}.json`);
    writeFileSync(
      file,
      JSON.stringify(
        { source: `audio/narration-${variant}.wav`, durationSec: +(audio.samples.length / audio.rate).toFixed(3), words },
        null,
        1,
      ) + "\n",
    );
    console.log(`${variant}: ${chunks.length} trechos de fala`);
    console.log(`${variant}: ${words.length} palavras, ${unmatched.length} sem par no Whisper → ${file}`);
    if (unmatched.length) console.log("  sem par:", unmatched.map((w) => `${w.line}:${w.text}`).join(" "));
    console.log("  whisper:", asr.map((w) => w.raw).join(" "));
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
