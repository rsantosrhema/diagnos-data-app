import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { verifyInternalApiKey } from "@/lib/auth/internal-key";
import { createAssessmentRepository } from "@/lib/repository/assessment-repo";
import { createMarketInsightsRepository } from "@/lib/repository/market-insights-repo";
import { createAnalysisQueueRepository } from "@/lib/repository/analysis-queue-repo";
import { createLeadRepository } from "@/lib/repository/lead-repo";
import { createBusinessProfileRepository } from "@/lib/repository/business-profile-repo";
import type { BusinessProfileRow } from "@/lib/repository/business-profile-repo";
import { toAgentBusinessProfile } from "@/lib/business-profile/agent-input";
import type { AgentBusinessProfile } from "@/lib/business-profile/schema";
import { createAnalysisService, RESEARCH_RETRY_LIMITS } from "@/lib/service/analysis-service";
import { generateScreenerPdf } from "@/lib/report/report-generator";
import { sendReportEmail } from "@/lib/email/send-report";
import { agentPayloadSchema } from "@/lib/schemas/agent-payload";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { MarketResearch, ResearchFeedback } from "@/lib/agents/types";
import type { JudgeLocale } from "@/lib/agents/judge";
import type { LlmStage } from "@/lib/agents/llm";
import {
  getFallbackLlmModel,
  getFallbackModelId,
  getJudgeSettings,
  getStageModelId,
  getStageLlmModel,
  isProviderUnavailableError,
} from "@/lib/agents/llm";
import type { LanguageModel } from "ai";

import { createHash, timingSafeEqual } from "node:crypto";

const MAX_JOBS_PER_RUN = 5;

/** Tempo máximo que um job pode ficar na fila antes de ser marcado como falha. */
const MAX_STALE_MINUTES = 30;

/** Motivo de não anexar o perfil ao payload, sem expor dados da empresa. */
function perfilAusenteMotivo(row: BusinessProfileRow | null): string {
  if (!row) return "perfil ausente";
  if (row.status !== "confirmado") return `perfil ${row.status}`;
  if (row.sem_perfil) return "sem perfil";
  return "perfil inválido";
}

/** Linha de observabilidade (MOD-08): IDs por etapa, sem chave nem URL. */
function logStageModels(judgeEnabled: boolean): void {
  try {
    const research = getStageModelId("research");
    const analyst = getStageModelId("analyst");
    const writer = getStageModelId("writer");
    const commercial = getStageModelId("commercial");
    const judge = judgeEnabled ? getStageModelId("judge") : "desligado";
    console.info(
      `[analysis-worker] modelos: research=${research} analyst=${analyst} writer=${writer} commercial=${commercial} judge=${judge}`,
    );
  } catch {
    console.info("[analysis-worker] modelos: env inválida");
  }
}

/**
 * Executa uma etapa com o modelo configurado e, se o provedor cair
 * (AI_APICallError, 5xx, "temporarily unavailable") depois das tentativas do
 * SDK, repete uma vez com LLM_FALLBACK_MODEL antes de falhar o job. O log leva
 * apenas etapa e IDs de modelo, nunca dados da empresa.
 */
