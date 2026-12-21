// Verificação automática no DOM renderizado (via @remotion/player num Chromium headless):
//  1. zona segura: nenhum texto visível fora da área permitida (9:16: 250px topo, 420px base, 140px direita)
//  2. colisão: dois blocos de texto visíveis não se sobrepõem
//  3. sincronia: cada texto do roteiro entra no máximo 3 quadros antes/depois da palavra falada
//     (inclusive cada palavra do lema)
// Saída: out/review/verify-<versão>.json e um resumo no terminal. Sai com código 1 se algo falhar.
import { build } from "esbuild";
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VARIANTS = (process.env.VARIANTS ?? "vertical,linkedin").split(",");
const TOLERANCE = 3;
const FPS = 30;
const TOTAL = 1797; // = DURATION_FRAMES em src/brand.ts

const BOUNDS = {
  vertical: { left: 80, top: 250, right: 1080 - 140, bottom: 1920 - 420 },
  linkedin: { left: 60, top: 60, right: 1080 - 60, bottom: 1350 - 60 },
};

// Texto na tela → palavra falada que o dispara [fala, palavra, ocorrência]
const EXPECTED = (variant) => [
  ["Nem sabe se o relatório está certo.", "hook2", "nem"],
  ["Comercial", "conflict1", "comercial"],
  ["R$", "conflict1", "4,2"],
  ["Financeiro", "conflict2", "financeiro"],
  ["Qual está certo?", "conflict3", "Qual"],
  ["Ninguém sabe.", "learn1", "Ninguém"],
  ["E a IA aprende com isso.", "learn2", "E"],
  ["Não erra menos.", "faster1", "não"],
  ["Erra mais rápido.", "faster2", "Erra"],
  ["E com confiança.", "faster3", "E"],
  ["Maturidade de dados", "maturity2", "maturidade"],
  ["sem dono", "maturity3", "indicador"],
  ["regra divergente", "maturity3", "regra"],
  ["acesso aberto", "maturity3", "acesso"],
  ["ter dashboard", "trust1", "ter"],
  ["confiar no número", "trust2", "confiar"],
  ["Diagnos Data", "product1", "Diagnos"],
  ["< 10 min", "product2", "menos"],
  ["10 dimensões", "product2", "10", 2],
  ["DAMA-DMBOK2, referência mundial", "product2", "DAMA-DMBOK"],
  ["Índice de maturidade", "product3", "índice"],
  ["Ponto mais frágil", "product3", "ponto"],
  ["Plano de ação", "product3", "plano"],
  ["Em que andar você está?", "cta1", "em"],
  ["Faça o diagnóstico sem custo", "cta2", "Faça"],
  [variant === "vertical" ? "link na bio" : "link no 1º comentário", variant === "vertical" ? "ctaVertical" : "ctaLinkedin", "Link"],
];
const LEMA = ["Onde", "os", "dados", "falam,", "as", "decisões", "prosperam"];

const norm = (s) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9<$º]/g, "");

function wordFrame(words, line, text, nth = 1) {
  const hits = words.filter((w) => w.line === line && norm(w.text) === norm(text));
  if (!hits[nth - 1]) throw new Error(`palavra ${line}:${text} não encontrada`);
  return Math.round(hits[nth - 1].start * FPS);
}

// ── harness ────────────────────────────────────────────────────────────────
const cache = join(ROOT, "node_modules/.cache/verify");
mkdirSync(cache, { recursive: true });
await build({
  entryPoints: [join(ROOT, "scripts/verify/harness.tsx")],
  bundle: true,
  format: "iife",
  outfile: join(cache, "harness.js"),
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "silent",
});
const HTML = `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><div id="root"></div><script src="/harness.js"></script>`;
const MIME = { ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".json": "application/json", ".wav": "audio/wav", ".js": "text/javascript" };

