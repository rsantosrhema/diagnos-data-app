import type { AgentPayload } from "@/lib/screener/agent-payload";
import { sanitizeUntrusted } from "./sanitize";
import {
  JUDGE_APPROVAL_THRESHOLD,
  JUDGE_RUBRIC_VERSION,
  selectBestAttempt,
  type JudgeCriterionId,
} from "./judge-rubric";
import { buildResearchFeedback } from "./research-feedback";
import { resolveResearchLocale } from "./research-locale";
import type { JudgeLocale } from "./judge";
import type {
  InsightsBrief,
  JudgeAssessment,
  MarketAnalysis,
  MarketResearch,
  ResearchFeedback,
  ResearchReview,
  ResearchSection,
} from "./types";

// Teto do ciclo pesquisador→juiz inteiro: refações somadas podem estourar o
// visibility timeout do worker mesmo quando cada etapa respeita seu próprio limite.
export const RESEARCH_REVIEW_BUDGET_MS = 200_000;

export interface AgentOutput {
  research: MarketResearch;
  analysis: MarketAnalysis;
  insights: InsightsBrief;
  review?: ResearchReview;
}

export type ResearchReviewEvent =
  | { type: "research"; tentativa: number; durationMs: number }
  | { type: "judge"; tentativa: number; assessment: JudgeAssessment; durationMs: number }
  | { type: "judge_error"; tentativa: number; message: string; durationMs: number }
  | { type: "retry"; proximaTentativa: number; criterios: JudgeCriterionId[] };

export interface ResearchReviewDeps {
  research(
    payload: AgentPayload,
    options?: { feedback?: ResearchFeedback },
  ): Promise<MarketResearch>;
  judge?(input: {
    research: MarketResearch;
    payload: AgentPayload;
    tentativa: number;
    locale?: JudgeLocale;
  }): Promise<JudgeAssessment>;
  maxRetries: number;
  judgeInfo?: { modelo: string; esforco: string };
  onEvent?(event: ResearchReviewEvent): Promise<void> | void;
  now?: () => number;
}

interface Julgamento {
  tentativa: number;
  research: MarketResearch;
  assessment: JudgeAssessment;
}

function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "erro desconhecido";
  const clean = sanitizeUntrusted(raw, 200).replace(/\s+/g, " ").trim();
  return clean.length > 200 ? clean.slice(0, 200) : clean;
}

// Erros do AI SDK (APICallError) carregam o prompt com dados da empresa em
// requestBodyValues; o log leva só a mensagem e a causa, nunca o objeto inteiro.
function describeCause(cause: unknown): string | undefined {
  if (cause === undefined || cause === null) return undefined;
  if (cause instanceof Error) return `${cause.name}: ${cause.message}`;
  if (typeof cause === "string" || typeof cause === "number" || typeof cause === "boolean") {
    return String(cause);
  }
  return typeof cause;
}

function logFields(err: unknown): { message: string; cause?: string } {
  if (!(err instanceof Error)) return { message: typeof err === "string" ? err : "erro desconhecido" };
  const cause = describeCause(err.cause);
  return cause === undefined ? { message: err.message } : { message: err.message, cause };
}

function buildReview(input: {
  status: ResearchReview["status"];
  tentativas: number;
  tentativaEscolhida: number;
  assessment?: JudgeAssessment;
  historico: ResearchReview["historico"];
  judgeInfo?: { modelo: string; esforco: string };
}): ResearchReview {
  const { assessment } = input;

  return {
    versao_rubrica: JUDGE_RUBRIC_VERSION,
    status: input.status,
    tentativas: input.tentativas,
    tentativa_escolhida: input.tentativaEscolhida,
    score: assessment ? assessment.decision.score : null,
    limiar: JUDGE_APPROVAL_THRESHOLD,
    notas: assessment ? assessment.output.notas : [],
    problemas: assessment
      ? assessment.output.problemas.map((p) => sanitizeUntrusted(p.descricao, 300))
      : [],
    historico: input.historico,
    modelo: input.judgeInfo?.modelo ?? null,
    esforco: input.judgeInfo?.esforco ?? null,
  };
}

