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
import type {
  CompanyWebSearch,
  CompanyWebSearchInput,
} from "@/lib/integrations/company-web-search";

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
    restore: vi.fn().mockResolvedValue(undefined),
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
  const fetchWeb = vi
    .fn<
      (input: CompanyWebSearchInput, signal: AbortSignal) => Promise<CompanyWebSearch>
    >()
    .mockResolvedValue({
      status: "ok",
      resultados: 2,
      texto: "Título: Acme\nURL: https://acme.com.br\nTexto: Fabricante de embalagens",
      caracteres: 70,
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
    fetchWeb,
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
    fetchWeb,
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
    expect(deps.fetchWeb).not.toHaveBeenCalled();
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
    expect(deps.fetchWeb).toHaveBeenCalledTimes(1);
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        fontes: expect.objectContaining({
          cnpj: { status: "nao_aplicavel" },
          web: { status: "ok", resultados: 2, caracteres: 70 },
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
    expect(deps.fetchWeb).not.toHaveBeenCalled();
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        fontes: expect.objectContaining({
          web: { status: "nao_aplicavel", resultados: 0, caracteres: 0 },
        }),
      }),
    );
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil",
      "identidade confirmada (0.9); cnpj ok; site ok; web nao_aplicavel",
      expect.any(Number),
    );
  });

  it("marca falha e devolve DTO quando o agente rejeita (PERF-18)", async () => {
    const deps = makeDeps();
    deps.agent.run.mockRejectedValue(new Error("segredo-do-provedor: prompt com dados"));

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
      "Não foi possível gerar o perfil",
      expect.any(Number),
    );
    const loggedMessage = deps.logEvent.mock.calls.find((call) => call[1] === "perfil_falha")?.[2];
    expect(loggedMessage).not.toContain("segredo-do-provedor");
  });

  it("não deixa a geração virar 500 quando o markFailed falha (PERF-18)", async () => {
    const deps = makeDeps();
    deps.agent.run.mockRejectedValue(new Error("llm down"));
    deps.profileRepo.markFailed.mockRejectedValue(new Error("db down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("falha");
    expect(deps.profileRepo.markFailed).toHaveBeenCalledTimes(2);
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil_falha",
      "Não foi possível gerar o perfil",
      expect.any(Number),
    );
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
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
    expect(deps.fetchWeb).not.toHaveBeenCalled();
  });

  it("lead BR sem CNPJ: chama busca web uma vez e persiste fonte ok (CNPJ-09, CNPJ-11)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(leadRow({ cnpj: null }));
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(payload({ empresa: { cnpj: null } })),
    );

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(deps.fetchCnpj).not.toHaveBeenCalled();
    expect(deps.fetchWeb).toHaveBeenCalledTimes(1);
    expect(deps.fetchWeb).toHaveBeenCalledWith(
      {
        nome: "Acme",
        site: "https://acme.com.br",
        cidade: "Votorantim",
        estado: "SP",
        pais: "BR",
      },
      expect.any(AbortSignal),
    );
    const agentInput = deps.agent.run.mock.calls[0][0] as {
      web: { texto: string } | null;
    };
    expect(agentInput.web?.texto).toContain("Fabricante de embalagens");
    expect(deps.agent.run).toHaveBeenCalledWith(
      expect.objectContaining({
        web: {
          status: "ok",
          resultados: 2,
          texto: "Título: Acme\nURL: https://acme.com.br\nTexto: Fabricante de embalagens",
          caracteres: 70,
        },
        fontes: expect.objectContaining({
          cnpj: { status: "ausente" },
          web: { status: "ok", resultados: 2, caracteres: 70 },
        }),
      }),
    );
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        fontes: expect.objectContaining({
          web: { status: "ok", resultados: 2, caracteres: 70 },
        }),
      }),
    );
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil",
      "identidade confirmada (0.9); cnpj ausente; site ok; web ok",
      expect.any(Number),
    );
  });

  it("prefere a UF (estado) ao nome do estado na busca web (CNPJ-09)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(
      leadRow({ cnpj: null, city: "Votorantim", state: "SP", state_name: "São Paulo" }),
    );
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(
        payload({
          empresa: { cnpj: null, estado: "SP", estado_nome: "São Paulo" },
        }),
      ),
    );

    await deps.service.generate(LEAD_ID);

    expect(deps.fetchWeb).toHaveBeenCalledWith(
      expect.objectContaining({ cidade: "Votorantim", estado: "SP", pais: "BR" }),
      expect.any(AbortSignal),
    );
  });

  it("payload legado sem localização usa colunas do lead na busca web (CNPJ-09)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(
      leadRow({ cnpj: null, city: "Votorantim", state: "SP", state_name: "São Paulo", pais: "BR" }),
    );
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(
        payload({
          empresa: {
            nome: null,
            cidade: null,
            estado: null,
            estado_nome: null,
            pais: null,
            cnpj: null,
          },
        }),
      ),
    );

    await deps.service.generate(LEAD_ID);

    expect(deps.fetchWeb).toHaveBeenCalledWith(
      {
        nome: "Acme",
        site: "https://acme.com.br",
        cidade: "Votorantim",
        estado: "SP",
        pais: "BR",
      },
      expect.any(AbortSignal),
    );
  });

  it("fetchWeb rejeita: gera perfil com site e frase e persiste indisponivel (CNPJ-12)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(leadRow({ cnpj: null }));
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(payload({ empresa: { cnpj: null } })),
    );
    deps.fetchWeb.mockRejectedValue(new Error("falha ao iniciar Exa"));

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        origem: "llm",
        fontes: expect.objectContaining({
          web: { status: "indisponivel", resultados: 0, caracteres: 0 },
        }),
      }),
    );
  });

  it("CNPJ fornecido mas BrasilAPI indisponível: roda busca web como fallback (CNPJ-09)", async () => {
    const deps = makeDeps();
    deps.fetchCnpj.mockResolvedValue({ status: "indisponivel" });

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(deps.fetchCnpj).toHaveBeenCalledTimes(1);
    expect(deps.fetchWeb).toHaveBeenCalledTimes(1);
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        fontes: expect.objectContaining({
          cnpj: { status: "indisponivel" },
          web: { status: "ok", resultados: 2, caracteres: 70 },
        }),
      }),
    );
  });

  it("busca web indisponível: gera perfil com site e frase e persiste indisponivel (CNPJ-12)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(leadRow({ cnpj: null }));
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(payload({ empresa: { cnpj: null } })),
    );
    deps.fetchWeb.mockResolvedValue({
      status: "indisponivel",
      resultados: 0,
      texto: "",
      caracteres: 0,
    });

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        origem: "llm",
        fontes: expect.objectContaining({
          web: { status: "indisponivel", resultados: 0, caracteres: 0 },
        }),
      }),
    );
    expect(deps.agent.run).toHaveBeenCalledWith(
      expect.objectContaining({
        web: { status: "indisponivel", resultados: 0, texto: "", caracteres: 0 },
      }),
    );
  });

  it("busca web vazia: gera perfil e persiste vazio (CNPJ-13)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(leadRow({ cnpj: null }));
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(payload({ empresa: { cnpj: null } })),
    );
    deps.fetchWeb.mockResolvedValue({
      status: "vazio",
      resultados: 0,
      texto: "",
      caracteres: 0,
    });

    const dto = await deps.service.generate(LEAD_ID);

    expect(dto.status).toBe("gerado");
    expect(deps.profileRepo.saveGenerated).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        fontes: expect.objectContaining({
          web: { status: "vazio", resultados: 0, caracteres: 0 },
        }),
      }),
    );
  });
});

