import { agentPayloadSchema } from "@/lib/schemas/agent-payload";
import type { LeadRepository, LeadRow } from "@/lib/repository/lead-repo";
import type { AssessmentRepository } from "@/lib/repository/assessment-repo";
import type {
  BusinessProfileRepository,
  BusinessProfileRow,
} from "@/lib/repository/business-profile-repo";
import type { AnalysisJobLogStep } from "@/lib/repository/market-insights-repo";
import {
  businessProfileSchema,
  type BusinessProfile,
  type ProfileIdentity,
  type ProfileSources,
} from "@/lib/business-profile/schema";
import { toBusinessProfileDTO, type BusinessProfileDTO } from "@/lib/dto/business-profile";
import type { CnpjLookup } from "@/lib/integrations/brasilapi";
import type { SiteContent } from "@/lib/integrations/site-content";
import type {
  CompanyWebSearch,
  CompanyWebSearchInput,
} from "@/lib/integrations/company-web-search";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import { normalizeCompanySite } from "@/lib/validation/site-url";
import { normalizeCnpj } from "@/lib/validation/cnpj";

export class BusinessProfileServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "BusinessProfileServiceError";
  }
}

export const PROFILE_BUDGET_MS = 60_000;
export const PROFILE_LLM_TIMEOUT_MS = 40_000;
export const CNPJ_TIMEOUT_MS = 6_000;
export const SITE_TIMEOUT_MS = 15_000;

const FAILURE_MESSAGE = "Não foi possível gerar o perfil";
const GENERATING_MESSAGE = "Perfil em geração; aguarde";
const NO_DIAGNOSTIC_MESSAGE = "Lead sem diagnóstico";

type Manager = { id: string; email?: string };
type Entradas = { descricao: string | null; site: string | null; cnpj: string | null };

type ProfileAgent = {
  run(input: {
    payload: AgentPayload;
    cnpj: CnpjLookup | null;
    site: SiteContent | null;
    web: CompanyWebSearch | null;
    fontes: ProfileSources;
    signal?: AbortSignal;
  }): Promise<{ perfil: BusinessProfile; identidade: ProfileIdentity }>;
};

const LEGACY_IDENTITY: ProfileIdentity = {
  status: "insuficiente",
  confianca: 0,
  justificativa:
    "O lead não informou descrição, site nem CNPJ; não há fonte para descrever o modelo de negócio.",
  fontes_coerentes: [],
  alertas: [],
};

const EMPTY_SOURCES: ProfileSources = {
  cnpj: { status: "ausente" },
  site: { status: "ausente", caracteres: 0 },
  frase: { status: "ausente" },
  web: { status: "ausente", resultados: 0, caracteres: 0 },
};

function emptyRow(leadId: string): BusinessProfileRow {
  return {
    lead_id: leadId,
    status: "falha",
    origem: "llm",
    fontes: null,
    perfil_gerado: null,
    identidade: null,
    perfil_editado: null,
    editado_por: null,
    editado_por_email: null,
    editado_em: null,
    perfil_confirmado: null,
    sem_perfil: false,
    confirmado_por: null,
    confirmado_por_email: null,
    confirmado_em: null,
    modelo: null,
    erro: null,
    entradas_editadas_por: null,
    entradas_editadas_por_email: null,
    entradas_editadas_em: null,
    geracao_iniciada_em: null,
    gerado_em: null,
    modelo_negocio: null,
    pais: null,
    uf: null,
    municipio: null,
    created_at: new Date(0).toISOString(),
    updated_at: new Date(0).toISOString(),
  };
}

function firstFilled(
  primary: string | null | undefined,
  fallback: string | null | undefined,
): string | null {
  if (primary != null && primary.trim() !== "") return primary;
  if (fallback != null && fallback.trim() !== "") return fallback;
  return null;
}

function resolveEntradas(lead: LeadRow, payload: AgentPayload | null): Entradas {
  return {
    descricao: firstFilled(lead.business_description, payload?.empresa.descricao_negocio),
    site: firstFilled(lead.company_site, payload?.empresa.site),
    cnpj: firstFilled(lead.cnpj, payload?.empresa.cnpj),
  };
}

function isBrazil(pais: string | null | undefined): boolean {
  return (pais ?? "BR").trim().toUpperCase() === "BR";
}

