// Gera os dois projetos HyperFrames (hf-vertical, hf-linkedin) a partir de uma única fonte:
//   - compositions/*.html (uma cena por arquivo) e assets/ são copiados como estão;
//   - index.html é escrito com as dimensões, a faixa segura e os tempos POR PALAVRA da narração
//     (src/data/words-<versão>.json), expostos às cenas como window.DIAG.
// A voz é o relógio: nenhuma cena tem tempo escrito à mão; todas leem DIAG.w(fala, palavra).
//   node hf-src/build.mjs            → as duas versões
//   node hf-src/build.mjs vertical   → só uma
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const VIDEO = join(SRC, "..");
const FPS = 30;
// Duração: o fim da narração + 2,4 s de assinatura parada (lema legível), em quadros inteiros; teto de 70 s.
const HOLD = 2.4, MAX = 70;

// `band`/`stage` são o espaço de DESENHO das cenas. A câmera global (HFX.cam, helpers.js) amplia esse espaço
// ~1,22× (vertical) / 1,1× (4:5) para a animação ocupar quase a tela inteira, inclusive sobre as ondas do rodapé.
const FORMATS = {
  vertical: {
    W: 1080, H: 1920,
    band: { top: 230, bottom: 1360, left: 132, right: 948 },
    stage: { left: 132, right: 948 },
    title: 124, hook: 170, body: 44, small: 40, stageTop: 640,
    cam: { s0: 1.12, cy: 800, cpy: 960 },
    cta: { line: "ctaVertical", link: "link na bio" },
  },
  linkedin: {
    W: 1080, H: 1350,
    band: { top: 140, bottom: 1210, left: 90, right: 990 },
    stage: { left: 90, right: 990 },
    title: 100, hook: 150, body: 40, small: 36, stageTop: 420,
    cam: { s0: 1.03, cy: 675, cpy: 675 },
    cta: { line: "ctaLinkedin", link: "link no 1º comentário" },
  },
};

// Cenas na ordem: [id, 1ª fala, lead]. A cena entra `lead` s antes da 1ª palavra (a transição termina na
// palavra) e a anterior continua TAIL s por baixo dela, para a transição ter as duas imagens (sem corte seco).
const SCENES = [
  ["hook", "hook1", 0],
  ["conflict", "conflict1", 0.3],
  ["learn", "learn1", 0.3],
  ["faster", "faster1", 0.22],
  ["maturity", "maturity1", 0.4],
  ["trust", "trust1", 0.62],
  ["product", "product1", 1 / 30],
  ["cta", "cta1", 0],
  ["sign", "sign1", 0.4],
];
const TAIL = 0.7;

