// Monta a narração a partir dos blocos gravados no fish-audio (voz "Rafael", modelo s3-pro,
// velocidade 1.15; ver `voice` e `takes` em src/data/narration.json).
// Gera public/audio/narration-<versão>.wav (vertical / linkedin). Para a fala soar contínua:
//   1. cada bloco é levado a -16 LUFS (ganho linear medido pelo ebur128), sem salto de volume entre blocos;
//   2. as pausas entre frases dentro do bloco são regularizadas para GAP_MIN–GAP_MAX ms
//      (`gapMs` no take sobrescreve uma pausa pelo índice, para respiros de virada de cena);
//   3. os blocos são juntados com `pauseAfterMs`. Não chama o fish-audio: os MP3 já estão em
// public/audio/fish/ (para regravar, use o MCP do fish-audio com o `tts` e a `voice` do JSON).
// Quando a locução humana chegar, grave os WAVs no mesmo caminho e rode `npm run align`.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const narration = JSON.parse(readFileSync(join(ROOT, "src/data/narration.json"), "utf8"));
const SAMPLE_RATE = 48000;
const LEAD_IN_MS = 120;
const VARIANTS = ["vertical", "linkedin"];
const FFMPEG = process.env.FFMPEG ?? join(ROOT, ".tools/ffbin/ffmpeg");

const TARGET_LUFS = -16;
const GAP_MIN = 220;
const GAP_MAX = 400;

function loudness(file) {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-i", file, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const all = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)];
  return Number(all[all.length - 1][1]);
}

function decode(file, dir, name) {
  const wav = join(dir, `${name}.wav`);
  const gain = TARGET_LUFS - loudness(file);
  execFileSync(FFMPEG, ["-v", "error", "-y", "-i", file, "-af", `volume=${gain.toFixed(2)}dB`, "-ar", String(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", "-bitexact", "-map_metadata", "-1", wav]);
  return trimSilence(pcmOf(readFileSync(wav)));
}

// Pausas internas: janelas de 10 ms abaixo de ~-42 dBFS por ≥ 140 ms. Cada pausa vira GAP_MIN–GAP_MAX ms
// (ou o valor de gapMs[índice]); o miolo é cortado/estendido com silêncio, as bordas de 40 ms ficam
// (respiração e cauda natural da palavra).
function regularize(pcm, gapMs = {}, label = "") {
  const win = SAMPLE_RATE / 100;
  const n = Math.floor(pcm.length / 2 / win);
  const quiet = [];
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < win; k++) { const v = pcm.readInt16LE((i * win + k) * 2) / 32768; sum += v * v; }
    quiet.push(Math.sqrt(sum / win) < 0.008);
  }
  const gaps = [];
  for (let i = 0; i < n; ) {
    if (!quiet[i]) { i++; continue; }
    let j = i;
    while (j < n && quiet[j]) j++;
    if (j - i >= 14 && i > 0 && j < n) gaps.push([i, j]);
    i = j;
  }
  const parts = [];
  let cursor = 0;
  const edge = 4; // 40 ms de cada lado
  gaps.forEach(([a, b], gi) => {
    const old = (b - a) * 10;
    const want = gapMs[gi] ?? Math.min(GAP_MAX, Math.max(GAP_MIN, old));
    parts.push(pcm.subarray(cursor, (a + edge) * win * 2));
    parts.push(silence(Math.max(0, want - 2 * edge * 10)));
    cursor = (b - edge) * win * 2;
    console.log(`    ${label} pausa ${gi}: ${old} → ${want} ms`);
  });
  parts.push(pcm.subarray(cursor));
  return Buffer.concat(parts);
}

// Corta o silêncio das pontas (|amostra| < ~-50 dBFS), mantendo 15 ms de margem
function trimSilence(pcm) {
  const threshold = 100;
  const margin = Math.round(SAMPLE_RATE * 0.015) * 2;
  const n = pcm.length / 2;
  let first = 0;
  let last = n - 1;
  while (first < n && Math.abs(pcm.readInt16LE(first * 2)) < threshold) first++;
  while (last > first && Math.abs(pcm.readInt16LE(last * 2)) < threshold) last--;
  return pcm.subarray(Math.max(0, first * 2 - margin), Math.min(pcm.length, (last + 1) * 2 + margin));
}

// Amostras do bloco "data" de um WAV PCM
function pcmOf(file) {
  let offset = 12;
  while (offset < file.length) {
    const id = file.toString("ascii", offset, offset + 4);
    const size = file.readUInt32LE(offset + 4);
    if (id === "data") return file.subarray(offset + 8, offset + 8 + size);
    offset += 8 + size + (size % 2);
  }
  throw new Error("WAV sem bloco data");
}

const silence = (ms) => Buffer.alloc(Math.round((SAMPLE_RATE * ms) / 1000) * 2);

function wav(pcm) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SAMPLE_RATE, 24); h.writeUInt32LE(SAMPLE_RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

mkdirSync(join(ROOT, "public/audio"), { recursive: true });
const work = mkdtempSync(join(tmpdir(), "diagnos-voice-"));
try {
  for (const variant of VARIANTS) {
    const parts = [silence(LEAD_IN_MS)];
    let cursor = LEAD_IN_MS;
    const anchors = [];
    for (const take of narration.takes) {
      if (take.variants && !take.variants.includes(variant)) continue;
      const file = join(ROOT, "public", take.file);
      if (!existsSync(file)) throw new Error(`trecho não encontrado: ${file}`);
      const pcm = regularize(decode(file, work, take.id), take.gapMs, take.id);
      const ms = (pcm.length / 2 / SAMPLE_RATE) * 1000;
      anchors.push({ take: take.id, line: take.lines[0], startSec: +(cursor / 1000).toFixed(3) });
      console.log(`  ${take.id.padEnd(12)} ${(cursor / 1000).toFixed(2)}–${((cursor + ms) / 1000).toFixed(2)}`);
      parts.push(pcm, silence(take.pauseAfterMs));
      cursor += ms + take.pauseAfterMs;
    }
    const out = join(ROOT, `public/audio/narration-${variant}.wav`);
    writeFileSync(out, wav(Buffer.concat(parts)));
    // Início exato de cada trecho: âncora para o alinhamento (primeira palavra do trecho)
    writeFileSync(join(ROOT, `src/data/anchors-${variant}.json`), JSON.stringify(anchors, null, 1) + "\n");
    console.log(`${variant}: ${(cursor / 1000).toFixed(2)}s → ${out}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