// Coleta, no navegador, os textos visíveis do quadro atual
function collect() {
  const root = document.querySelector("#root > div");
  const base = root.getBoundingClientRect();
  const out = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const opacityOf = (el) => {
    let o = 1;
    for (let n = el; n && n !== root; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity || "1");
    return o;
  };
  const isDecor = (el) => !!el.closest("[data-decor]");
  const blockOf = (el) => {
    for (let n = el; n && n !== root; n = n.parentElement) {
      if (n.dataset && n.dataset.block) return "title:" + n.dataset.block;
      if (getComputedStyle(n).position === "absolute" && n.parentElement && getComputedStyle(n.parentElement).position !== "relative")
        return n;
    }
    return root;
  };
  const ids = new Map();
  let node;
  while ((node = walker.nextNode())) {
    const text = node.textContent.trim();
    if (!text) continue;
    const el = node.parentElement;
    if (isDecor(el)) continue;
    const op = opacityOf(el);
    if (op < 0.02) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const block = blockOf(el);
    if (typeof block !== "string" && !ids.has(block)) ids.set(block, "el:" + ids.size);
    out.push({ text, op: +op.toFixed(2), block: typeof block === "string" ? block : ids.get(block), x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
  }
  return out;
}

// A caixa de texto do navegador inclui o espaço de ascendente/descendente da fonte (~1,35em),
// maior que a linha visível; para colisão usa-se a faixa central de 64% da altura.
const inner = (r) => ({ x: r.x, w: r.w, y: r.y + r.h * 0.18, h: r.h * 0.64 });
const overlaps = (p, q) => {
  const a = inner(p);
  const b = inner(q);
  return a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2;
};

let failed = false;
const browser = await chromium.launch();
for (const variant of VARIANTS) {
  const words = JSON.parse(readFileSync(join(ROOT, `src/data/words-${variant}.json`), "utf8")).words;
  const page = await browser.newPage({ viewport: { width: 1080, height: variant === "vertical" ? 1920 : 1350 } });
  await page.route("http://verify.local/**", async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === "/") return route.fulfill({ body: HTML, contentType: "text/html" });
    if (path === "/harness.js") return route.fulfill({ body: readFileSync(join(cache, "harness.js")), contentType: "text/javascript" });
    try {
      return route.fulfill({ body: readFileSync(join(ROOT, "public", path)), contentType: MIME[extname(path)] ?? "application/octet-stream" });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });
  await page.goto(`http://verify.local/?v=${variant}`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });

  const bounds = BOUNDS[variant];
  const firstSeen = new Map();
  const firstSeenAfter = new Map();
  const blockFirst = new Map();
  const blockText = new Map();
  const lemaFrom = Math.round(words.find((w) => w.line === "sign1").start * FPS) - 10;
  const safe = [];
  const collisions = [];
  for (let f = 0; f < TOTAL; f++) {
    await page.evaluate((frame) => window.seek(frame), f);
    const items = await page.evaluate(collect);
    // textos por bloco neste quadro
    const blocks = new Map();
    for (const it of items) {
      if (!blocks.has(it.block)) blocks.set(it.block, []);
      blocks.get(it.block).push(it);
      if (it.x < bounds.left - 1 || it.y < bounds.top - 1 || it.x + it.w > bounds.right + 1 || it.y + it.h > bounds.bottom + 1) {
        safe.push({ frame: f, text: it.text, rect: [it.x, it.y, it.w, it.h].map(Math.round) });
      }
      const key = norm(it.text);
      if (!firstSeen.has(key)) firstSeen.set(key, f);
      if (f >= lemaFrom && !firstSeenAfter.has(key)) firstSeenAfter.set(key, f);
      if (!blockFirst.has(it.block)) blockFirst.set(it.block, f);
    }
    for (const [id, list] of blocks) {
      const joined = norm(list.map((i) => i.text).join(" "));
      if (!blockText.has(joined)) blockText.set(joined, f);
    }
    const list = [...blocks.entries()];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        for (const a of list[i][1]) {
          for (const b of list[j][1]) {
            if (overlaps(a, b)) collisions.push({ frame: f, a: a.text, b: b.text });
          }
        }
      }
    }
  }

  // Sincronia: primeiro quadro em que um bloco contém o texto esperado
  const firstFrameOf = (text) => {
    const key = norm(text);
    let best = Infinity;
    // Títulos: primeiro quadro em que qualquer palavra do bloco aparece
    for (const [block, f] of blockFirst) if (block.startsWith("title:") && norm(block.slice(6)) === key && f < best) best = f;
    if (best < Infinity) return best;
    for (const [joined, f] of blockText) if (joined.includes(key) && f < best) best = f;
    for (const [k, f] of firstSeen) if (k === key && f < best) best = f;
    return best;
  };
  const sync = EXPECTED(variant).map(([text, line, word, nth]) => {
    const spoken = wordFrame(words, line, word, nth ?? 1);
    const first = firstFrameOf(text);
    return { text, spoken, shown: first, delta: first - spoken, ok: Math.abs(first - spoken) <= TOLERANCE };
  });
  const lemaWords = words.filter((w) => w.line === "sign2");
  const lema = LEMA.map((t, i) => {
    const spoken = Math.round(lemaWords[i].start * FPS);
    const shown = firstSeenAfter.get(norm(t)) ?? Infinity;
    return { text: t, spoken, shown, delta: shown - spoken, ok: Math.abs(shown - spoken) <= TOLERANCE };
  });

  // Colisões e violações agrupadas por texto (primeiro e último quadro)
  const group = (arr, key) => {
    const m = new Map();
    for (const it of arr) {
      const k = key(it);
      const g = m.get(k) ?? { ...it, from: it.frame, to: it.frame, count: 0 };
      g.to = it.frame;
      g.count++;
      m.set(k, g);
    }
    return [...m.values()].map(({ frame, ...rest }) => rest);
  };
  const report = {
    variant,
    bounds,
    safeZone: group(safe, (s) => s.text),
    collisions: group(collisions, (c) => `${c.a}|${c.b}`),
    sync,
    lema,
  };
  writeFileSync(join(ROOT, `out/review/verify-${variant}.json`), JSON.stringify(report, null, 2) + "\n");

  const bad = sync.filter((s) => !s.ok).length + lema.filter((s) => !s.ok).length;
  console.log(`\n== ${variant} ==`);
  console.log(`zona segura: ${report.safeZone.length ? report.safeZone.length + " textos fora" : "ok"}`);
  for (const s of report.safeZone) console.log(`  fora: "${s.text}" q${s.from}–${s.to} rect ${s.rect}`);
  console.log(`colisões: ${report.collisions.length ? report.collisions.length : "nenhuma"}`);
  for (const c of report.collisions) console.log(`  "${c.a}" × "${c.b}" q${c.from}–${c.to}`);
  console.log(`sincronia (±${TOLERANCE} quadros): ${bad ? bad + " fora" : "ok"}`);
  for (const s of [...sync, ...lema]) console.log(`  ${s.ok ? "ok " : "ERR"} ${String(s.delta).padStart(3)}q  fala q${s.spoken}  tela q${s.shown}  ${s.text}`);
  if (report.safeZone.length || report.collisions.length || bad) failed = true;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