export async function runResearchWithReview(
  deps: ResearchReviewDeps,
  payload: AgentPayload,
): Promise<{ research: MarketResearch; review: ResearchReview }> {
  const now = deps.now ?? Date.now;
  const { paisNome, idiomaNome } = resolveResearchLocale(payload);
  const locale: JudgeLocale = { paisNome, idiomaNome };
  const maxRetries = Number.isFinite(deps.maxRetries)
    ? Math.max(0, Math.min(3, Math.trunc(deps.maxRetries)))
    : 0;

  const emit = async (event: ResearchReviewEvent): Promise<void> => {
    if (!deps.onEvent) return;
    try {
      await deps.onEvent(event);
    } catch (err) {
      console.error("[orchestrator] falha ao emitir evento do juiz:", err);
    }
  };

  const historico: ResearchReview["historico"] = [];
  const julgamentos: Julgamento[] = [];

  const reviewStart = now();
  let research = await deps.research(payload);
  await emit({ type: "research", tentativa: 1, durationMs: now() - reviewStart });
  historico.push({ tentativa: 1, score: null, aprovado: null });

  let tentativa = 1;

  while (true) {
    if (!deps.judge) {
      return {
        research,
        review: buildReview({
          status: "nao_avaliado",
          tentativas: historico.length,
          tentativaEscolhida: 1,
          historico,
          judgeInfo: deps.judgeInfo,
        }),
      };
    }

    const judgeStart = now();
    let assessment: JudgeAssessment;
    try {
      assessment = await deps.judge({ research, payload, tentativa, locale });
    } catch (err) {
      console.error("[orchestrator] juiz falhou na tentativa", tentativa, logFields(err));
      const message = errorMessage(err);
      await emit({ type: "judge_error", tentativa, message, durationMs: now() - judgeStart });
      historico[historico.length - 1] = {
        tentativa,
        score: null,
        aprovado: null,
        erro: message,
      };

      if (julgamentos.length === 0) {
        return {
          research,
          review: buildReview({
            status: "nao_avaliado",
            tentativas: historico.length,
            tentativaEscolhida: 1,
            historico,
            judgeInfo: deps.judgeInfo,
          }),
        };
      }

      const melhorAnterior = selectBestAttempt(
        julgamentos.map((j) => ({
          tentativa: j.tentativa,
          score: j.assessment.decision.score,
          julgamento: j,
        })),
      )!.julgamento;

      return {
        research,
        review: buildReview({
          status: "baixa_confianca",
          tentativas: historico.length,
          tentativaEscolhida: tentativa,
          assessment: melhorAnterior.assessment,
          historico,
          judgeInfo: deps.judgeInfo,
        }),
      };
    }

    await emit({
      type: "judge",
      tentativa,
      assessment,
      durationMs: now() - judgeStart,
    });
    historico[historico.length - 1] = {
      tentativa,
      score: assessment.decision.score,
      aprovado: assessment.decision.aprovado,
    };
    julgamentos.push({ tentativa, research, assessment });

    if (assessment.decision.aprovado) {
      return {
        research,
        review: buildReview({
          status: "aprovado",
          tentativas: historico.length,
          tentativaEscolhida: tentativa,
          assessment,
          historico,
          judgeInfo: deps.judgeInfo,
        }),
      };
    }

    if (tentativa - 1 >= maxRetries) {
      const melhor = melhorJulgado(julgamentos);
      return {
        research: herdarConcorrentes(melhor, julgamentos),
        review: buildReview({
          status: "baixa_confianca",
          tentativas: historico.length,
          tentativaEscolhida: melhor.tentativa,
          assessment: melhor.assessment,
          historico,
          judgeInfo: deps.judgeInfo,
        }),
      };
    }

    if (now() - reviewStart > RESEARCH_REVIEW_BUDGET_MS) {
      const melhor = melhorJulgado(julgamentos);
      return {
        research: herdarConcorrentes(melhor, julgamentos),
        review: buildReview({
          status: "baixa_confianca",
          tentativas: historico.length,
          tentativaEscolhida: melhor.tentativa,
          assessment: melhor.assessment,
          historico,
          judgeInfo: deps.judgeInfo,
        }),
      };
    }

    const proximaTentativa = tentativa + 1;
    const feedback = buildResearchFeedback(assessment, research, proximaTentativa);
    await emit({
      type: "retry",
      proximaTentativa,
      criterios: feedback.criterios_reprovados,
    });

    const retryStart = now();
    try {
      research = await deps.research(payload, { feedback });
    } catch (err) {
      console.error("[orchestrator] pesquisador falhou na refação", proximaTentativa, logFields(err));
      historico.push({
        tentativa: proximaTentativa,
        score: null,
        aprovado: null,
        erro: errorMessage(err),
      });
      const melhor = melhorJulgado(julgamentos);
      return {
        research: herdarConcorrentes(melhor, julgamentos),
        review: buildReview({
          status: "baixa_confianca",
          tentativas: historico.length,
          tentativaEscolhida: melhor.tentativa,
          assessment: melhor.assessment,
          historico,
          judgeInfo: deps.judgeInfo,
        }),
      };
    }
    await emit({
      type: "research",
      tentativa: proximaTentativa,
      durationMs: now() - retryStart,
    });
    tentativa = proximaTentativa;
    historico.push({ tentativa, score: null, aprovado: null });
  }
}