function build(variant) {
  const fmt = FORMATS[variant];
  const out = join(VIDEO, `hf-${variant}`);
  const { words } = JSON.parse(readFileSync(join(VIDEO, `src/data/words-${variant}.json`), "utf8"));
  const lineStart = (line) => words.find((w) => w.line === line).start;
  const DURATION = Math.min(MAX, Math.round((words[words.length - 1].end + HOLD) * FPS) / FPS);

  const scenes = {};
  SCENES.forEach(([id, line, lead], i) => {
    const start = i === 0 ? 0 : Math.max(0, Math.round((lineStart(line) - lead) * FPS) / FPS);
    scenes[id] = { start: +start.toFixed(4) };
  });
  SCENES.forEach(([id], i) => {
    const next = SCENES[i + 1];
    const end = next ? Math.min(DURATION, scenes[next[0]].start + TAIL) : DURATION;
    scenes[id].duration = +(end - scenes[id].start).toFixed(4);
  });
  // o mascote (camada própria) vive do quadro 0 até virar a marca do Diagnos, no início do produto
  const mascotEnd = scenes.product.start + 1.6;

  mkdirSync(join(out, "compositions"), { recursive: true });
  mkdirSync(join(out, "assets"), { recursive: true });
  for (const f of readdirSync(join(SRC, "compositions"))) {
    const body = readFileSync(join(SRC, "compositions", f), "utf8").replaceAll("{{W}}", fmt.W).replaceAll("{{H}}", fmt.H);
    writeFileSync(join(out, "compositions", f), body);
  }
  cpSync(join(SRC, "assets"), join(out, "assets"), { recursive: true });
  cpSync(join(SRC, "SPEC.md"), join(out, "SPEC.md"));
  // telas reais, logo, fontes e narração vêm do projeto do vídeo
  cpSync(join(VIDEO, "public/screens"), join(out, "assets/screens"), { recursive: true });
  cpSync(join(VIDEO, "public/fonts"), join(out, "assets/fonts"), { recursive: true });
  cpSync(join(VIDEO, "public/brand"), join(out, "assets/brand"), { recursive: true });
  mkdirSync(join(out, "assets/audio"), { recursive: true });
  cpSync(join(VIDEO, `public/audio/narration-${variant}.wav`), join(out, "assets/audio/narration.wav"));

  const sfxFile = join(SRC, "sfx.json");
  const sfx = existsSync(sfxFile) ? JSON.parse(readFileSync(sfxFile, "utf8")) : { music: null, cues: [] };
  // NO_MUSIC=1 gera a versão sem trilha (mesma linha do tempo; os efeitos entram depois)
  if (process.env.NO_MUSIC === "1") sfx.music = null;

  const diag = {
    variant,
    fps: FPS,
    duration: DURATION,
    fmt: { W: fmt.W, H: fmt.H, band: fmt.band, cam: fmt.cam, stage: { ...fmt.stage, w: fmt.stage.right - fmt.stage.left, cx: (fmt.stage.left + fmt.stage.right) / 2, top: fmt.stageTop }, link: fmt.cta.link, ctaLine: fmt.cta.line },
    scenes,
    mascotEnd,
    words: words.map((w) => [w.line, w.index, w.text, w.start, w.end]),
  };

  const hosts = SCENES.map(([id], i) => {
    const s = scenes[id];
    return `      <div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html"
        data-start="${s.start}" data-duration="${s.duration}" data-track-index="${1 + (i % 2)}" data-track-kind="graphics"
        data-width="${fmt.W}" data-height="${fmt.H}" style="z-index:${i + 2}"></div>`;
  }).join("\n") + `
      <div id="mascot" data-composition-id="mascot" data-composition-src="compositions/mascot.html"
        data-start="0" data-duration="${mascotEnd.toFixed(4)}" data-track-index="3" data-track-kind="graphics"
        data-width="${fmt.W}" data-height="${fmt.H}" style="z-index:40"></div>`;

  // SFX e trilha: tempos resolvidos aqui a partir das palavras (ver hf-src/sfx.json)
  const resolve = (at) => {
    if (typeof at === "number") return at;
    const [line, text, nth = 1, offset = 0] = at;
    const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
    const line2 = line === "cta" ? fmt.cta.line : line;
    const hits = words.filter((w) => w.line === line2 && norm(w.text) === norm(text));
    if (!hits[nth - 1]) throw new Error(`sfx: palavra ${line2}:${text} não encontrada`);
    return hits[nth - 1].start + offset;
  };
  const audio = [
    `      <audio id="voice" class="clip" src="assets/audio/narration.wav" data-start="0" data-track-index="10" data-volume="1"></audio>`,
  ];
  if (sfx.music) {
    audio.push(
      `      <audio id="bgm" class="clip" src="${sfx.music.src}" data-start="0" data-duration="${DURATION}" data-media-start="${sfx.music.mediaStart ?? 0}"
        data-track-index="11" data-volume="${sfx.music.volume}" data-fade-in="0.4" data-fade-out="1.5"></audio>`,
    );
  }
  sfx.cues.forEach((c, i) => {
    const t = Math.max(0, resolve(c.at) - (c.lead ?? 0));
    audio.push(
      `      <audio id="sfx-${i + 1}" class="clip" src="${c.src}" data-start="${t.toFixed(3)}"${c.duration ? ` data-duration="${c.duration}"` : ""}${c.mediaStart ? ` data-media-start="${c.mediaStart}"` : ""} data-track-index="${12 + (c.lane ?? 0)}" data-volume="${c.volume ?? 0.5}"></audio>`,
    );
  });

  const css = readFileSync(join(SRC, "tokens.css"), "utf8")
    .replace("--FORMAT--: 0;", `--W:${fmt.W}px;--H:${fmt.H}px;--band-top:${fmt.band.top}px;--band-bottom:${fmt.band.bottom}px;--band-left:${fmt.band.left}px;--band-right:${fmt.band.right}px;--band-w:${fmt.band.right - fmt.band.left}px;--band-h:${fmt.band.bottom - fmt.band.top}px;--title:${fmt.title}px;--hook:${fmt.hook}px;--fs-body:${fmt.body}px;--small:${fmt.small}px;--stage-top:${fmt.stageTop}px;--stage-h:${fmt.band.bottom - fmt.stageTop}px;--cx:${(fmt.band.left + fmt.band.right) / 2}px;--stage-left:${fmt.stage.left}px;--stage-w:${fmt.stage.right - fmt.stage.left}px;--scx:${(fmt.stage.left + fmt.stage.right) / 2}px;`);

  const html = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${fmt.W}, height=${fmt.H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
${css}
      html, body { margin: 0; width: ${fmt.W}px; height: ${fmt.H}px; overflow: hidden; background: var(--paper); }
    </style>
  </head>
  <body>
    <script>
      // Gerado por hf-src/build.mjs a partir de src/data/words-${variant}.json. Não editar à mão.
      window.DIAG = ${JSON.stringify(diag)};
      DIAG.norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9]/g, "");
      // Instante (s, absoluto) em que a palavra é falada; nth desempata repetidas
      DIAG.w = (line, text, nth = 1) => {
        const l = line === "cta" ? DIAG.fmt.ctaLine : line;
        const hits = DIAG.words.filter((w) => w[0] === l && DIAG.norm(w[2]) === DIAG.norm(text));
        if (!hits[nth - 1]) throw new Error("palavra não encontrada: " + l + ":" + text);
        return hits[nth - 1][3];
      };
      // O mesmo, no relógio local de uma cena
      DIAG.at = (scene, line, text, nth) => DIAG.w(line, text, nth) - DIAG.scenes[scene].start;
      DIAG.lineWords = (line) => DIAG.words.filter((w) => w[0] === line);
      document.documentElement.dataset.v = DIAG.variant;
    </script>
    <script>
