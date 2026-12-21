import { DURATION_FRAMES, FPS } from "./brand";
import wordsVertical from "./data/words-vertical.json";
import wordsLinkedin from "./data/words-linkedin.json";

// Todos os tempos do vídeo saem daqui. A fonte são os tempos por palavra da narração
// (src/data/words-<versão>.json, gerados por `npm run align`). Trocar a locução = regenerar
// esses arquivos; nenhuma cena tem tempo escrito à mão.

export type Variant = "vertical" | "linkedin";

export type Word = { line: string; index: number; text: string; start: number; end: number };
type WordsFile = { source: string; durationSec: number; words: Word[] };

const SOURCES: Record<Variant, WordsFile> = {
  vertical: wordsVertical as WordsFile,
  linkedin: wordsLinkedin as WordsFile,
};

// Os cortes secos caem 1 quadro antes da palavra: o olho percebe a troca junto com o som
const CUT_LEAD = 1;

export const toFrame = (sec: number) => Math.round(sec * FPS);

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

export function makeTimeline(variant: Variant) {
  const { words, source } = SOURCES[variant];

  // Quadro em que a palavra começa a ser falada. `nth` desempata palavras repetidas na fala.
  const at = (line: string, text: string, nth = 1) => {
    const hits = words.filter((w) => w.line === line && norm(w.text) === norm(text));
    const hit = hits[nth - 1];
    if (!hit) throw new Error(`palavra "${text}" (${nth}ª) não encontrada na fala ${line}`);
    return toFrame(hit.start);
  };
  const endOf = (line: string) => {
    const ws = words.filter((w) => w.line === line);
    return toFrame(ws[ws.length - 1].end);
  };
  const first = (line: string) => toFrame(words.find((w) => w.line === line)!.start);
  const cut = (frame: number) => Math.max(0, frame - CUT_LEAD);
  const ctaLine = variant === "vertical" ? "ctaVertical" : "ctaLinkedin";

  const cue = {
    // 0–4,5s: gancho
    hookIA: at("hook1", "IA…"),
    hookNem: at("hook2", "nem"),
    hookCerto: at("hook2", "certo."),
    // 4,5–12,5s: comercial × financeiro
    conflict: first("conflict1"),
    comercial: at("conflict1", "comercial"),
    comercialValue: at("conflict1", "4,2"),
    meta: at("conflict1", "meta."),
    financeiro: at("conflict2", "financeiro"),
    financeiroValue: at("conflict2", "3,8."),
    qual: at("conflict3", "Qual"),
    // 12,5–17s: a IA aprende com isso
    ninguem: at("learn1", "Ninguém"),
    learnE: first("learn2"),
    numeros: at("learn2", "números"),
    aprender: at("learn2", "aprender."),
    // 17–24s: erra mais rápido
    faster: first("faster1"),
    auditar: at("faster1", "auditar"),
    naoErra: at("faster1", "não"),
    rapido: first("faster2"),
    confianca: first("faster3"),
    // 24–33s: maturidade de dados
    problema: first("maturity1"),
    maturidade: at("maturity2", "maturidade"),
    tagDono: at("maturity3", "indicador"),
    tagRegra: at("maturity3", "regra"),
    tagAcesso: at("maturity3", "acesso"),
    // 33–37s: confiar no número
    dataDriven: first("trust1"),
    ter: at("trust1", "ter"),
    dashboard: at("trust1", "dashboard."),
    confiarE: first("trust2"),
    confiar: at("trust2", "confiar"),
    // 37–50s: o produto
    diagnos: at("product1", "Diagnos"),
    menos10: at("product2", "menos"),
    dimensoes: at("product2", "10", 2),
    dmbok: at("product2", "DAMA-DMBOK"),
    indice: at("product3", "índice"),
    fragil: at("product3", "ponto"),
    plano: at("product3", "plano"),
    // 50–56s: a casa na ordem certa + CTA
    antes: first("cta1"),
    telhado: at("cta1", "telhado,"),
    andar: at("cta1", "em"),
    faca: first("cta2"),
    link: first(ctaLine),
    // 56–60s: assinatura
    rhema: at("sign1", "Rhema"),
  };

  const scenes = {
    hook: { from: 0, to: cut(cue.conflict) },
    conflict: { from: cut(cue.conflict), to: cut(cue.ninguem) },
    learn: { from: cut(cue.ninguem), to: cut(cue.faster) },
    faster: { from: cut(cue.faster), to: cut(cue.problema) },
    maturity: { from: cut(cue.problema), to: cut(cue.dataDriven) },
    trust: { from: cut(cue.dataDriven), to: cut(first("product1")) },
    product: { from: cut(first("product1")), to: cut(cue.antes) },
    cta: { from: cut(cue.antes), to: cut(cue.rhema) },
    signature: { from: cut(cue.rhema), to: DURATION_FRAMES },
  };

  // Lema: cada palavra entra no quadro em que é falada
  const lema = words.filter((w) => w.line === "sign2").map((w) => ({ text: w.text.replace(/\.$/, ""), frame: toFrame(w.start) }));

  // Quadros em que há voz (a marca de voz "fala" só nesses trechos)
  const voice = words.map((w) => ({ from: toFrame(w.start), to: toFrame(w.end) }));

  // Pontos de impacto para trilha/SFX (README → "Trilha e efeitos")
  const impacts = {
    hookCut: cue.hookNem,
    question: cue.qual,
    houseBuild: cue.antes,
    logo: cue.rhema,
  };

  return {
    variant,
    narration: source,
    durationInFrames: DURATION_FRAMES,
    narrationEnd: endOf("sign2"),
    cue,
    scenes,
    lema,
    voice,
    impacts,
    words,
  };
}

export type Timeline = ReturnType<typeof makeTimeline>;
export type SceneId = keyof Timeline["scenes"];