function buildSources(input: {
  leadBr: boolean;
  entradas: Entradas;
  cnpj: CnpjLookup | null;
  site: SiteContent | null;
  web: CompanyWebSearch | null;
}): ProfileSources {
  const { leadBr, entradas, cnpj, site, web } = input;

  let cnpjSource: ProfileSources["cnpj"];
  if (!leadBr) {
    cnpjSource = { status: "nao_aplicavel" };
  } else if (!cnpj) {
    cnpjSource = { status: "ausente" };
  } else if (cnpj.status === "ok") {
    cnpjSource = { status: "ok", dados: cnpj.dados };
  } else {
    cnpjSource = { status: cnpj.status };
  }

  let siteSource: ProfileSources["site"];
  if (!site) {
    siteSource = { status: "ausente", caracteres: 0 };
  } else if (site.status === "ok") {
    siteSource = {
      status: "ok",
      url: site.url,
      ...(site.titulo ? { titulo: site.titulo } : {}),
      caracteres: site.caracteres,
    };
  } else {
    siteSource = { status: site.status, url: site.url, caracteres: 0 };
  }

  let webSource: NonNullable<ProfileSources["web"]>;
  if (!web) {
    webSource = { status: "nao_aplicavel", resultados: 0, caracteres: 0 };
  } else if (web.status === "ok") {
    webSource = { status: "ok", resultados: web.resultados, caracteres: web.caracteres };
  } else {
    webSource = { status: web.status, resultados: 0, caracteres: 0 };
  }

  return {
    cnpj: cnpjSource,
    site: siteSource,
    frase: { status: entradas.descricao ? "ok" : "ausente" },
    web: webSource,
  };
}

function sameProfile(a: BusinessProfile, b: BusinessProfile): boolean {
  return (
    a.descricao_curta === b.descricao_curta &&
    a.modelo_negocio === b.modelo_negocio &&
    a.modelo_negocio_detalhe === b.modelo_negocio_detalhe &&
    a.publico === b.publico &&
    a.clientes_alvo === b.clientes_alvo &&
    a.o_que_vende.join("\u0000") === b.o_que_vende.join("\u0000") &&
    a.canais.join("\u0000") === b.canais.join("\u0000") &&
    a.palavras_chave_mercado.join("\u0000") === b.palavras_chave_mercado.join("\u0000") &&
    a.tipos_concorrente.join("\u0000") === b.tipos_concorrente.join("\u0000")
  );
}

function logMessage(identidade: ProfileIdentity, fontes: ProfileSources): string {
  return `identidade ${identidade.status} (${identidade.confianca}); cnpj ${fontes.cnpj.status}; site ${fontes.site.status}; web ${fontes.web?.status ?? "ausente"}`;
}