const SECOES_CONCORRENTES = ["concorrentes", "concorrentes_similares"] as const;

function secaoOkDe(
  research: MarketResearch,
  key: (typeof SECOES_CONCORRENTES)[number],
): ResearchSection | undefined {
  return research.sections.find((section) => section.key === key && section.status === "ok");
}

// Todas as tentativas são do mesmo lead: a seção de concorrentes ok de outra
// tentativa pode substituir a da melhor quando ela está ausente ou com erro.
function herdarConcorrentes(
  melhor: Julgamento,
  julgamentos: readonly Julgamento[],
): MarketResearch {
  const { research } = melhor;
  const doadoras = julgamentos.filter(
    (julgamento) => julgamento.tentativa !== melhor.tentativa,
  );

  let sections = research.sections;
  const sources = new Set(research.sources);
  let mudou = false;

  for (const key of SECOES_CONCORRENTES) {
    const atual = sections.find((section) => section.key === key);
    if (atual?.status === "ok") continue;

    const doadora = doadoras
      .map((julgamento) => secaoOkDe(julgamento.research, key))
      .find((secao): secao is ResearchSection => secao !== undefined);
    if (!doadora) continue;

    sections = sections.some((section) => section.key === key)
      ? sections.map((section) => (section.key === key ? doadora : section))
      : [...sections, doadora];
    for (const result of doadora.results) sources.add(result.url);
    mudou = true;
  }

  return mudou ? { ...research, sections, sources: [...sources] } : research;
}

function melhorJulgado(julgamentos: Julgamento[]): Julgamento {
  const melhor = selectBestAttempt(
    julgamentos.map((j) => ({
      tentativa: j.tentativa,
      score: j.assessment.decision.score,
      julgamento: j,
    })),
  );
  return melhor!.julgamento;
}

export function createAgentOrchestrator(deps: {
  researcher: {
    run(
      payload: AgentPayload,
      options?: { feedback?: ResearchFeedback },
    ): Promise<MarketResearch>;
  };
  judge?(input: {
    research: MarketResearch;
    payload: AgentPayload;
    tentativa: number;
    locale?: JudgeLocale;
  }): Promise<JudgeAssessment>;
  maxRetries?: number;
  judgeInfo?: { modelo: string; esforco: string };
  analyst: {
    run(input: {
      research: MarketResearch;
      payload: AgentPayload;
      review?: ResearchReview;
    }): Promise<MarketAnalysis>;
  };
  writer: {
    run(input: { analysis: MarketAnalysis; payload: AgentPayload }): Promise<InsightsBrief>;
  };
}) {
  return {
    async run(payload: AgentPayload): Promise<AgentOutput> {
      const { research, review } = await runResearchWithReview(
        {
          research: (p, options) =>
            options ? deps.researcher.run(p, options) : deps.researcher.run(p),
          judge: deps.judge,
          maxRetries: deps.maxRetries ?? 2,
          judgeInfo: deps.judgeInfo,
        },
        payload,
      );

      const analysis =
        review.status === "baixa_confianca"
          ? await deps.analyst.run({ research, payload, review })
          : await deps.analyst.run({ research, payload });
      const insights = await deps.writer.run({ analysis, payload });

      return {
        research,
        analysis,
        insights,
        // O review segue opcional aqui para preservar o contrato do teste antigo de
        // createAgentOrchestrator (sem judge); o serviço usa review obrigatório.
        ...(deps.judge ? { review } : {}),
      };
    },
  };
}