const MANAGER = { id: "manager-1", email: "gerente@rhema.com" };

describe("BusinessProfileService.get", () => {
  it("devolve null quando não existe perfil para o lead (REV-12)", async () => {
    const deps = makeDeps();

    await expect(deps.service.get(LEAD_ID)).resolves.toBeNull();
  });

  it("devolve o DTO com as entradas do lead quando existe perfil (REV-12)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());

    const dto = await deps.service.get(LEAD_ID);

    expect(dto?.status).toBe("gerado");
    expect(dto?.entradas).toEqual({
      descricao: "Fabricamos embalagens plásticas para alimentos e bebidas.",
      site: "https://acme.com.br",
      cnpj: "11222333000181",
    });
  });

  it("lança 404 quando o lead não tem diagnóstico (REV-12)", async () => {
    const deps = makeDeps();
    deps.assessmentRepo.findByLeadId.mockResolvedValue(null);

    await expect(deps.service.get(LEAD_ID)).rejects.toMatchObject({
      status: 404,
      message: "Lead sem diagnóstico",
    });
  });
});

describe("BusinessProfileService.saveEdits", () => {
  it("grava a autoria da sessão e devolve o DTO editado (REV-12)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());
    const edited = validProfile({ descricao_curta: "Descrição corrigida pelo gerente." });

    const dto = await deps.service.saveEdits(LEAD_ID, edited, MANAGER);

    expect(deps.profileRepo.saveEdited).toHaveBeenCalledWith(LEAD_ID, {
      perfil: edited,
      managerId: MANAGER.id,
      managerEmail: MANAGER.email,
    });
    expect(dto.perfil).toEqual(edited);
    expect(dto.editado).toBe(true);
    expect(dto.editadoPorEmail).toBe(MANAGER.email);
  });

  it("lança 409 quando o perfil está em geração (REV-13)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow({ status: "gerando" }));

    await expect(
      deps.service.saveEdits(LEAD_ID, validProfile(), MANAGER),
    ).rejects.toMatchObject({ status: 409, message: "Perfil em geração; aguarde" });
    expect(deps.profileRepo.saveEdited).not.toHaveBeenCalled();
  });

  it("lança 404 quando não existe perfil para o lead (REV-14)", async () => {
    const deps = makeDeps();

    await expect(
      deps.service.saveEdits(LEAD_ID, validProfile(), MANAGER),
    ).rejects.toMatchObject({ status: 404, message: "Perfil não encontrado" });
  });

  it("aceita o primeiro perfil completo de um lead legado (REV-15)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ origem: "legado", perfil_gerado: null }),
    );
    const first = validProfile();

    const dto = await deps.service.saveEdits(LEAD_ID, first, MANAGER);

    expect(deps.profileRepo.saveEdited).toHaveBeenCalled();
    expect(dto.perfil).toEqual(first);
  });

  it("editar um perfil confirmado volta o status para gerado (REV-15)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ status: "confirmado", perfil_confirmado: validProfile() }),
    );
    const edited = validProfile({ descricao_curta: "Perfil confirmado e depois corrigido." });

    const dto = await deps.service.saveEdits(LEAD_ID, edited, MANAGER);

    expect(deps.profileRepo.saveEdited).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({ perfil: edited }),
    );
    expect(dto.status).toBe("gerado");
    expect(dto.perfil).toEqual(edited);
  });
});

