// Folha de SFX do redesenho (narração Rafael, mascote contínuo, demo no MacBook). Cada som tem uma causa na tela,
// no quadro da ação, derivado das MESMAS palavras da narração (src/data/words-<versão>.json) e dos mesmos inícios de
// cena do hf-src/build.mjs. Gera a folha no formato do real-sfx (scripts/mix.py) com gravações reais CC0 de
// sfx-library/ (créditos em sfx-library/FREESOUND-CREDITS.md) e cliques do uisfx.
//   node scripts/sfx-sheet.mjs <vertical|linkedin> <base.mp4>  → out/sfx-work/cues-<versão>.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const variant = process.argv[2] ?? "vertical";
const base = resolve(process.argv[3] ?? `out/hf/base-${variant}.mp4`);
const { words } = JSON.parse(readFileSync(join(ROOT, `src/data/words-${variant}.json`), "utf8"));
const diag = JSON.parse(readFileSync(join(ROOT, `hf-${variant}/index.html`), "utf8").match(/window\.DIAG = (\{.*?\});\n/s)[1]);
const S = diag.scenes;
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const w = (line, text, nth = 1) => {
  const hits = words.filter((x) => x.line === line && norm(x.text) === norm(text));
  if (!hits[nth - 1]) throw new Error(`${line}:${text}`);
  return hits[nth - 1].start;
};
const F = 1 / 30;
const D_flip = () => S.trust.start;
const ctaLine = variant === "vertical" ? "ctaVertical" : "ctaLinkedin";
const LIB = join(ROOT, "sfx-library");

// um timbre por tipo; os whooshes alternam entre 4 gravações (nunca o mesmo whoosh em todo corte)
const WH = ["whoosh/mid-swoosh-449996.mp3", "whoosh/air-crossfade-179780.mp3", "whoosh/arrow-pass-391444.mp3", "whoosh/bamboo-stick-swing-427823.mp3"];
let wi = 0;
const KIND = {
  hit: () => ({ file: "hit/book-desk-hit-377110.mp3", gain_db: -5, highpass: 150, role: "hit" }),
  big: () => ({ file: "hit/wooden-door-slam-216872.mp3", gain_db: -7, highpass: 120, role: "hit" }),
  thump: () => ({ file: "hit/book-drop-484906.mp3", gain_db: -8, highpass: 150, role: "hit" }),
  // a mesma gravação volta com outra afinação (±2 semitons) para não soar repetida
  whoosh: () => { const n = wi++; return { file: WH[n % WH.length], gain_db: -6.4, pitch: [0, -2, 2, -1, 1][Math.floor(n / WH.length) % 5], role: "whoosh" }; },
  pop: () => ({ file: "pop/cork-open-741368.mp3", gain_db: 1.5, role: "ui" }),
  pop2: () => ({ file: "pop/wine-cork-533740.mp3", gain_db: 1.0, pitch: 2, role: "ui" }),
  paper: () => ({ file: "paper/book-paper-flip-615337.mp3", gain_db: -0.4, role: "paper" }),
  click: () => ({ uisfx: "press", pack: "studio", gain_db: 0.9 }),
};
const cues = [];
const add = (t, kind, g = 0.7, note = "") => {
  const k = KIND[kind]();
  if (k.file) k.file = join(LIB, k.file);
  cues.push({ t: +t.toFixed(3), label: `${kind} x${g.toFixed(2)} ${note}`.trim(), _g: g, ...k, gain_db: +(k.gain_db + 20 * Math.log10(g / 0.7)).toFixed(1) });
};

