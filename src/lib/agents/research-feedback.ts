import { JUDGE_RUBRIC, type JudgeCriterionId } from "./judge-rubric";
import { sanitizeUntrusted } from "./sanitize";
import {
  researchFeedbackSchema,
  type JudgeAssessment,
  type MarketResearch,
  type ResearchFeedback,
  type ResearchSection,
} from "./types";

const MAX_INSTRUCOES = 1000;
const MAX_PROBLEMA = 300;
const MAX_PROBLEMAS = 10;
const MAX_QUERY = 200;
const MAX_QUERIES = 4;
const MAX_URL = 500;
const MAX_FONTES = 20;
const GATE_MIN_NOTA = 3;

function oneLine(value: string, max: number): string {
  const clean = sanitizeUntrusted(value, max).replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max) : clean;
}

function buildCriteriosReprovados(
  assessment: JudgeAssessment,
): JudgeCriterionId[] {
  const notas = new Map(
    assessment.output.notas.map((nota) => [nota.criterio, nota.nota]),
  );

  return JUDGE_RUBRIC.filter((criterio) => (notas.get(criterio.id) ?? 0) < GATE_MIN_NOTA).map(
    (criterio) => criterio.id,
  );
}

function buildQueriesSugeridas(
  assessment: JudgeAssessment,
): ResearchFeedback["queries_sugeridas"] {
  const vistas = new Set<ResearchSection["key"]>();
  const queries: ResearchFeedback["queries_sugeridas"] = [];

  for (const sugestao of assessment.output.feedback_pesquisador.queries_sugeridas) {
    if (vistas.has(sugestao.key)) continue;
    const query = oneLine(sugestao.query, MAX_QUERY);
    if (!query) continue;
    vistas.add(sugestao.key);
    queries.push({ key: sugestao.key, query });
    if (queries.length >= MAX_QUERIES) break;
  }

  return queries;
}

function buildDescartarFontes(
  assessment: JudgeAssessment,
  research: MarketResearch,
): string[] {
  const permitidas = new Set(research.sources);
  const vistas = new Set<string>();
  const urls: string[] = [];

  for (const url of assessment.output.feedback_pesquisador.descartar_fontes) {
    if (!permitidas.has(url) || vistas.has(url)) continue;
    vistas.add(url);
    const limpa = sanitizeUntrusted(url, MAX_URL);
    urls.push(limpa.length > MAX_URL ? limpa.slice(0, MAX_URL) : limpa);
    if (urls.length >= MAX_FONTES) break;
  }

  return urls;
}

export function buildResearchFeedback(
  assessment: JudgeAssessment,
  research: MarketResearch,
  proximaTentativa: number,
): ResearchFeedback {
  return researchFeedbackSchema.parse({
    tentativa: proximaTentativa,
    instrucoes: oneLine(assessment.output.feedback_pesquisador.instrucoes, MAX_INSTRUCOES),
    problemas: assessment.output.problemas
      .slice(0, MAX_PROBLEMAS)
      .map((problema) => oneLine(problema.descricao, MAX_PROBLEMA))
      .filter((problema) => problema.length > 0),
    criterios_reprovados: buildCriteriosReprovados(assessment),
    queries_sugeridas: buildQueriesSugeridas(assessment),
    descartar_fontes: buildDescartarFontes(assessment, research),
  });
}
