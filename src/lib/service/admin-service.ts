import type { LeadRepository } from "@/lib/repository/lead-repo";
import type { AssessmentRepository } from "@/lib/repository/assessment-repo";
import type { MarketInsightsRepository } from "@/lib/repository/market-insights-repo";
import type { AnalysisQueueRepository } from "@/lib/repository/analysis-queue-repo";
import type { BusinessProfileRepository } from "@/lib/repository/business-profile-repo";
import type {
  AdminDashboardResponseDTO,
  AdminLeadRowDTO,
  AdminKpisDTO,
  AdminLogEntryDTO,
  AdminQueueStatsDTO,
} from "@/lib/dto/admin";
import type { MarketInsightsStatus } from "@/lib/repository/market-insights-repo";
import type { GeneratePdfInput } from "@/lib/service/screen-service";
import { agentPayloadSchema } from "@/lib/schemas/agent-payload";
import { marketAnalysisSchema, insightsBriefSchema } from "@/lib/agents/types";
import { commercialArsenalSchema } from "@/lib/agents/commercial-types";
import { buildPdfInput } from "@/lib/report/build-pdf-input";
import { toPdfLocation } from "@/lib/geo/location-label";

export class AdminServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "AdminServiceError";
  }
}

const ENQUEUEABLE_STATUSES = new Set([
  "concluido",
  "analisado",
  "falha",
  "analise_pendente",
]);

type PdfLocation = NonNullable<GeneratePdfInput["location"]>;

export function createAdminService(deps: {
  leadRepo: LeadRepository;
  assessmentRepo: AssessmentRepository;
  marketInsightsRepo: MarketInsightsRepository;
  queueRepo: AnalysisQueueRepository;
  logLoader: (limit: number) => Promise<AdminLogEntryDTO[]>;
  analysisService: { enqueue(leadId: string): Promise<{ ok: boolean; queued: boolean }> };
  generatePdf?: (input: GeneratePdfInput) => Promise<{ pdf: Buffer; filename: string }>;
  businessProfileRepo?: Pick<BusinessProfileRepository, "findByLeadId">;
}) {
  const { leadRepo, assessmentRepo, marketInsightsRepo, queueRepo, logLoader, analysisService, generatePdf, businessProfileRepo } = deps;

  return {
    async getDashboard(): Promise<AdminDashboardResponseDTO> {
      const leads = await leadRepo.findAll();
      const [assessments, insights, queueStats, logs] = await Promise.all([
        Promise.all(leads.map((l) => assessmentRepo.existsForLead(l.id))),
        Promise.all(leads.map((l) => marketInsightsRepo.findByLeadId(l.id))),
        queueRepo.stats(),
        logLoader(50),
      ]);

      const rows: AdminLeadRowDTO[] = leads.map((lead, i) => {
        const insight = insights[i];
        const queuedAt = insight?.queued_at ?? null;
        const ageSeconds =
          queuedAt && insight?.status !== "analisado" && insight?.status !== "falha"
            ? Math.max(0, Math.round((Date.now() - new Date(queuedAt).getTime()) / 1000))
            : null;
        return {
          leadId: lead.id,
          name: lead.name,
          company: lead.company,
          email: lead.email,
          leadStatus: lead.status,
          hasDiagnostic: assessments[i],
          analysisStatus: insight ? (insight.status as MarketInsightsStatus) : null,
          analysisUpdatedAt: insight ? insight.updated_at : null,
          analysisQueuedAt: insight ? insight.queued_at : null,
          processingStartedAt: insight ? insight.processing_started_at : null,
          attempts: insight ? insight.attempts : 0,
          errorMessage: insight ? insight.error : null,
          ageSeconds,
        };
      });

      const kpis: AdminKpisDTO = {
        leadsTotal: leads.length,
        diagnosticosConcluidos: rows.filter((r) => r.hasDiagnostic).length,
        relatoriosPendentes: rows.filter(
          (r) => r.analysisStatus === "pendente" || r.analysisStatus === "processando",
        ).length,
        relatoriosFalha: rows.filter((r) => r.analysisStatus === "falha").length,
        relatoriosEmProcessamento: rows.filter((r) => r.analysisStatus === "processando").length,
      };

      const queue: AdminQueueStatsDTO = {
        queueLength: queueStats.queueLength,
        oldestAgeSec: queueStats.oldestAgeSec,
        pendente: queueStats.pendente,
        processando: queueStats.processando,
        analisado: queueStats.analisado,
        falha: queueStats.falha,
      };

      return { kpis, rows, queue, logs };
    },

    async generateReport(leadId: string): Promise<{ ok: true; queued: true }> {
      const lead = await leadRepo.findById(leadId);
      if (!lead) {
        throw new AdminServiceError("Lead não encontrado ou sem diagnóstico", 400);
      }

      const hasDiagnostic = await assessmentRepo.existsForLead(leadId);
      if (!hasDiagnostic) {
        throw new AdminServiceError("Lead não encontrado ou sem diagnóstico", 400);
      }

      if (!ENQUEUEABLE_STATUSES.has(lead.status)) {
        throw new AdminServiceError("Lead sem relatório gerável", 400);
      }

      if (!businessProfileRepo) {
        throw new AdminServiceError("Erro interno", 500);
      }
      const profile = await businessProfileRepo.findByLeadId(leadId);
      if (!profile || profile.status !== "confirmado") {
        throw new AdminServiceError(
          "Confirme o perfil do negócio antes de gerar o relatório",
          409,
        );
      }

      const enqueued = await analysisService.enqueue(leadId);
      if (!enqueued.queued) {
        throw new AdminServiceError(
          "Relatório já está na fila ou em processamento",
          409,
        );
      }
      return { ok: true, queued: true };
    },

    async cancelReport(leadId: string): Promise<{ ok: true; cancelled: true }> {
      const { cancelled } = await queueRepo.cancel(leadId);
      if (!cancelled) {
        throw new AdminServiceError("Não há relatório em andamento para este lead", 409);
      }
      return { ok: true, cancelled: true };
    },

    async getReportPdf(
      leadId: string,
    ): Promise<{ pdf: Buffer; filename: string }> {
      const lead = await leadRepo.findById(leadId);
      if (!lead) {
        throw new AdminServiceError("Lead não encontrado", 404);
      }

      const assessment = await assessmentRepo.findByLeadId(leadId);
      if (!assessment) {
        throw new AdminServiceError("Diagnóstico não encontrado", 404);
      }

      const insights = await marketInsightsRepo.findByLeadId(leadId);
      if (!insights || insights.status !== "analisado") {
        throw new AdminServiceError(
          "Relatório ainda não disponível",
          409,
        );
      }

      const payloadParsed = agentPayloadSchema.safeParse(assessment.agent_payload);
      if (!payloadParsed.success) {
        throw new AdminServiceError("Diagnóstico indisponível", 404);
      }

      const analysisParsed = marketAnalysisSchema.safeParse(insights.analysis);
      const briefParsed = insightsBriefSchema.safeParse(insights.insights);
      const arsenalParsed = commercialArsenalSchema.safeParse(insights.arsenal);

      if (!generatePdf) {
        throw new AdminServiceError("Geração de PDF indisponível", 500);
      }

      const location: PdfLocation | undefined = toPdfLocation(lead);

      return generatePdf(
        buildPdfInput(
          payloadParsed.data,
          {
            analysis: analysisParsed.success ? analysisParsed.data : undefined,
            insights: briefParsed.success ? briefParsed.data : undefined,
            arsenal: arsenalParsed.success ? arsenalParsed.data : undefined,
          },
          location,
        ),
      );
    },
  };
}