async function runStageWithFallback<T>(
  stage: LlmStage,
  run: (llm: LanguageModel) => Promise<T>,
): Promise<T> {
  const primaryId = getStageModelId(stage);
  try {
    return await run(getStageLlmModel(stage));
  } catch (err) {
    if (!isProviderUnavailableError(err)) throw err;
    const fallbackId = getFallbackModelId();
    if (fallbackId === primaryId) throw err;
    console.info(
      `[analysis-worker] fallback de modelo: ${stage} ${primaryId} -> ${fallbackId}`,
    );
    return run(getFallbackLlmModel(stage));
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const { createHash, timingSafeEqual } = require("node:crypto") as typeof import("node:crypto");
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
}

function isAuthorized(req: Request): boolean {
  if (verifyInternalApiKey(req)) return true;

  const cronSecret = process.env.CRON_SECRET;
  const provided = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!cronSecret || !provided || !timingSafeEqualStr(provided, cronSecret)) {
    return false;
  }
  return true;
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) {
    console.error("[analysis-worker] tentativa de acesso não autorizada.");
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const supabase = getServiceClient();
  const assessmentRepo = createAssessmentRepository(supabase);
  const queueRepo = createAnalysisQueueRepository(supabase);
  const insightsRepo = createMarketInsightsRepository(supabase);
  const profileRepo = createBusinessProfileRepository(supabase);
  let judgeSettings: ReturnType<typeof getJudgeSettings>;
  try {
    judgeSettings = getJudgeSettings();
  } catch (err) {
    console.error("[analysis-worker] env do juiz inválida; juiz desligado nesta execução:", err);
    judgeSettings = { enabled: false, modelo: "", esforco: "high", maxRetries: 0 };
  }

  const loadAgentProfile = async (leadId: string): Promise<AgentBusinessProfile | null> => {
    try {
      const profileRow = await profileRepo.findByLeadId(leadId);
      const perfil = profileRow ? toAgentBusinessProfile(profileRow) : null;
      if (!perfil) {
        console.info(
          `[analysis-worker] perfil não anexado: ${perfilAusenteMotivo(profileRow)}`,
        );
      }
      return perfil;
    } catch {
      console.info("[analysis-worker] perfil não anexado: falha ao carregar perfil");
      return null;
    }
  };

  const analysisService = createAnalysisService({
    queueRepo,
    insightsRepo,
    orchestrator: {
      research: async (
        payload: AgentPayload,
        options?: { feedback?: ResearchFeedback },
      ) => {
        const { createResearcherAgent } = await import("@/lib/agents/researcher");
        const { Exa } = await import("exa-js");
        const { getEnv } = await import("@/lib/env");
        const { getStageLlmModel } = await import("@/lib/agents/llm");
        const env = getEnv();
        // Refação pedida pelo juiz roda com orçamento reduzido (a 1ª pesquisa
        // já consumiu até 120 s do job): 60 s e uma rodada de aprofundamento.
        const researcher = createResearcherAgent({
          exa: new Exa(env.EXA_API_KEY),
          llm: getStageLlmModel("research"),
          ...(options ? { limits: RESEARCH_RETRY_LIMITS } : {}),
        });
        return options ? researcher.run(payload, options) : researcher.run(payload);
      },
      ...(judgeSettings.enabled
        ? {
            judge: async (input: {
              research: MarketResearch;
              payload: AgentPayload;
              tentativa: number;
              locale?: JudgeLocale;
            }) => {
              const { createJudgeAgent } = await import("@/lib/agents/judge");
              return runStageWithFallback("judge", (llm) =>
                createJudgeAgent({ llm, reasoning: judgeSettings.esforco }).run(input),
              );
            },
          }
        : {}),
      analyst: async (input: { research: unknown; payload: AgentPayload }) => {
        const { createAnalystAgent } = await import("@/lib/agents/analyst");
        return runStageWithFallback("analyst", (llm) =>
          createAnalystAgent({ llm }).run(input as never),
        );
      },
      writer: async (input: { analysis: unknown; payload: AgentPayload }) => {
        const { createWriterAgent } = await import("@/lib/agents/writer");
        return runStageWithFallback("writer", (llm) =>
          createWriterAgent({ llm }).run(input as never),
        );
      },
      commercial: async (input: { payload: AgentPayload; analysis: unknown; insights: unknown }) => {
        const { createCommercialAgent } = await import("@/lib/agents/commercial");
        const { getLlmModel } = await import("@/lib/agents/llm");
        return createCommercialAgent({ llm: getLlmModel() }).run(input as never);
      },
    },
    judgeMaxRetries: judgeSettings.maxRetries,
    ...(judgeSettings.enabled
      ? { judgeInfo: { modelo: judgeSettings.modelo, esforco: judgeSettings.esforco } }
      : {}),
    payloadLoader: async (leadId: string): Promise<AgentPayload | null> => {
      const row = await assessmentRepo.findByLeadId(leadId);
      if (!row) return null;
      const candidate = row.agent_payload;
      if (!candidate || typeof candidate !== "object" || candidate === null) {
        return null;
      }
      const parsed = agentPayloadSchema.safeParse(candidate);
      if (!parsed.success) {
        console.error(
          `[analysis-worker] agent_payload inválido para lead ${leadId}:`,
          parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        );
        return null;
      }
      const perfil = await loadAgentProfile(leadId);
      return perfil ? { ...parsed.data, perfil_negocio: perfil } : parsed.data;
    },
    leadRepo: createLeadRepository(supabase),
    generatePdf: generateScreenerPdf,
    sendEmail: sendReportEmail,
  });

  logStageModels(judgeSettings.enabled);

  // Marca como falha jobs presos na fila por mais de MAX_STALE_MINUTES,
  // para não ficarem "pendente/processando" para sempre.
  let staleFailed = 0;
  try {
    staleFailed = await analysisService.failStale(MAX_STALE_MINUTES);
  } catch (err) {
    console.error("[analysis-worker] falha ao expirar jobs presos na fila:", err);
  }

  let processed = 0;
  for (let i = 0; i < MAX_JOBS_PER_RUN; i++) {
    const { processed: didProcess } = await analysisService.processNext();
    if (!didProcess) break;
    processed++;
  }

  return NextResponse.json({ ok: true, processed, staleFailed }, { status: 200 });
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  return NextResponse.json(
    {
      ok: true,
      envs: {
        llm: Boolean(process.env.LLM_BASE_URL && process.env.LLM_API_KEY),
        exa: Boolean(process.env.EXA_API_KEY),
        resend: Boolean(process.env.RESEND_API_KEY),
        cron: Boolean(process.env.CRON_SECRET),
      },
    },
    { status: 200 },
  );
}