// gancho
add(w("hook1", "IA…") + 0.1, "pop", 0.8, "mascote nasce da palavra IA");
add(w("hook2", "certo.") + 0.02, "hit", 0.7, "crash-zoom + ? vermelho");
// conflito
add(S.conflict.start, "whoosh", 0.6, "empurrão de baixo");
add(S.conflict.start + 0.5, "pop2", 0.5, "mascote pousa no gráfico");
add(w("conflict1", "4,2"), "pop", 0.75, "valor do comercial");
add(w("conflict1", "meta.") + 0.25, "thump", 0.65, "alvo pousa");
add(w("conflict2", "3,8."), "pop", 0.75, "valor do financeiro");
add(w("conflict3", "Qual") + 0.5, "pop2", 0.65, "o ? vermelho pousa");
// mascote cobre a tela → escuro
add(w("learn1", "Ninguém") - 0.32, "whoosh", 0.75, "mascote cresce e cobre a tela");
add(w("learn1", "Ninguém") - 0.02, "thump", 0.8, "corte para o escuro");
for (const word of ["E", "que"]) add(w("learn2", word), "click", 0.6, `TV troca de slide (${word})`);
add(w("learn2", "que") + 0.18, "pop2", 0.6, "✓ carimba no 4,2 = 3,8");
add(w("learn2", "aprender.") - 0.1, "whoosh", 0.45, "close no rosto do mascote");
add(w("learn2", "aprender.") + 0.1, "pop", 0.75, "estrelinha dourada na testa");
// erra mais rápido
add(S.faster.start, "whoosh", 0.7, "whip-pan");
add(S.faster.start + 0.55, "thump", 0.5, "pilha de dados cai; a IA senta em cima");
add(w("faster1", "ninguém") - 0.3, "whoosh", 0.45, "lupa de auditoria entra");
for (let i = 0; i < 4; i++) add(w("faster1", "ninguém") + i * ((w("faster1", "auditar") - w("faster1", "ninguém")) / 4) + 0.1, "click", 0.45, `fonte da linha ${i + 1} vira "?"`);
add(w("faster1", "auditar") - 0.06, "hit", 0.85, "carimbo NÃO AUDITÁVEL");
add(w("faster1", "não") - 0.12, "whoosh", 0.55, "pilha despenca");
add(w("faster1", "não") + 0.1, "whoosh", 0.45, "varredura das agulhas");
add(w("faster1", "não") + 0.95, "click", 0.7, "agulhas assentam");
add(w("faster2", "Erra"), "whoosh", 0.55, "mascote dispara");
add(w("faster3", "confiança.") + 0.06, "click", 0.85, "óculos escuros caem");
// maturidade
add(S.maturity.start, "whoosh", 0.6, "íris clara");
for (const word of ["indicador", "regra", "acesso"]) add(w("maturity3", word) + 10 * F, "thump", 0.9, `tijolo (${word})`);
// dashboard → número
add(D_flip(), "whoosh", 0.7, "maré de ondas sobe e revela os dashboards");
add(w("trust1", "dashboard.") + 0.1, "paper", 0.55, "risco no título");
add(w("trust2", "confiar") - 0.05, "whoosh", 0.6, "painéis sugados pelo mascote");
add(w("trust2", "confiar") + 0.84, "hit", 0.75, "selo auditável carimba");
// produto (escuro)
add(w("product1", "Data") + 0.09, "pop", 0.7, "barras do Diagnos nascem");
add(w("product1", "mostra") + 0.45, "whoosh", 0.55, "MacBook sobe e a tampa abre");
add(w("product2", "Em") - F, "whoosh", 0.45, "corte de ângulo 3/4");
add(w("product2", "você"), "whoosh", 0.5, "rolagem até as respostas");
add(w("product3", "índice") - 0.3, "whoosh", 0.55, "troca de página");
add(w("product3", "índice") + 0.15, "click", 0.7, "índice salta da tela");
add(w("product3", "ponto") - 0.25, "whoosh", 0.65, "whip-pan para as barras");
add(w("product3", "ponto") + 0.2, "click", 0.75, "barra de risco salta");
add(w("product3", "plano") - 0.3, "whoosh", 0.5, "troca de página");
add(w("product3", "plano") + 0.12, "click", 0.7, "plano salta da tela");
add(w("product4", "Inclui") - 0.3, "whoosh", 0.55, "troca de página até a pesquisa de mercado");
add(w("product4", "concorrentes") + 0.05, "click", 0.75, "concorrentes diretos saltam da tela");
add(w("product4", "referências") - 0.25, "whoosh", 0.45, "câmera desce para as referências");
add(w("product4", "referências") + 0.05, "click", 0.75, "referências do setor saltam da tela");
add(S.cta.start - 0.45, "whoosh", 0.75, "voo para dentro da tela");
// CTA: telhado despenca, prédio se monta, marcador, botão, clique, selo
add(w("cta1", "telhado,") - 0.4, "whoosh", 0.6, "telhado-mascote despenca");
add(w("cta1", "telhado,") + 0.02, "big", 1.0, "telhado bate no terreno vazio (momento principal)");
add(w("cta1", "descubra"), "whoosh", 0.5, "o 1º andar chuta o telhado para fora");
for (let i = 0; i < 5; i++) add(w("cta1", "descubra") + 0.05 + i * 0.13 + 0.24, i % 2 ? "pop2" : "thump", 0.5, `andar ${i + 1} encaixa`);
add(w("cta1", "está.") + 0.05, "click", 0.85, "marcador para no 3º andar");
add(w("cta1", "está.") + 0.15, "thump", 0.6, "telhado encaixa no topo");
add(w("cta2", "Faça") - 0.42, "whoosh", 0.7, "o andar vira botão, íris roxa");
add(w("cta2", "sem"), "click", 0.9, "cursor clica no botão");
add(w("cta2", "custo.") - 0.06, "hit", 0.8, "selo R$ 0 carimba");
add(w(ctaLine, "Link"), "pop", 0.6, "link da plataforma");
// assinatura: o botão vira a tela escura; o logo entra em silêncio de efeitos
add(S.sign.start, "whoosh", 0.6, "botão cobre a tela");

cues.sort((a, b) => a.t - b.t);
mkdirSync(join(ROOT, "out/sfx-work"), { recursive: true });
const out = join(ROOT, `out/sfx-work/cues-${variant}.json`);
writeFileSync(out, JSON.stringify({ video: base, keep_audio: "auto", cues }, null, 1) + "\n");
console.log(`${cues.length} sons → ${out}`);
