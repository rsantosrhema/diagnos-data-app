// Lista de eventos sonoros (formato "typed cues" do real-sfx) derivada das MESMAS palavras da narração
// que posicionam as cenas (hf-src/compositions/*.html). Cada som tem uma causa na tela, no quadro em
// que a ação começa. Uso: node scripts/sfx-events.mjs vertical > out/hf/events-vertical.json
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const variant = process.argv[2] ?? "vertical";
const { words } = JSON.parse(readFileSync(join(ROOT, `src/data/words-${variant}.json`), "utf8"));
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const w = (line, text, nth = 1) => {
  const hits = words.filter((x) => x.line === line && norm(x.text) === norm(text));
  if (!hits[nth - 1]) throw new Error(`${line}:${text}`);
  return hits[nth - 1].start;
};
const first = (line) => words.find((x) => x.line === line).start;
const F = 1 / 30;
const ctaLine = variant === "vertical" ? "ctaVertical" : "ctaLinkedin";

const ev = [];
const add = (t, type, extra = {}) => ev.push({ t: +t.toFixed(3), type, ...extra });

// gancho: o "?" carimba no número do relatório (crash-zoom)
add(w("hook2", "certo."), "hit", { g: 0.7, note: "crash-zoom + carimbo ?" });
// comercial × financeiro
add(first("conflict1") - F, "wipe", { g: 0.6, note: "corte para o gráfico" });
add(w("conflict1", "4,2"), "pop", { g: 0.8, note: "valor do comercial" });
add(w("conflict1", "meta.") + 0.25, "thump", { g: 0.7, note: "alvo pousa na barra" });
add(w("conflict2", "3,8."), "pop", { g: 0.8, note: "valor do financeiro" });
add(w("conflict3", "Qual") + 0.5, "pop", { g: 0.7, note: "o ? vermelho pousa" });
// a IA aprende: sucção pelas curvas e o pulso de recepção
add(w("learn2", "números"), "whoosh", { len: 1.0, g: 0.6, note: "números correm para a IA" });
add(w("learn2", "aprender."), "thump", { g: 0.8, note: "IA engole" });
// erra mais rápido: as agulhas varrem e assentam
add(w("faster1", "auditar"), "whoosh", { len: 0.4, g: 0.55, note: "varredura das agulhas" });
add(w("faster1", "auditar") + 0.85, "click", { g: 0.7, note: "agulhas assentam" });
// maturidade: três tijolos soltos
add(first("maturity1") - F, "wipe", { g: 0.5, note: "corte para o telhado" });
for (const word of ["indicador", "regra", "acesso"]) add(w("maturity3", word) + 10 * F, "thump", { g: 0.9, note: `tijolo (${word})` });
// dashboard → número
add(w("trust1", "dashboard.") + 0.1, "paper", { g: 0.6, note: "risco no título" });
add(w("trust2", "confiar") - 0.05, "whoosh", { len: 0.35, g: 0.6, note: "painéis sugados" });
add(w("trust2", "confiar") + 0.25, "thump", { g: 0.7, note: "fusão na métrica" });
// produto: os elementos citados pousam nas telas reais; a página vira em "plano"
add(first("product1") - F, "wipe", { g: 0.5, note: "corte para as telas" });
add(w("product1", "Diagnos") + 0.35, "click", { g: 0.6, note: "logo pousa" });
add(w("product2", "menos") + 0.3, "click", { g: 0.6, note: "selo 10 min pousa" });
add(w("product2", "10", 2) + 0.3, "click", { g: 0.6, note: "níveis pousam" });
add(w("product3", "índice") + 0.45, "click", { g: 0.6, note: "faixa Estruturado pousa" });
add(w("product3", "ponto") + 0.45, "click", { g: 0.6, note: "barra de risco pousa" });
add(w("product3", "plano"), "paper", { g: 0.8, note: "página do relatório vira" });
// CTA: a casa na ordem certa (o único impacto grande) e a interface evaporando
add(w("cta1", "Antes"), "whoosh", { len: 0.6, g: 0.5, note: "andares descem" });
add(w("cta1", "telhado,") + 2 * F, "hit", { g: 1.0, note: "telhado com a IA trava (momento principal)" });
add(w("cta2", "Faça") - 0.3, "wipe", { g: 0.5, note: "a casa sai, a landing entra" });
add(w("cta2", "Faça") + 0.55, "whoosh", { len: 0.6, g: 0.55, note: "interface evapora" });
add(w(ctaLine, "Link"), "pop", { g: 0.6, note: "link da plataforma" });
// assinatura: o logo entra em silêncio de efeitos (só voz e trilha)

process.stdout.write(JSON.stringify(ev, null, 1) + "\n");
