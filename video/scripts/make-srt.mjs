// Legendas .srt com a narração completa (texto exato do roteiro), a partir dos tempos por palavra.
// Saída: out/diagnos60.srt (Reels/TikTok) e out/diagnos60-linkedin.srt.
// Regras: no máximo 2 linhas de 42 caracteres, cada legenda ≥ 1s quando possível, sem sobreposição.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_LINE = 42;
const OUT = { vertical: "out/diagnos60.srt", linkedin: "out/diagnos60-linkedin.srt" };

const ts = (sec) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = String(Math.floor(ms / 3600000)).padStart(2, "0");
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
  return `${h}:${m}:${s},${String(ms % 1000).padStart(3, "0")}`;
};

// Quebra em até 2 linhas equilibradas
function wrap(words) {
  const text = words.join(" ");
  if (text.length <= MAX_LINE) return [text];
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    if (a.length > MAX_LINE || b.length > MAX_LINE) continue;
    // não deixa número sozinho no fim da linha ("4,2" / "milhões")
    const score = Math.abs(a.length - b.length) + (/\d$/.test(a) ? 40 : 0);
    if (!best || score < best.score) best = { score, lines: [a, b] };
  }
  return best?.lines ?? null;
}

for (const variant of ["vertical", "linkedin"]) {
  const { words } = JSON.parse(readFileSync(join(ROOT, `src/data/words-${variant}.json`), "utf8"));
  const lines = [...new Set(words.map((w) => w.line))];
  const cues = [];
  for (const line of lines) {
    const ws = words.filter((w) => w.line === line);
    // Divide falas longas em blocos que cabem em 2 linhas, de preferência depois de vírgula
    let chunk = [];
    for (let i = 0; i < ws.length; i++) {
      const next = [...chunk, ws[i]];
      if (chunk.length && !wrap(next.map((w) => w.text))) {
        cues.push(chunk);
        chunk = [ws[i]];
      } else {
        chunk = next;
        const rest = ws.slice(i + 1).map((w) => w.text).join(" ");
        if (/,$/.test(ws[i].text) && chunk.map((w) => w.text).join(" ").length > 28 && rest.length > 12) {
          cues.push(chunk);
          chunk = [];
        }
      }
    }
    if (chunk.length) cues.push(chunk);
  }
  const srt = cues
    .map((c, i) => {
      const start = c[0].start;
      const nextStart = cues[i + 1]?.[0].start ?? Infinity;
      const end = Math.min(Math.max(c[c.length - 1].end + 0.25, start + 1), nextStart - 0.04);
      return `${i + 1}\n${ts(start)} --> ${ts(end)}\n${wrap(c.map((w) => w.text)).join("\n")}\n`;
    })
    .join("\n");
  mkdirSync(join(ROOT, "out"), { recursive: true });
  writeFileSync(join(ROOT, OUT[variant]), srt);
  console.log(`${OUT[variant]}: ${cues.length} legendas`);
}
