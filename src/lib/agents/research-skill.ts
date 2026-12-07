import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type LoadedResearchSkill = { metodologia: string; conteudo: string };

const DEFAULT_SKILL_DIR = path.resolve(
  process.cwd(),
  "docs",
  "agents",
  "skills",
);

const SKILL_FILE = "deep-research.md";
const VERSION_PATTERN = /<!--\s*versao:\s*(\S+)\s*-->/i;

export const DEEP_RESEARCH_FALLBACK = [
  "# Metodologia de deep research (fallback embutido)",
  "",
  "## Regra de identidade",
  "- Nunca atribua um fato à empresa sem identidade confirmada ou provável: nome + segmento + localização precisam casar. Homônimos são o erro mais comum.",
  "- O domínio do e-mail é sinal fraco e opcional: nunca use o domínio nem palavras derivadas dele como termo de busca.",
  "- Sem identidade confirmada, pesquise apenas mercado, segmento, porte e região; não pesquise fatos sobre a empresa em si.",
  "",
  "## Eixos de perguntas",
  "- Escolha de 3 a 5 eixos: regulação e compliance de dados do setor no país; tendências de dados e IA no segmento e porte; cadeia de valor e indicadores do setor que dependem de dados; concorrentes regionais e uso de dados; benchmarks de maturidade e investimento em dados.",
  "",
  "## Como escrever queries",
  "- Queries específicas com setor, país/região e ano recente, no idioma do país.",
  "- Evite termos genéricos isolados como análise de dados ou data analytics.",
  "",
  "## Lacunas",
  "- O que não foi encontrado vira lacuna explícita: nunca invente, nunca preencha lacuna com suposição.",
  "",
  "## Citação",
  "- Cada achado cita de 1 a 3 URLs que aparecem nos resultados da busca desta execução; 1 a 3 frases por achado, em português do Brasil.",
].join("\n");

function readVersion(conteudo: string): string {
  const match = conteudo.match(VERSION_PATTERN);
  return match?.[1] ?? "?";
}

export function loadDeepResearchSkill(
  dir: string = DEFAULT_SKILL_DIR,
): LoadedResearchSkill {
  const file = path.join(dir, SKILL_FILE);

  try {
    if (!existsSync(file)) throw new Error("arquivo ausente");
    const conteudo = readFileSync(file, "utf-8");
    return { metodologia: `deep-research@${readVersion(conteudo)}`, conteudo };
  } catch {
    console.warn("[researcher] skill deep-research indisponível, usando fallback");
    return { metodologia: "fallback", conteudo: DEEP_RESEARCH_FALLBACK };
  }
}