export function createBusinessProfileService(deps: {
  leadRepo: Pick<LeadRepository, "findById" | "updateCompanyIdentifiers">;
  assessmentRepo: Pick<AssessmentRepository, "findByLeadId">;
  profileRepo: BusinessProfileRepository;
  logEvent: (
    leadId: string,
    step: AnalysisJobLogStep,
    message?: string,
    durationMs?: number,
  ) => Promise<void>;
  fetchCnpj: (cnpj: string, signal: AbortSignal) => Promise<CnpjLookup>;
  fetchSite: (url: string, signal: AbortSignal) => Promise<SiteContent>;
  fetchWeb: (input: CompanyWebSearchInput, signal: AbortSignal) => Promise<CompanyWebSearch>;
  agent: ProfileAgent;
  modelId: string;
  now?: () => number;
}) {
  const {
    leadRepo,
    assessmentRepo,
    profileRepo,
    logEvent,
    fetchCnpj,
    fetchSite,
    fetchWeb,
    agent,
    modelId,
  } = deps;
  const nowMs = deps.now ?? (() => Date.now());
  const nowIso = () => new Date(nowMs()).toISOString();

  async function loadLead(
    leadId: string,
  ): Promise<{ lead: LeadRow; payload: AgentPayload | null }> {
    const [lead, assessment] = await Promise.all([
      leadRepo.findById(leadId),
      assessmentRepo.findByLeadId(leadId),
    ]);
    if (!lead || !assessment) {
      throw new BusinessProfileServiceError(NO_DIAGNOSTIC_MESSAGE, 404);
    }
    const parsed = agentPayloadSchema.safeParse(assessment.agent_payload);
    return { lead, payload: parsed.success ? parsed.data : null };
  }

  async function logSafe(
    leadId: string,
    step: AnalysisJobLogStep,
    message?: string,
    durationMs?: number,
  ): Promise<void> {
    try {
      await logEvent(leadId, step, message, durationMs);
    } catch {
      // Falha de log nunca derruba a operação do gerente.
    }
  }

  // A geração pode falhar por erro do provedor, mas o status do perfil não
  // pode ficar preso em "gerando": uma segunda tentativa cobre erros
  // transitórios e a própria RPC libera nova geração após 3 minutos. Em
  // qualquer caso a resposta ao gerente não vira 500 por causa do markFailed.
  async function markFailedBestEffort(
    leadId: string,
    data: { erro: string; fontes: ProfileSources | null; modelo: string | null },
  ): Promise<boolean> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await profileRepo.markFailed(leadId, data);
        return true;
      } catch (err) {
        console.error(
          `[business-profile] falha ao marcar status de falha (tentativa ${attempt + 1}) para ${leadId}:`,
          err,
        );
      }
    }
    return false;
  }

  function dtoFromRow(
    base: BusinessProfileRow | null,
    leadId: string,
    overrides: Partial<BusinessProfileRow>,
    entradas: Entradas,
  ): BusinessProfileDTO {
    return toBusinessProfileDTO({ ...(base ?? emptyRow(leadId)), ...overrides }, entradas);
  }

  return {
    async generate(
      leadId: string,
      opts: { regenerate?: boolean } = {},
    ): Promise<BusinessProfileDTO> {
      const { lead, payload } = await loadLead(leadId);
      const entradas = resolveEntradas(lead, payload);
      const existing = await profileRepo.findByLeadId(leadId);
      const legacy = !entradas.descricao && !entradas.site && !entradas.cnpj;

      if (
        existing &&
        (existing.status === "gerado" || existing.status === "confirmado") &&
        !opts.regenerate
      ) {
        return toBusinessProfileDTO(existing, entradas);
      }

      if (!legacy && !payload) {
        throw new BusinessProfileServiceError(NO_DIAGNOSTIC_MESSAGE, 404);
      }

      const begun = await profileRepo.beginGeneration(leadId);
      if (!begun) {
        throw new BusinessProfileServiceError("Perfil já está sendo gerado", 409);
      }

      const startedAt = nowMs();
      const elapsed = () => Math.max(0, nowMs() - startedAt);

      if (legacy) {
        await profileRepo.saveGenerated(leadId, {
          origem: "legado",
          fontes: EMPTY_SOURCES,
          perfilGerado: null,
          identidade: LEGACY_IDENTITY,
          modelo: null,
        });
        await logSafe(leadId, "perfil", logMessage(LEGACY_IDENTITY, EMPTY_SOURCES), elapsed());
        return dtoFromRow(
          existing,
          leadId,
          {
            status: "gerado",
            origem: "legado",
            fontes: EMPTY_SOURCES,
            perfil_gerado: null,
            identidade: LEGACY_IDENTITY,
            perfil_editado: null,
            editado_por: null,
            editado_por_email: null,
            editado_em: null,
            modelo: null,
            erro: null,
            gerado_em: nowIso(),
            updated_at: nowIso(),
          },
          entradas,
        );
      }

      const payloadData = payload as AgentPayload;
      const controller = new AbortController();
      let budgetTimer: ReturnType<typeof setTimeout> | undefined;
      let fontes: ProfileSources | null = null;

      const budgetExceeded = new Promise<never>((_, reject) => {
        budgetTimer = setTimeout(() => {
          controller.abort();
          reject(new Error("Tempo limite da geração do perfil excedido"));
        }, PROFILE_BUDGET_MS);
      });

      const runGeneration = async () => {
        const cnpjLookup = isBrazil(lead.pais) && Boolean(entradas.cnpj);
        const cnpjPromise = cnpjLookup
          ? fetchCnpj(entradas.cnpj as string, controller.signal)
          : Promise.resolve(null);
        const sitePromise = entradas.site
          ? fetchSite(entradas.site, controller.signal)
          : Promise.resolve(null);
        const webInput: CompanyWebSearchInput = {
          nome: firstFilled(payloadData.empresa.nome, lead.company),
          site: entradas.site,
          cidade: firstFilled(payloadData.empresa.cidade, lead.city),
          estado:
            firstFilled(payloadData.empresa.estado, lead.state) ??
            firstFilled(payloadData.empresa.estado_nome, lead.state_name),
          pais: firstFilled(payloadData.empresa.pais, lead.pais) ?? "BR",
        };
        const callWeb = (): Promise<CompanyWebSearch> =>
          fetchWeb(webInput, controller.signal).catch(() => ({
            status: "indisponivel",
            resultados: 0,
            texto: "",
            caracteres: 0,
          }));
        const webPromise: Promise<CompanyWebSearch | null> = cnpjLookup
          ? cnpjPromise.then((cnpjResult) =>
              cnpjResult?.status === "ok" ? Promise.resolve(null) : callWeb(),
            )
          : callWeb();

        const [cnpj, site, web] = await Promise.all([cnpjPromise, sitePromise, webPromise]);
        const collected = buildSources({
          leadBr: isBrazil(lead.pais),
          entradas,
          cnpj,
          site,
          web,
        });
        const result = await agent.run({
          payload: payloadData,
          cnpj,
          site,
          web,
          fontes: collected,
          signal: controller.signal,
        });
        return { ...result, fontes: collected };
      };

      try {
        const result = await Promise.race([runGeneration(), budgetExceeded]);
        fontes = result.fontes;
        await profileRepo.saveGenerated(leadId, {
          origem: "llm",
          fontes: result.fontes,
          perfilGerado: result.perfil,
          identidade: result.identidade,
          modelo: modelId,
        });
        await logSafe(
          leadId,
          "perfil",
          logMessage(result.identidade, result.fontes),
          elapsed(),
        );
        return dtoFromRow(
          existing,
          leadId,
          {
            status: "gerado",
            origem: "llm",
            fontes: result.fontes,
            perfil_gerado: result.perfil,
            identidade: result.identidade,
            perfil_editado: null,
            editado_por: null,
            editado_por_email: null,
            editado_em: null,
            modelo: modelId,
            erro: null,
            gerado_em: nowIso(),
            updated_at: nowIso(),
          },
          entradas,
        );
      } catch (error) {
        controller.abort();
        console.error(
          `[business-profile] geração falhou para ${leadId}:`,
          error,
        );
        await markFailedBestEffort(leadId, {
          erro: FAILURE_MESSAGE,
          fontes,
          modelo: modelId,
        });
        // analysis_job_logs guarda só a mensagem fixa: o erro bruto do provedor
        // pode carregar trechos de prompt e dados da empresa.
        await logSafe(leadId, "perfil_falha", FAILURE_MESSAGE, elapsed());
        return dtoFromRow(
          existing,
          leadId,
          {
            status: "falha",
            origem: "llm",
            fontes,
            perfil_gerado: null,
            identidade: null,
            perfil_editado: null,
            modelo: modelId,
            erro: FAILURE_MESSAGE,
            updated_at: nowIso(),
          },
          entradas,
        );
      } finally {
        if (budgetTimer !== undefined) clearTimeout(budgetTimer);
      }
    },

    async get(leadId: string): Promise<BusinessProfileDTO | null> {
      const { lead, payload } = await loadLead(leadId);
      const row = await profileRepo.findByLeadId(leadId);
      if (!row) return null;
      return toBusinessProfileDTO(row, resolveEntradas(lead, payload));
    },

    async saveEdits(
      leadId: string,
      perfil: BusinessProfile,
      manager: Manager,
    ): Promise<BusinessProfileDTO> {
      const { lead, payload } = await loadLead(leadId);
      const entradas = resolveEntradas(lead, payload);
      const row = await profileRepo.findByLeadId(leadId);
      if (!row) {
        throw new BusinessProfileServiceError("Perfil não encontrado", 404);
      }
      if (row.status === "gerando") {
        throw new BusinessProfileServiceError(GENERATING_MESSAGE, 409);
      }

      await profileRepo.saveEdited(leadId, {
        perfil,
        managerId: manager.id,
        managerEmail: manager.email ?? null,
      });

      const timestamp = nowIso();
      return dtoFromRow(
        row,
        leadId,
        {
          status: "gerado",
          perfil_editado: perfil,
          editado_por: manager.id,
          editado_por_email: manager.email ?? null,
          editado_em: timestamp,
          updated_at: timestamp,
        },
        entradas,
      );
    },

    async confirm(
      leadId: string,
      input: { perfil?: BusinessProfile; semPerfil?: true },
      manager: Manager,
      options: { enqueue?: () => Promise<void> } = {},
    ): Promise<void> {
      const { lead } = await loadLead(leadId);
      const row = await profileRepo.findByLeadId(leadId);
      if (!row) {
        throw new BusinessProfileServiceError("Perfil não encontrado", 404);
      }
      if (row.status === "gerando") {
        throw new BusinessProfileServiceError(GENERATING_MESSAGE, 409);
      }

      const semPerfil = input.semPerfil === true;
      let perfilConfirmado: BusinessProfile | null = null;

      if (!semPerfil) {
        if (input.perfil) {
          perfilConfirmado = input.perfil;
          const gerado = businessProfileSchema.safeParse(row.perfil_gerado);
          if (!(gerado.success && sameProfile(gerado.data, input.perfil))) {
            await profileRepo.saveEdited(leadId, {
              perfil: input.perfil,
              managerId: manager.id,
              managerEmail: manager.email ?? null,
            });
          }
        } else {
          const gerado = businessProfileSchema.safeParse(row.perfil_gerado);
          const editado = businessProfileSchema.safeParse(row.perfil_editado);
          perfilConfirmado = editado.success
            ? editado.data
            : gerado.success
              ? gerado.data
              : null;
          if (!perfilConfirmado) {
            throw new BusinessProfileServiceError(
              "Preencha o perfil ou gere sem perfil",
              400,
            );
          }
        }
      }

      await profileRepo.confirm(leadId, {
        perfilConfirmado: semPerfil ? null : perfilConfirmado,
        semPerfil,
        managerId: manager.id,
        managerEmail: manager.email ?? null,
        modeloNegocio: semPerfil ? null : (perfilConfirmado?.modelo_negocio ?? null),
        pais: lead.pais ?? "BR",
        uf: lead.state ?? null,
        municipio: lead.city ?? null,
      });

      // Confirmação e enfileiramento são uma operação só: se o relatório não
      // entrou na fila, a linha volta ao estado anterior e o erro do job sobe.
      if (options.enqueue) {
        try {
          await options.enqueue();
        } catch (error) {
          try {
            await profileRepo.restore(leadId, row);
          } catch (restoreError) {
            console.error(
              `[business-profile] falha ao reverter confirmação do perfil ${leadId}:`,
              restoreError,
            );
          }
          throw error;
        }
      }

      await logSafe(leadId, "perfil_confirmado", undefined, undefined);
    },

    async updateInputs(
      leadId: string,
      input: { companySite: string; cnpj?: string | null },
      manager: Manager,
    ): Promise<BusinessProfileDTO> {
      const { lead, payload } = await loadLead(leadId);
      const row = await profileRepo.findByLeadId(leadId);
      if (!row) {
        throw new BusinessProfileServiceError("Perfil não encontrado", 404);
      }
      if (row.status === "gerando") {
        throw new BusinessProfileServiceError(GENERATING_MESSAGE, 409);
      }

      const leadBr = isBrazil(lead.pais);
      const cnpjRaw = input.cnpj?.trim() ? input.cnpj.trim() : null;
      if (!leadBr && cnpjRaw) {
        throw new BusinessProfileServiceError(
          "CNPJ só se aplica a empresas no Brasil",
          400,
        );
      }

      const site = normalizeCompanySite(input.companySite);
      if (!site.ok) {
        throw new BusinessProfileServiceError(
          "Informe um site válido (ex.: www.suaempresa.com.br)",
          400,
        );
      }

      const cnpj = leadBr && cnpjRaw ? normalizeCnpj(cnpjRaw) : null;
      const timestamp = nowIso();

      await leadRepo.updateCompanyIdentifiers(lead.id, {
        companySite: site.url,
        cnpj,
      });
      await profileRepo.markInputsEdited(leadId, {
        managerId: manager.id,
        managerEmail: manager.email ?? null,
      });

      const entradas: Entradas = {
        descricao: resolveEntradas(lead, payload).descricao,
        site: site.url,
        cnpj,
      };

      return dtoFromRow(
        row,
        leadId,
        {
          entradas_editadas_por: manager.id,
          entradas_editadas_por_email: manager.email ?? null,
          entradas_editadas_em: timestamp,
          updated_at: timestamp,
        },
        entradas,
      );
    },
  };
}

export type BusinessProfileService = ReturnType<typeof createBusinessProfileService>;