${readFileSync(join(SRC, "helpers.js"), "utf8")}
    </script>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${DURATION}"
      data-width="${fmt.W}" data-height="${fmt.H}">
      <div id="ground" style="position:absolute;inset:0;background:var(--paper);z-index:0">
        <!-- ondas lavanda do manual da marca: textura estática fora da faixa segura -->
        <svg width="${fmt.W}" height="${fmt.H}" style="position:absolute;inset:0">
          <path d="M0,${fmt.H * 0.86} C${fmt.W * 0.3},${fmt.H * 0.83} ${fmt.W * 0.62},${fmt.H * 0.9} ${fmt.W},${fmt.H * 0.855} L${fmt.W},${fmt.H} L0,${fmt.H} Z" fill="#DCD5E6" fill-opacity="0.35"/>
          <path d="M0,${fmt.H * 0.91} C${fmt.W * 0.35},${fmt.H * 0.94} ${fmt.W * 0.7},${fmt.H * 0.88} ${fmt.W},${fmt.H * 0.92} L${fmt.W},${fmt.H} L0,${fmt.H} Z" fill="#E7DEF2" fill-opacity="0.55"/>
        </svg>
      </div>
${hosts}
${audio.join("\n")}
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
  writeFileSync(join(out, "index.html"), html);
  if (!existsSync(join(out, "hyperframes.json"))) cpSync(join(VIDEO, "hf-vertical/hyperframes.json"), join(out, "hyperframes.json"));
  writeFileSync(
    join(out, "package.json"),
    JSON.stringify({ name: `hf-${variant}`, private: true, type: "module", scripts: { dev: "npx --yes hyperframes@0.10.29 preview", check: "npx --yes hyperframes@0.10.29 check", render: "npx --yes hyperframes@0.10.29 render" } }, null, 2) + "\n",
  );
  for (const f of ["AGENTS.md", "CLAUDE.md"]) if (existsSync(join(out, f)) && variant !== "vertical") rmSync(join(out, f));
  console.log(`hf-${variant}: ${Object.entries(scenes).map(([k, v]) => `${k}@${v.start.toFixed(2)}`).join(" ")}`);
}

const only = process.argv[2];
for (const v of only ? [only] : Object.keys(FORMATS)) build(v);
