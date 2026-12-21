import type {
  AnalysisQueueJob,
  AnalysisQueueRepository,
  AnalysisQueueStats,
  EnqueueResult,
} from "@/lib/repository/analysis-queue-repo";
import type { MarketInsightsRepository, AnalysisJobLogStep } from "@/lib/repository/market-insights-repo";
import type { LeadRepository } from "@/lib/repository/lead-repo";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { JudgeLocale } from "@/lib/agents/judge";
import type {
  JudgeAssessment,
  MarketResearch,
  MarketAnalysis,
  InsightsBrief,
  ResearchFeedback,
  ResearchReview,
} from "@/lib/agents/types";
import type { CommercialArsenal } from "@/lib/agents/commercial-types";
import { researchReviewSchema } from "@/lib/agents/types";
import {
  runResearchWithReview,
  type ResearchReviewEvent,
} from "@/lib/agents/orchestrator";
import type { GeneratePdfInput } from "@/lib/service/screen-service";
import { stripControlChars } from "@/lib/agents/sanitize";
import { buildPdfInput } from "@/lib/report/build-pdf-input";
import { toPdfLocation } from "@/lib/geo/location-label";
import { analyticsEmitter } from "@/lib/analytics/server";
import type { AnalyticsEmitter, ServerEventName } from "@/lib/analytics/server";

function fireAnalytics(
  analytics: AnalyticsEmitter,
  name: ServerEventName,
  input: { leadId: string; data?: object },
): void {
  try {
    void Promise.resolve(analytics.emit(name, input)).catch(() => {});
  } catch {
    // Falha do analytics nunca pode alterar o fluxo chamador.
  }
}

export class AnalysisServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnalysisServiceError";
  }
}

/**
 * Tempo máximo de job, em ms, a partir do qual a etapa do Arsenal é pulada.
 * O visibility timeout da fila é de 600 s; sem o limite, analista, escritor e
 * Arsenal poderiam estourá-lo e fazer outro worker reprocessar o mesmo lead.
 */
export const ARSENAL_SKIP_AFTER_MS = 420_000;

/**
 * Orçamento do pesquisador nas refações pedidas pelo juiz. A primeira pesquisa
 * já pode ter gasto 120 s do job; repetir esse teto em cada refação empurra o
 * job para além do orçamento do Arsenal. A refação usa 60 s e uma única rodada
 * de aprofundamento (sem novas buscas na segunda rodada).
 */
export const RESEARCH_RETRY_LIMITS = {
  deadlineMs: 60_000,
  round2Queries: 0,
} as const;

export interface SendReportEmailParams {
  to: string;
  subject: string;
  html: string;
  attachment: { filename: string; content: Buffer };
}

export interface AnalysisServiceDeps {
  queueRepo: AnalysisQueueRepository;
  insightsRepo: MarketInsightsRepository;
  orchestrator: {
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
    analyst(input: {
      research: MarketResearch;
      payload: AgentPayload;
      review?: ResearchReview;
    }): Promise<MarketAnalysis>;
    writer(input: {
      analysis: MarketAnalysis;
      payload: AgentPayload;
    }): Promise<InsightsBrief>;
    commercial?(input: {
      payload: AgentPayload;
      analysis: MarketAnalysis;
      insights: InsightsBrief;
    }): Promise<CommercialArsenal>;
  };
  judgeMaxRetries?: number;
  judgeInfo?: { modelo: string; esforco: string };
  payloadLoader: (leadId: string) => Promise<AgentPayload | null>;
  leadRepo: Pick<LeadRepository, "updateStatus" | "findById">;
  generatePdf: (input: GeneratePdfInput) => Promise<{ pdf: Buffer; filename: string }>;
  sendEmail: (params: SendReportEmailParams) => Promise<void>;
  /** Relógio injetável para medir o orçamento de tempo do job. */
  now?: () => number;
  analytics?: AnalyticsEmitter;
}

type PdfLocation = NonNullable<GeneratePdfInput["location"]>;

