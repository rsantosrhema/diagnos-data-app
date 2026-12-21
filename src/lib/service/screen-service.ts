import type { LeadRepository } from "@/lib/repository/lead-repo";
import type { AssessmentRepository } from "@/lib/repository/assessment-repo";
import type { ScreenerContract } from "@/lib/screener/contract";
import type { ScreenerSubmission } from "@/lib/schemas/screener";
import type { ScoringCalibration } from "@/lib/screener/scoring-calibration";
import type { InsightsBrief, MarketAnalysis } from "@/lib/agents/types";
import type { CommercialArsenal } from "@/lib/agents/commercial-types";
import { computeScores, computeContextualScores } from "@/lib/screener/scoring";
import { buildAgentPayload } from "@/lib/screener/agent-payload";
import { corporateEmailDomain } from "@/lib/agents/email-domain";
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

export class ScreenServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ScreenServiceError";
  }
}

export interface GeneratePdfInput {
  respondentName: string;
  band: { rotulo: string; descricao: string };
  dimensionScores: {
    name: string;
    nivel: number;
    peso: number;
    pesoPadrao: number;
    areaDmbok: string;
  }[];
  riskDimension: { name: string; nivel: number };
  imbalance: boolean;
  commercialAnswer: string;
  location?: { city: string; state: string | null; pais?: string };
  analysis?: MarketAnalysis;
  insights?: InsightsBrief;
  arsenal?: CommercialArsenal;
}

