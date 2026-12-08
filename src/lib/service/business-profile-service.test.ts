import { describe, it, expect, vi, afterEach } from "vitest";
import {
  createBusinessProfileService,
  BusinessProfileServiceError,
  PROFILE_BUDGET_MS,
} from "./business-profile-service";
import type { LeadRow } from "@/lib/repository/lead-repo";
import type { AssessmentResponseRow } from "@/lib/repository/assessment-repo";
import type {
  BusinessProfileRepository,
  BusinessProfileRow,
} from "@/lib/repository/business-profile-repo";
import type { AnalysisJobLogStep } from "@/lib/repository/market-insights-repo";
import type {
  BusinessProfile,
  CnpjDados,
  ProfileIdentity,
  ProfileSources,
} from "@/lib/business-profile/schema";
import type { CnpjLookup } from "@/lib/integrations/brasilapi";
import type { SiteContent } from "@/lib/integrations/site-content";

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";
const NOW_MS = Date.parse("2026-12-08T12:00:00.000Z");
const MODEL_ID = "model-profile";

function validProfile(overrides: Partial<BusinessProfile> = {}): BusinessProfile {
  return {
    descricao_curta: "Distribuidora de alimentos para o varejo do interior paulista.",
    modelo_negocio: "distribuicao_atacado",
    modelo_negocio_detalhe: "Distribuição atacadista de alimentos",
    o_que_vende: ["Alimentos secos", "Bebidas"],
    publico: "B2B",
    clientes_alvo: "Supermercados do interior de São Paulo",
    canais: ["Venda direta com representantes"],
    palavras_chave_mercado: ["distribuição de alimentos"],
    tipos_concorrente: ["Distribuidoras regionais de alimentos"],
    ...overrides,
  };
}

function validIdentity(overrides: Partial<ProfileIdentity> = {}): ProfileIdentity {
  return {
    status: "confirmada",
    confianca: 0.9,
    justificativa: "Site e CNPJ descrevem a mesma empresa.",
    fontes_coerentes: ["site", "cnpj"],
    alertas: [],
    ...overrides,
  };
}

const CNPJ_DADOS: CnpjDados = {
  razao_social: "ACME INDUSTRIA LTDA",
  nome_fantasia: "Acme",
  cnae_principal: { codigo: "2599301", descricao: "Fabricação de embalagens" },
  cnaes_secundarios: [],
  municipio: "Votorantim",
  uf: "SP",
  situacao_cadastral: "ATIVA",
  porte: "DEMAIS",
  data_inicio_atividade: "2010-01-01",
};

const FONTES: ProfileSources = {
  cnpj: { status: "ok", dados: CNPJ_DADOS },
  site: { status: "ok", url: "https://acme.com.br", titulo: "Acme", caracteres: 5 },
  frase: { status: "ok" },
};

function leadRow(overrides: Partial<LeadRow> = {}): LeadRow {
  return {
    id: LEAD_ID,
    name: "Ana",
    company: "Acme",
    email: "ana@acme.com.br",
    phone: "11999999999",
    role: "CEO",
    status: "concluido",
    created_at: new Date(NOW_MS).toISOString(),
    city: "Votorantim",
    state: "SP",
    pais: "BR",
    business_description: "Fabricamos embalagens plásticas para alimentos e bebidas.",
    company_site: "https://acme.com.br",
    cnpj: "11222333000181",
    ...overrides,
  };
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    versao: "1.0",
    solicitante: { nome: "Ana", cargo: "CEO" },
    empresa: {
      nome: "Acme",
      porte: "Média",
      segmento: "Indústria",
      funcionarios: "100",
      faturamento: "10M",
      cidade: "Votorantim",
      estado: "SP",
      pais: "BR",
      descricao_negocio: "Fabricamos embalagens plásticas para alimentos e bebidas.",
      site: "https://acme.com.br",
      cnpj: "11222333000181",
      ...(overrides.empresa as Record<string, unknown> | undefined),
    },
    contexto: {},
    perfil_empresa: {},
    respostas: [
      {
        dimensao_id: "d1",
        dimensao: "Governança",
        pergunta: "?",
        nivel: 2,
        peso: 10,
        resposta: "r",
      },
    ],
    resposta_comercial: { pergunta: "p", resposta: "r" },
    score: { valor: 2.5, faixa: "Estruturado", descricao: "d" },
    risco: { dimensao_id: "d1", nivel: 1 },
    desequilibrio: false,
    consentimento: { aceito: true, texto: "t", aceito_em: new Date(NOW_MS).toISOString() },
  };
}

function assessmentRow(agentPayload: unknown = payload()): AssessmentResponseRow {
  return {
    id: "a1",
    lead_id: LEAD_ID,
    context: {},
    answers: [],
    commercial_answer: null,
    consent: null,
    agent_payload: agentPayload,
    created_at: new Date(NOW_MS).toISOString(),
  };
}