interface AgentOutput {
  research: MarketResearch;
  analysis: MarketAnalysis;
  insights: InsightsBrief;
  review: ResearchReview;
  arsenal?: CommercialArsenal | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createAnalysisService(deps: AnalysisServiceDeps) {
  const { queueRepo, insightsRepo, orchestrator, payloadLoader, leadRepo, generatePdf, sendEmail } = deps;
  const now = deps.now ?? (() => Date.now());
  const analytics = deps.analytics ?? analyticsEmitter;

  async function requeueWithLock(msgId: string, leadId: string): Promise<boolean> {
    // Lock de in-flight + retry atômico (transação SQL + lock_row):
    // apenas um worker devolve a mensagem à fila. Retorna true se outro worker
    // já fez o requeue (este processamento deve encerrar sem efeitos).
    try {
      const { alreadyRetried } = await queueRepo.resetReadCount(msgId);
      return alreadyRetried;
    } catch (reqErr) {
      console.error(
        `[analysis-service] falha ao requeue do job ${msgId} do lead ${leadId}:`,
        reqErr,
      );
      // Sem garantia de requeue: devolve a mensagem à fila pelo mecanismo de
      // visibility timeout (set_vt) como última alternativa, mas nunca dispara
      // e-mail duplicado a partir daqui.
      try {
        await queueRepo.requeue(msgId);
      } catch (vtErr) {
        console.error(
          `[analysis-service] falha no fallback de requeue do job ${msgId} do lead ${leadId}:`,
          vtErr,
        );
      }
      return false;
    }
  }

  async function logEventSafe(
    leadId: string,
    step: AnalysisJobLogStep,
    message?: string,
    durationMs?: number,
  ): Promise<void> {
    try {
      await insightsRepo.logEvent(leadId, step, message, durationMs);
    } catch (logErr) {
      console.error(
        `[analysis-service] falha ao registrar evento ${step} do lead ${leadId}:`,
        logErr,
      );
    }
  }

  async function runCommercialStep(
    payload: AgentPayload,
    output: AgentOutput,
    leadId: string,
    pipelineStart: number,
  ): Promise<CommercialArsenal | null> {
    if (!orchestrator.commercial) return null;
    const startedAt = now();
    if (startedAt - pipelineStart > ARSENAL_SKIP_AFTER_MS) {
      // O relatório já tem diagnóstico, análise e insights: o Arsenal é
      // complementar e pode ser omitido para não estourar o tempo do job.
      await logEventSafe(leadId, "arsenal_failed", "pulado: orçamento de tempo do job");
      return null;
    }
    try {
      const arsenal = await orchestrator.commercial({
        payload,
        analysis: output.analysis,
        insights: output.insights,
      });
      await logEventSafe(leadId, "arsenal", undefined, now() - startedAt);
      return arsenal;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "erro desconhecido no agente comercial";
      console.error(
        `[analysis-service] falha no agente comercial do lead ${leadId}:`,
        message,
      );
      await logEventSafe(leadId, "arsenal_failed", message, now() - startedAt);
      return null;
    }
  }

  async function sendAnalysisEmail(opts: {
    leadId: string;
    payload: AgentPayload | null;
    output?: AgentOutput;
    location?: PdfLocation;
  }): Promise<{ pdf: boolean; email: boolean }> {
    let pdfMs = 0;
    let emailMs = 0;
    let pdfOk = false;
    let emailOk = false;

    try {
      const pdfStart = Date.now();
      const pdfResult = await generatePdf(
        buildPdfInput(
          opts.payload!,
          {
            analysis: opts.output?.analysis,
            insights: opts.output?.insights,
            arsenal: opts.output?.arsenal ?? undefined,
          },
          opts.location,
        ),
      );
      pdfMs = Date.now() - pdfStart;
      pdfOk = true;
      await insightsRepo.logEvent(opts.leadId, "pdf", undefined, pdfMs);
      fireAnalytics(analytics, "report_generated", { leadId: opts.leadId });

      const to = process.env.MANAGER_NOTIFICATION_EMAIL ?? "comercial@rhemadata.com";
      const solicitanteNome = stripControlChars(opts.payload!.solicitante.nome);
      const emailStart = Date.now();
      await sendEmail({
        to,
        subject: `Diagnóstico de Maturidade — ${solicitanteNome}`,
        html: `<p>Diagnóstico recebido de <strong>${escapeHtml(opts.payload!.solicitante.nome)}</strong> (${escapeHtml(opts.payload!.solicitante.cargo)}).</p><p>Faixa: <strong>${escapeHtml(opts.payload!.score.faixa)}</strong></p>`,
        attachment: { filename: pdfResult.filename, content: pdfResult.pdf },
      });
      emailMs = Date.now() - emailStart;
      emailOk = true;
      await insightsRepo.logEvent(opts.leadId, "email", undefined, emailMs);
      fireAnalytics(analytics, "report_email_sent", { leadId: opts.leadId });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "erro desconhecido";
      const step = pdfOk ? "email_failed" : "pdf_failed";
      console.error(
        `[analysis-service] ${pdfOk ? "falha ao enviar e-mail" : "falha ao gerar PDF"} do relatório para lead ${opts.leadId}:`,
        message,
      );
      try {
        await insightsRepo.logEvent(
          opts.leadId,
          step,
          message,
          step === "email_failed" ? emailMs || undefined : pdfMs || undefined,
        );
      } catch (logErr) {
        console.error(
          `[analysis-service] falha ao registrar evento ${step} do lead ${opts.leadId}:`,
          logErr,
        );
      }
    }

    return { pdf: pdfOk, email: emailOk };
  }

  async function resolveLocation(leadId: string): Promise<PdfLocation | undefined> {
    try {
      const lead = await leadRepo.findById(leadId);
      return toPdfLocation(lead);
    } catch (err) {
      // Localização é informação auxiliar: uma falha de leitura nunca pode
      // impedir a geração do PDF.
      console.error(
        `[analysis-service] falha ao carregar localização do lead ${leadId}:`,
        err,
      );
      return undefined;
    }
  }

  return {
    async enqueue(leadId: string): Promise<EnqueueResult> {
      return queueRepo.enqueue(leadId);
    },

    async failStale(maxAgeMinutes: number): Promise<number> {
      return queueRepo.failStale(maxAgeMinutes);
    },

    async processNext(): Promise<{ processed: boolean }> {
      let job;
      try {
        job = await queueRepo.read();
      } catch (err) {
        // infra: fila indisponível — não derruba o worker
        console.error("[analysis-service] falha ao ler job:", err);
        return { processed: false };
      }

      if (!job) return { processed: false };

      const leadId = job.leadId;
      let payload: AgentPayload | null = null;
      let location: PdfLocation | undefined;
      const pipelineStart = now();

      try {
        payload = await payloadLoader(leadId);
        if (!payload) {
          const ackMs = Date.now() - pipelineStart;
          await insightsRepo.logEvent(leadId, "failed", "agent_payload não encontrado para o lead");
          await queueRepo.ack(job.msgId, leadId, "falha", "agent_payload não encontrado para o lead", ackMs);
          return { processed: true };
        }

        location = await resolveLocation(leadId);

        const output = await runPipelineWithLogs(payload, leadId);
        const reviewParse = researchReviewSchema.safeParse(output.review);
        if (!reviewParse.success) {
          console.error(
            "[analysis-service] research_review inválido:",
            reviewParse.error.flatten(),
          );
        }
        const arsenal = await runCommercialStep(payload, output, leadId, pipelineStart);
        await insightsRepo.upsert({
          leadId,
          research: output.research,
          analysis: output.analysis,
          insights: output.insights,
          sources: output.research.sources,
          status: "analisado",
          arsenal,
          ...(reviewParse.success ? { researchReview: reviewParse.data } : {}),
        });

        const emailResult = await sendAnalysisEmail({
          leadId,
          payload,
          output: { ...output, arsenal },
          location,
        });

        const totalMs = Date.now() - pipelineStart;
        if (emailResult.pdf) {
          await queueRepo.ack(job.msgId, leadId, "analisado", undefined, totalMs);
        } else {
          // PDF não foi produzido: relatório não existe → falha real + marcado
          // para reprocessamento manual.
          await queueRepo.ack(job.msgId, leadId, "falha", "Falha ao gerar o PDF do relatório", totalMs);
          try {
            await leadRepo.updateStatus(leadId, "analise_pendente");
          } catch (statusErr) {
            console.error(
              `[analysis-service] falha ao marcar lead ${leadId} como analise_pendente:`,
              statusErr,
            );
          }
        }

        return { processed: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "erro desconhecido no pipeline";
        console.error(`[analysis-service] pipeline falhou para lead ${leadId}:`, message);
        const totalMs = Date.now() - pipelineStart;

        await logEventSafe(leadId, "failed", message, totalMs);

        let attempts = 0;
        try {
          const row = await insightsRepo.findByLeadId(leadId);
          attempts = row?.attempts ?? 0;
        } catch {
          /* tenta retry mesmo sem conseguir ler attempts */
        }

        if (attempts < 2) {
          // Retry único: devolve a mensagem à fila sem arquivar. O lead fica
          // 'pendente' para bloquear re-enfileiramento duplicado via admin.
          //
          // O e-mail de fallback NÃO é enviado aqui: o job ainda vai ser
          // reprocessado (possivelmente com sucesso) e o envio seria duplicado.
          // O e-mail só sai na falha definitiva (attempts >= 2), via
          // sendAnalysisEmail abaixo.
          const alreadyRetried = await requeueWithLock(job.msgId, leadId);
          if (alreadyRetried) {
            // Outro worker já devolveu esta mensagem à fila (o lock de
            // in-flight impediu a leitura dupla): não arquiva, não envia
            // e-mail, apenas encerra este processamento.
            return { processed: true };
          }

          try {
            await leadRepo.updateStatus(leadId, "analise_pendente");
          } catch (statusErr) {
            console.error(
              `[analysis-service] falha ao marcar lead ${leadId} como analise_pendente:`,
              statusErr,
            );
          }
          // Job devolvido à fila para nova tentativa (sem e-mail de fallback —
          // o envio só acontece na falha definitiva).
          try {
            await insightsRepo.logEvent(
              leadId,
              "requeue",
              "Job devolvido à fila para nova tentativa",
            );
          } catch (logErr) {
            console.error(
              `[analysis-service] falha ao registrar evento requeue do lead ${leadId}:`,
              logErr,
            );
          }
          return { processed: true };
        }

        // Falha definitiva após a(s) tentativa(s) de retry.
        try {
          await queueRepo.ack(job.msgId, leadId, "falha", message, totalMs);
        } catch (ackErr) {
          console.error(
            `[analysis-service] falha ao arquivar job ${job.msgId} do lead ${leadId}:`,
            ackErr,
          );
        }
        if (payload) {
          try {
            await leadRepo.updateStatus(leadId, "analise_pendente");
          } catch (statusErr) {
            console.error(
              `[analysis-service] falha ao marcar lead ${leadId} como analise_pendente:`,
              statusErr,
            );
          }
          // EMAIL-03: fallback — PDF básico (sem insights/analysis). O e-mail
          // só é enviado aqui, na falha definitiva, para nunca duplicar envio
          // em conjunto com um retry pendente na fila.
          await sendAnalysisEmail({ leadId, payload, location });
        }
        return { processed: true };
      }
    },

    async requeueWithLock(
      msgId: string,
      leadId: string,
    ): Promise<boolean> {
      // Lock de in-flight + retry atômico (transação SQL + lock_row):
      // apenas um worker devolve a mensagem à fila. Retorna true se outro
      // worker já fez o requeue desta mensagem.
      const { alreadyRetried } = await queueRepo.resetReadCount(msgId);
      return alreadyRetried;
    },
  };

  async function runPipelineWithLogs(payload: AgentPayload, leadId: string): Promise<AgentOutput> {
    const onEvent = async (event: ResearchReviewEvent): Promise<void> => {
      switch (event.type) {
        case "research":
          await logEventSafe(leadId, "researcher", `tentativa ${event.tentativa}`, event.durationMs);
          break;
        case "judge": {
          const { aprovado, score, gatesReprovados } = event.assessment.decision;
          const gates = gatesReprovados.length
            ? `; eliminatórios: ${gatesReprovados.join(", ")}`
            : "";
          await logEventSafe(
            leadId,
            "judge",
            `tentativa ${event.tentativa}: ${aprovado ? "aprovado" : "reprovado"}, score ${score}/100${gates}`,
            event.durationMs,
          );
          break;
        }
        case "judge_error":
          await logEventSafe(leadId, "judge", `erro: ${event.message}`, event.durationMs);
          break;
        case "retry":
          await logEventSafe(
            leadId,
            "research_retry",
            `refazendo pesquisa (tentativa ${event.proximaTentativa}): ${event.criterios.join(", ")}`,
          );
          break;
      }
    };

    const { research, review } = await runResearchWithReview(
      {
        research: (p, options) =>
          options ? orchestrator.research(p, options) : orchestrator.research(p),
        judge: orchestrator.judge,
        maxRetries: deps.judgeMaxRetries ?? 1,
        judgeInfo: deps.judgeInfo,
        onEvent,
      },
      payload,
    );

    let startedAt = Date.now();
    const analysis =
      review.status === "baixa_confianca"
        ? await orchestrator.analyst({ research, payload, review })
        : await orchestrator.analyst({ research, payload });
    await insightsRepo.logEvent(leadId, "analyst", undefined, Date.now() - startedAt);

    startedAt = Date.now();
    const insights = await orchestrator.writer({ analysis, payload });
    await insightsRepo.logEvent(leadId, "writer", undefined, Date.now() - startedAt);

    return { research, analysis, insights, review };
  }
}