export function createScreenService(deps: {
  leadRepo: LeadRepository;
  assessmentRepo: AssessmentRepository;
  contract: ScreenerContract;
  loadActiveCalibration: () => Promise<ScoringCalibration>;
  analytics?: AnalyticsEmitter;
}) {
  const { leadRepo, assessmentRepo, contract, loadActiveCalibration } = deps;
  const analytics = deps.analytics ?? analyticsEmitter;

  return {
    async submitScreener(submission: ScreenerSubmission): Promise<{ ok: true }> {
      // 1. Honeypot: discard silently
      if (submission.website && submission.website.trim() !== "") {
        return { ok: true };
      }

      const email = submission.email.trim().toLowerCase();
      const role = submission.role ?? "";
      const profile = submission.profile ?? {};

      // 2. Resolve o lead: via leadId (cadastro na landing) ou fallback por email
      let leadId: string;
      let location: {
        cidade: string | null;
        estado: string | null;
        estadoNome: string | null;
        pais: string;
      };
      if (submission.leadId) {
        const lead = await leadRepo.findById(submission.leadId);
        if (!lead) {
          throw new ScreenServiceError("Lead inválido", 401);
        }
        leadId = lead.id;
        location = {
          cidade: lead.city ?? null,
          estado: lead.state ?? null,
          estadoNome: lead.state_name ?? null,
          pais: lead.pais ?? "BR",
        };
      } else {
        // Fallback: tenta reutilizar lead existente não-concluído
        const existing = await leadRepo.findByEmail(email);
        if (existing && existing.status !== "concluido") {
          leadId = existing.id;
          location = {
            cidade: existing.city ?? null,
            estado: existing.state ?? null,
            estadoNome: existing.state_name ?? null,
            pais: existing.pais ?? "BR",
          };
        } else {
          location = { cidade: null, estado: null, estadoNome: null, pais: "BR" };
          leadId = await createLeadWithRepo({
            leadRepo,
            name: submission.name,
            company: submission.company?.name ?? "",
            email,
            role,
          });
        }
      }

      // 3. Regra do CNPJ por país (antes de gravar qualquer coisa)
      const isBrazil = (location.pais ?? "BR") === "BR";
      const cnpj = submission.cnpj ?? null;
      if (isBrazil && !cnpj) {
        throw new ScreenServiceError("Informe um CNPJ válido", 400);
      }
      if (!isBrazil && cnpj) {
        throw new ScreenServiceError("CNPJ só se aplica a empresas no Brasil", 400);
      }

      // 4. Bloqueia reenvio
      const alreadyDone = await assessmentRepo.existsForLead(leadId);
      if (alreadyDone) {
        throw new ScreenServiceError(
          "Este diagnóstico já foi enviado. Caso precise de ajustes, entre em contato conosco.",
          409,
        );
      }

      // 5. Compute scores (contextual)
      const dimensionAnswers = submission.answers.map((a) => ({
        dimensionId: a.dimensionId,
        nivel: a.nivel,
      }));

      let result;
      try {
        const calibration = await loadActiveCalibration();
        result = computeContextualScores({
          contract,
          calibration,
          answers: dimensionAnswers,
          contextAnswers: submission.context,
          profile,
          role,
        });
      } catch {
        result = computeScores(contract, dimensionAnswers, submission.context, role);
      }

      // 6. Build agent payload
      const agentPayload = buildAgentPayload({
        contract,
        respondent: { name: submission.name, role },
        company: submission.company,
        location,
        business: {
          descricao: submission.businessDescription,
          site: submission.companySite,
          cnpj,
        },
        emailDomain: corporateEmailDomain(email),
        profileAnswers: profile,
        contextAnswers: submission.context,
        dimensionAnswers,
        commercialAnswer: submission.commercialAnswer,
        result,
        consent: {
          accepted: true,
          text: submission.consentText,
          acceptedAt: new Date().toISOString(),
        },
      });

      // 7. Persist assessment response + diagnostic
      try {
        await leadRepo.updateBusinessInfo(leadId, {
          businessDescription: submission.businessDescription,
          companySite: submission.companySite,
          cnpj,
        });

        await assessmentRepo.createAssessmentResponse({
          leadId,
          context: submission.context,
          profile,
          answers: submission.answers,
          commercialAnswer: submission.commercialAnswer,
          consent: {
            accepted: true,
            text: submission.consentText,
            acceptedAt: new Date().toISOString(),
          },
          agentPayload,
        });

        await assessmentRepo.createDiagnostic({
          leadId,
          overallScore: result.score,
          overallLevel: result.band.rotulo === "Inicial" ? 1
            : result.band.rotulo === "Emergente" ? 2
            : result.band.rotulo === "Estruturado" ? 3
            : result.band.rotulo === "Gerenciado" ? 4
            : 5,
          dimensionScores: result.dimensionScores,
          narrative: {
            faixa: result.band.rotulo,
            descricao: result.band.descricao,
            risco: result.riskDimension,
            desequilibrio: result.imbalance,
            cLevel: result.cLevel,
          },
          chartData: result.dimensionScores.map((d) => ({
            dimension: d.name,
            score: d.nivel,
          })),
        });

        await leadRepo.updateStatus(leadId, "concluido");
      } catch {
        throw new ScreenServiceError("Erro ao salvar diagnóstico", 500);
      }

      fireAnalytics(analytics, "screener_submitted", {
        leadId,
        data: { faixa: result.band.rotulo },
      });

      // 8. A geração de relatório agora é disparada sob demanda pelo gerente
      // comercial (painel admin). O submit apenas persiste os dados.
      return { ok: true };
    },
  };
}

async function createLeadWithRepo(params: {
  leadRepo: LeadRepository;
  name: string;
  company: string;
  email: string;
  role: string;
}): Promise<string> {
  const { leadRepo, name, company, email, role } = params;
  try {
    await leadRepo.create({
      name,
      company,
      phone: "",
      email,
      role,
    });
    const created = await leadRepo.findByEmail(email);
    if (!created) {
      throw new ScreenServiceError("Erro ao criar lead", 500);
    }
    return created.id;
  } catch (err: unknown) {
    if (err instanceof ScreenServiceError) throw err;
    const pgError = err as { code?: string };
    if (pgError.code === "23505") {
      throw new ScreenServiceError(
        "Já existe uma solicitação para este email. Verifique seu e-mail ou entre em contato.",
        409,
      );
    }
    throw new ScreenServiceError("Erro ao salvar cadastro", 500);
  }
}