function profileRow(overrides: Partial<BusinessProfileRow> = {}): BusinessProfileRow {
  return {
    lead_id: LEAD_ID,
    status: "gerado",
    origem: "llm",
    fontes: FONTES,
    perfil_gerado: validProfile(),
    identidade: validIdentity(),
    perfil_editado: null,
    editado_por: null,
    editado_por_email: null,
    editado_em: null,
    perfil_confirmado: null,
    sem_perfil: false,
    confirmado_por: null,
    confirmado_por_email: null,
    confirmado_em: null,
    modelo: MODEL_ID,
    erro: null,
    entradas_editadas_por: null,
    entradas_editadas_por_email: null,
    entradas_editadas_em: null,
    geracao_iniciada_em: null,
    gerado_em: new Date(NOW_MS).toISOString(),
    modelo_negocio: null,
    pais: null,
    uf: null,
    municipio: null,
    created_at: new Date(NOW_MS).toISOString(),
    updated_at: new Date(NOW_MS).toISOString(),
    ...overrides,
  };
}

function makeDeps() {
  const leadRepo = {
    findById: vi.fn().mockResolvedValue(leadRow()),
    updateCompanyIdentifiers: vi.fn().mockResolvedValue(undefined),
  };
  const assessmentRepo = {
    findByLeadId: vi.fn().mockResolvedValue(assessmentRow()),
  };
  const profileRepo = {
    findByLeadId: vi.fn().mockResolvedValue(null as BusinessProfileRow | null),
    beginGeneration: vi.fn().mockResolvedValue(true),
    saveGenerated: vi.fn().mockResolvedValue(undefined),
    markFailed: vi.fn().mockResolvedValue(undefined),
    saveEdited: vi.fn().mockResolvedValue(undefined),
    markInputsEdited: vi.fn().mockResolvedValue(undefined),
    confirm: vi.fn().mockResolvedValue(undefined),
  };
  const logEvent = vi
    .fn<(leadId: string, step: AnalysisJobLogStep, message?: string, ms?: number) => Promise<void>>()
    .mockResolvedValue(undefined);
  const fetchCnpj = vi
    .fn<(cnpj: string, signal: AbortSignal) => Promise<CnpjLookup>>()
    .mockResolvedValue({ status: "ok", dados: CNPJ_DADOS });
  const fetchSite = vi
    .fn<(url: string, signal: AbortSignal) => Promise<SiteContent>>()
    .mockResolvedValue({
      status: "ok",
      url: "https://acme.com.br",
      titulo: "Acme",
      texto: "conteúdo",
      caracteres: 8,
    });
  const agent = {
    run: vi
      .fn()
      .mockResolvedValue({ perfil: validProfile(), identidade: validIdentity() }),
  };

  const service = createBusinessProfileService({
    leadRepo,
    assessmentRepo,
    profileRepo: profileRepo as unknown as BusinessProfileRepository,
    logEvent,
    fetchCnpj,
    fetchSite,
    agent,
    modelId: MODEL_ID,
    now: () => NOW_MS,
  });

  return {
    service,
    leadRepo,
    assessmentRepo,
    profileRepo,
    logEvent,
    fetchCnpj,
    fetchSite,
    agent,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("BusinessProfileService.generate", () => {
  it("devolve o perfil existente sem regenerar e sem chamar fontes nem agente (PERF-19)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow({ status: "gerado" }));

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(dto.perfil).toEqual(validProfile());
    expect(deps.fetchCnpj).not.toHaveBeenCalled();
    expect(deps.fetchSite).not.toHaveBeenCalled();
    expect(deps.agent.run).not.toHaveBeenCalled();
    expect(deps.profileRepo.beginGeneration).not.toHaveBeenCalled();
  });

  it("devolve o perfil confirmado sem regenerar quando não pede regenerate (PERF-19)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ status: "confirmado", perfil_confirmado: validProfile() }),
    );

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("confirmado");
    expect(deps.profileRepo.beginGeneration).not.toHaveBeenCalled();
  });

  it("lança 409 quando a geração atômica já está em andamento (PERF-20)", async () => {
    const deps = makeDeps();
    deps.profileRepo.beginGeneration.mockResolvedValue(false);

    await expect(deps.service.generate(LEAD_ID)).rejects.toMatchObject({
      name: "BusinessProfileServiceError",
      status: 409,
      message: "Perfil já está sendo gerado",
    });
    expect(deps.fetchCnpj).not.toHaveBeenCalled();
  });

  it("lança 404 quando o lead não existe (PERF-23)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(null);

    await expect(deps.service.generate(LEAD_ID)).rejects.toMatchObject({
      status: 404,
      message: "Lead sem diagnóstico",
    });
  });

  it("lança 404 quando o lead não tem diagnóstico (PERF-23)", async () => {
    const deps = makeDeps();
    deps.assessmentRepo.findByLeadId.mockResolvedValue(null);

    await expect(deps.service.generate(LEAD_ID)).rejects.toBeInstanceOf(
      BusinessProfileServiceError,
    );
    expect(deps.profileRepo.beginGeneration).not.toHaveBeenCalled();
  });

  it("grava rascunho legado quando não há frase, site nem CNPJ (PERF-22)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(
      leadRow({ business_description: null, company_site: null, cnpj: null }),
    );
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(
        payload({ empresa: { descricao_negocio: null, site: null, cnpj: null } }),
      ),
    );

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(dto.origem).toBe("legado");
    expect(dto.perfilGerado).toBeNull();
    expect(dto.identidade?.status).toBe("insuficiente");
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        origem: "legado",
        perfilGerado: null,
        identidade: expect.objectContaining({ status: "insuficiente" }),
      }),
    );
    expect(deps.fetchCnpj).not.toHaveBeenCalled();
    expect(deps.fetchSite).not.toHaveBeenCalled();
    expect(deps.agent.run).not.toHaveBeenCalled();
  });

  it("não consulta CNPJ para lead fora do Brasil (PERF-06)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(
      leadRow({ pais: "AR", cnpj: null, city: "Buenos Aires", state: "C" }),
    );
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(payload({ empresa: { pais: "AR", cnpj: null } })),
    );

    await deps.service.generate(LEAD_ID);

    expect(deps.fetchCnpj).not.toHaveBeenCalled();
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        fontes: expect.objectContaining({
          cnpj: { status: "nao_aplicavel" },
        }),
      }),
    );
  });

  it("grava perfil gerado com modelo e loga o status das fontes (PERF-21)", async () => {
    const deps = makeDeps();

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(dto.perfil).toEqual(validProfile());
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        origem: "llm",
        perfilGerado: validProfile(),
        modelo: MODEL_ID,
        fontes: expect.objectContaining({ frase: { status: "ok" } }),
      }),
    );
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil",
      "identidade confirmada (0.9); cnpj ok; site ok",
      expect.any(Number),
    );
  });

  it("marca falha e devolve DTO quando o agente rejeita (PERF-18)", async () => {
    const deps = makeDeps();
    deps.agent.run.mockRejectedValue(new Error("llm down"));

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("falha");
    expect(dto.erro).toBe("Não foi possível gerar o perfil");
    expect(deps.profileRepo.markFailed).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({ erro: "Não foi possível gerar o perfil", modelo: MODEL_ID }),
    );
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil_falha",
      expect.any(String),
      expect.any(Number),
    );
  });

  it("aborta a geração no orçamento de 60000 ms, não em 59999 (PERF-24)", async () => {
    vi.useFakeTimers();
    const deps = makeDeps();
    deps.agent.run.mockReturnValue(new Promise(() => {}));

    let settled = false;
    const promise = deps.service.generate(LEAD_ID).then((dto) => {
      settled = true;
      return dto;
    });

    await vi.advanceTimersByTimeAsync(PROFILE_BUDGET_MS - 1);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const dto = await promise;

    expect(settled).toBe(true);
    expect(dto.status).toBe("falha");
    expect(deps.profileRepo.markFailed).toHaveBeenCalled();
  });

  it("segue com sucesso quando o log falha (PERF-21)", async () => {
    const deps = makeDeps();
    deps.logEvent.mockRejectedValue(new Error("log down"));

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
  });

  it("regenerate ignora o perfil existente e gera de novo (PERF-19)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ status: "confirmado", perfil_confirmado: validProfile() }),
    );

    await deps.service.generate(LEAD_ID, { regenerate: true });

    expect(deps.profileRepo.beginGeneration).toHaveBeenCalledWith(LEAD_ID);
    expect(deps.agent.run).toHaveBeenCalled();
  });

  it("usa as colunas do lead quando o payload legado não tem as entradas (PERF-30)", async () => {
    const deps = makeDeps();
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(
        payload({
          empresa: { descricao_negocio: null, site: null, cnpj: null, pais: "BR" },
        }),
      ),
    );

    await deps.service.generate(LEAD_ID);

    expect(deps.fetchCnpj).toHaveBeenCalledWith("11222333000181", expect.any(AbortSignal));
    expect(deps.fetchSite).toHaveBeenCalledWith("https://acme.com.br", expect.any(AbortSignal));
    expect(deps.agent.run).toHaveBeenCalled();
  });

  it("usa o payload quando as colunas do lead estão nulas (PERF-30)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(
      leadRow({ business_description: null, company_site: null, cnpj: null }),
    );

    await deps.service.generate(LEAD_ID);

    expect(deps.fetchCnpj).toHaveBeenCalledWith("11222333000181", expect.any(AbortSignal));
    expect(deps.fetchSite).toHaveBeenCalledWith("https://acme.com.br", expect.any(AbortSignal));
  });
});
