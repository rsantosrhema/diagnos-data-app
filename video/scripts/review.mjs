// Revisão visual: renderiza stills sem codificar vídeo.
//   node scripts/review.mjs                 → storyboard (1 still no momento de ação de cada cena)
//                                              + folha de contato (1 quadro por segundo), nas 2 versões
//   node scripts/review.mjs --frames 0,120  → só esses quadros (iteração rápida), em out/review/frames
//   VARIANTS=vertical node scripts/review.mjs
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { loadTimeline } from "./load-timeline.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "out/review");
const VARIANTS = (process.env.VARIANTS ?? "vertical,linkedin").split(",");
const COMPOSITION = { vertical: "Diagnos60-Vertical", linkedin: "Diagnos60-LinkedIn" };
const argFrames = process.argv.includes("--frames") ? process.argv[process.argv.indexOf("--frames") + 1] : null;

// Momento de ação de cada cena: a palavra que a cena ilustra, mais o tempo da animação assentar
const ACTION = [
  ["01-gancho", "hookCerto", 10],
  ["02-comercial-x-financeiro", "qual", 14],
  ["03-ia-aprende", "aprender", 0],
  ["04-erra-mais-rapido", "confianca", 12],
  ["05-maturidade", "tagAcesso", 18],
  ["06-confiar-no-numero", "confiar", 26],
  ["07a-diagnos-10min", "menos10", 24],
  ["07b-diagnos-10dimensoes", "dmbok", 10],
  ["07c-diagnos-indice", "indice", 18],
  ["07d-diagnos-ponto-fragil", "fragil", 18],
  ["07e-diagnos-plano", "plano", 20],
  ["08a-casa-em-que-andar", "andar", 14],
  ["08b-cta", "link", 16],
];

const serveUrl = await bundle({ entryPoint: join(ROOT, "src/index.ts") });

async function still(id, variant, frame, file, scale = 1) {
  const composition = await selectComposition({ serveUrl, id, inputProps: {} });
  await renderStill({ composition, serveUrl, frame, output: file, scale, imageFormat: "png" });
}

async function sheet(images, file, cols, title) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#1f1a2b;font:14px/1.3 Inter,system-ui,sans-serif;color:#eee}
    h1{font-size:18px;margin:0 0 16px} .g{display:grid;grid-template-columns:repeat(${cols},1fr);gap:12px}
    figure{margin:0} img{width:100%;display:block;border-radius:6px} figcaption{margin-top:4px;color:#cfc6e6}
  </style><h1>${title}</h1><div class="g">${images
    .map((i) => `<figure><img src="${pathToFileURL(i.file)}"><figcaption>${i.label}</figcaption></figure>`)
    .join("")}</div>`;
  const htmlFile = file.replace(/\.png$/, ".html");
  writeFileSync(htmlFile, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
  await page.goto(pathToFileURL(htmlFile).href);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: file, fullPage: true });
  await browser.close();
  console.log("folha:", file);
}

for (const variant of VARIANTS) {
  const id = COMPOSITION[variant];
  if (argFrames) {
    const dir = join(OUT, "frames");
    mkdirSync(dir, { recursive: true });
    for (const f of argFrames.split(",").map(Number)) {
      const file = join(dir, `${variant}-${String(f).padStart(4, "0")}.png`);
      await still(id, variant, f, file, 0.5);
      console.log(file);
    }
    continue;
  }

  // Storyboard: um still por momento de ação (resolução cheia)
  const { cue: cues, durationInFrames } = await loadTimeline(variant);
  const storyDir = join(OUT, `storyboard-${variant}`);
  mkdirSync(storyDir, { recursive: true });
  const story = [];
  for (const [name, cue, offset] of ACTION) {
    const frame = cues[cue] + offset;
    const file = join(storyDir, `${name}.png`);
    await still(id, variant, frame, file, 1);
    story.push({ file, label: `${name} · q${frame} (${(frame / 30).toFixed(2)}s)` });
  }
  const signFrame = durationInFrames - 1;
  const signFile = join(storyDir, "09-assinatura.png");
  await still(id, variant, signFrame, signFile, 1);
  story.push({ file: signFile, label: `09-assinatura · q${signFrame} (último quadro)` });
  await sheet(story, join(OUT, `storyboard-${variant}.png`), 5, `Storyboard · ${variant}`);

  // Folha de contato: 1 quadro por segundo
  const sheetDir = join(OUT, `contact-${variant}`);
  mkdirSync(sheetDir, { recursive: true });
  const frames = [];
  for (let s = 0; s < 60; s++) {
    const frame = s * 30;
    const file = join(sheetDir, `s${String(s).padStart(2, "0")}.png`);
    await still(id, variant, frame, file, 0.35);
    frames.push({ file, label: `${s}s` });
  }
  await sheet(frames, join(OUT, `contact-${variant}.png`), 10, `Folha de contato · ${variant} · 1 quadro/s`);
}