describe("BusinessProfileService.confirm", () => {
  it("não regrava a edição quando o perfil é igual ao gerado (REV-17)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());

    await deps.service.confirm(LEAD_ID, { perfil: validProfile() }, MANAGER);

    expect(deps.profileRepo.saveEdited).not.toHaveBeenCalled();
    expect(deps.profileRepo.confirm).toHaveBeenCalled();
  });

  it("grava a edição antes de confirmar quando o perfil difere do gerado (REV-17)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());
    const edited = validProfile({ descricao_curta: "Outra descrição do negócio." });

    await deps.service.confirm(LEAD_ID, { perfil: edited }, MANAGER);

    expect(deps.profileRepo.saveEdited).toHaveBeenCalledWith(LEAD_ID, {
      perfil: edited,
      managerId: MANAGER.id,
      managerEmail: MANAGER.email,
    });
    const saveOrder = deps.profileRepo.saveEdited.mock.invocationCallOrder[0];
    const confirmOrder = deps.profileRepo.confirm.mock.invocationCallOrder[0];
    expect(saveOrder).toBeLessThan(confirmOrder);
  });

  it("grava região do lead, modelo do perfil e loga perfil_confirmado (REV-17)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());

    await deps.service.confirm(LEAD_ID, { perfil: validProfile() }, MANAGER);

    expect(deps.profileRepo.confirm).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        perfilConfirmado: validProfile(),
        semPerfil: false,
        managerId: MANAGER.id,
        managerEmail: MANAGER.email,
        modeloNegocio: "distribuicao_atacado",
        pais: "BR",
        uf: "SP",
        municipio: "Votorantim",
      }),
    );
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil_confirmado",
      undefined,
      undefined,
    );
  });

  it("confirma sem perfil explicitamente (REV-18)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());

    await deps.service.confirm(LEAD_ID, { semPerfil: true }, MANAGER);

    expect(deps.profileRepo.confirm).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({
        perfilConfirmado: null,
        semPerfil: true,
        modeloNegocio: null,
      }),
    );
    expect(deps.profileRepo.saveEdited).not.toHaveBeenCalled();
  });

  it("confirma o perfil editado quando nenhum perfil vem no corpo (REV-17)", async () => {
    const deps = makeDeps();
    const edited = validProfile({ descricao_curta: "Perfil editado pelo gerente." });
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ perfil_editado: edited }),
    );

    await deps.service.confirm(LEAD_ID, {}, MANAGER);

    expect(deps.profileRepo.confirm).toHaveBeenCalledWith(
      LEAD_ID,
      expect.objectContaining({ perfilConfirmado: edited }),
    );
  });

  it("lança 400 quando não há perfil gerado nem editado (REV-19)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ origem: "legado", perfil_gerado: null, perfil_editado: null }),
    );

    await expect(deps.service.confirm(LEAD_ID, {}, MANAGER)).rejects.toMatchObject({
      status: 400,
      message: "Preencha o perfil ou gere sem perfil",
    });
    expect(deps.profileRepo.confirm).not.toHaveBeenCalled();
  });

  it("lança 409 quando o perfil está em geração (REV-19)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow({ status: "gerando" }));

    await expect(
      deps.service.confirm(LEAD_ID, { perfil: validProfile() }, MANAGER),
    ).rejects.toMatchObject({ status: 409, message: "Perfil em geração; aguarde" });
  });

  it("loga perfil_confirmado só depois do enfileiramento (REV-20)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());
    const enqueue = vi.fn().mockResolvedValue(undefined);

    await deps.service.confirm(LEAD_ID, { perfil: validProfile() }, MANAGER, { enqueue });

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(deps.profileRepo.restore).not.toHaveBeenCalled();
    expect(deps.logEvent).toHaveBeenCalledWith(
      LEAD_ID,
      "perfil_confirmado",
      undefined,
      undefined,
    );
  });

  it("reverte a confirmação quando o enfileiramento falha (REV-20)", async () => {
    const deps = makeDeps();
    const previous = profileRow({ status: "gerado" });
    deps.profileRepo.findByLeadId.mockResolvedValue(previous);
    const enqueueError = new Error("queue down");
    const enqueue = vi.fn().mockRejectedValue(enqueueError);

    await expect(
      deps.service.confirm(LEAD_ID, { semPerfil: true }, MANAGER, { enqueue }),
    ).rejects.toBe(enqueueError);

    expect(deps.profileRepo.confirm).toHaveBeenCalled();
    expect(deps.profileRepo.restore).toHaveBeenCalledWith(LEAD_ID, previous);
    expect(deps.logEvent).not.toHaveBeenCalledWith(
      LEAD_ID,
      "perfil_confirmado",
      expect.anything(),
      expect.anything(),
    );
  });

  it("mantém o erro do enfileiramento mesmo se a reversão falhar (REV-20)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());
    deps.profileRepo.restore.mockRejectedValue(new Error("db down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const enqueueError = new Error("enqueue failed");

    await expect(
      deps.service.confirm(
        LEAD_ID,
        { semPerfil: true },
        MANAGER,
        { enqueue: vi.fn().mockRejectedValue(enqueueError) },
      ),
    ).rejects.toBe(enqueueError);

    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe("BusinessProfileService.updateInputs", () => {
  it("normaliza site e CNPJ e grava a autoria da correção (REV-30)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());

    const dto = await deps.service.updateInputs(
      LEAD_ID,
      { companySite: "empresa.com.br", cnpj: "12.ABC.345/01DE-35" },
      MANAGER,
    );

    expect(deps.leadRepo.updateCompanyIdentifiers).toHaveBeenCalledWith(LEAD_ID, {
      companySite: "https://empresa.com.br",
      cnpj: "12ABC34501DE35",
    });
    expect(deps.profileRepo.markInputsEdited).toHaveBeenCalledWith(LEAD_ID, {
      managerId: MANAGER.id,
      managerEmail: MANAGER.email,
    });
    expect(dto.entradas.site).toBe("https://empresa.com.br");
    expect(dto.entradas.cnpj).toBe("12ABC34501DE35");
    expect(dto.entradasEditadasPorEmail).toBe(MANAGER.email);
  });

  it("recusa CNPJ para lead fora do Brasil (REV-31)", async () => {
    const deps = makeDeps();
    deps.leadRepo.findById.mockResolvedValue(leadRow({ pais: "AR", cnpj: null }));
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow());

    await expect(
      deps.service.updateInputs(
        LEAD_ID,
        { companySite: "empresa.com", cnpj: "11222333000181" },
        MANAGER,
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: "CNPJ só se aplica a empresas no Brasil",
    });
    expect(deps.leadRepo.updateCompanyIdentifiers).not.toHaveBeenCalled();
  });

  it("lança 409 quando o perfil está em geração (REV-31)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(profileRow({ status: "gerando" }));

    await expect(
      deps.service.updateInputs(LEAD_ID, { companySite: "empresa.com.br" }, MANAGER),
    ).rejects.toMatchObject({ status: 409, message: "Perfil em geração; aguarde" });
    expect(deps.leadRepo.updateCompanyIdentifiers).not.toHaveBeenCalled();
  });

  it("lança 404 quando não existe linha de perfil em vez de UPDATE no-op (REV-30)", async () => {
    const deps = makeDeps();
    deps.profileRepo.findByLeadId.mockResolvedValue(null);

    await expect(
      deps.service.updateInputs(
        LEAD_ID,
        { companySite: "empresa.com.br", cnpj: "11222333000181" },
        MANAGER,
      ),
    ).rejects.toMatchObject({ status: 404, message: "Perfil não encontrado" });
    expect(deps.leadRepo.updateCompanyIdentifiers).not.toHaveBeenCalled();
    expect(deps.profileRepo.markInputsEdited).not.toHaveBeenCalled();
  });

  it("lança 404 quando o lead não tem diagnóstico (REV-31)", async () => {
    const deps = makeDeps();
    deps.assessmentRepo.findByLeadId.mockResolvedValue(null);

    await expect(
      deps.service.updateInputs(LEAD_ID, { companySite: "empresa.com.br" }, MANAGER),
    ).rejects.toMatchObject({ status: 404, message: "Lead sem diagnóstico" });
  });

  it("faz a regeração de um lead legado seguir o caminho normal (REV-33)", async () => {
    const deps = makeDeps();
    let currentLead = leadRow({
      business_description: null,
      company_site: null,
      cnpj: null,
    });
    deps.leadRepo.findById.mockImplementation(() => Promise.resolve(currentLead));
    deps.leadRepo.updateCompanyIdentifiers.mockImplementation(
      (_id: string, info: { companySite: string; cnpj: string | null }) => {
        currentLead = { ...currentLead, company_site: info.companySite, cnpj: info.cnpj };
        return Promise.resolve();
      },
    );
    deps.assessmentRepo.findByLeadId.mockResolvedValue(
      assessmentRow(
        payload({ empresa: { descricao_negocio: null, site: null, cnpj: null } }),
      ),
    );
    deps.profileRepo.findByLeadId.mockResolvedValue(
      profileRow({ origem: "legado", perfil_gerado: null }),
    );

    await deps.service.updateInputs(
      LEAD_ID,
      { companySite: "empresa.com.br", cnpj: "11222333000181" },
      MANAGER,
    );
    await deps.service.generate(LEAD_ID, { regenerate: true });

    expect(deps.fetchCnpj).toHaveBeenCalledWith("11222333000181", expect.any(AbortSignal));
    expect(deps.fetchSite).toHaveBeenCalledWith("https://empresa.com.br", expect.any(AbortSignal));
    expect(deps.agent.run).toHaveBeenCalled();
  });
});
