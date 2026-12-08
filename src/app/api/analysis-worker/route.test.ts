import { afterEach, describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { BusinessProfileRow } from "@/lib/repository/business-profile-repo";

const mockProcessNext = vi.fn();
const mockFailStale = vi.fn();

const { mockVerifyInternalApiKey, mockGetJudgeSettings, capturedDeps } = vi.hoisted(() => ({
  mockVerifyInternalApiKey: vi.fn(),
  mockGetJudgeSettings: vi.fn(),
  capturedDeps: { value: undefined as unknown },
}));

const repoMocks = vi.hoisted(() => ({
  assessmentFindByLeadId: vi.fn(),
  profileFindByLeadId: vi.fn(),
}));

const agentMocks = vi.hoisted(() => {
  const run = vi.fn().mockResolvedValue({ empresa: {}, sections: [], sources: [] });
  const createResearcherAgent = vi.fn((deps: { llm?: unknown; exa?: unknown }) => ({ run }));
  const analystRun = vi.fn(async (_llm: unknown, _input: unknown) => ({ marcador: "analise" }));
  const createAnalystAgent = vi.fn((deps: { llm?: unknown } = {}) => ({
    run: (input: unknown) => analystRun(deps.llm, input),
  }));
  const writerRun = vi.fn(async (_llm: unknown, _input: unknown) => ({ marcador: "texto" }));
  const createWriterAgent = vi.fn((deps: { llm?: unknown } = {}) => ({
    run: (input: unknown) => writerRun(deps.llm, input),
  }));
  const judgeRun = vi.fn(async (_llm: unknown, _input: unknown) => ({ marcador: "juiz" }));
  const createJudgeAgent = vi.fn((deps: { llm?: unknown } = {}) => ({
    run: (input: unknown) => judgeRun(deps.llm, input),
  }));
  const commercialRun = vi.fn().mockResolvedValue({ marcador: "arsenal" });
  const createCommercialAgent = vi.fn(() => ({ run: commercialRun }));
  const getLlmModel = vi.fn(() => ({ modelId: "mock-llm-model" }));
  const getStageModelId = vi.fn((stage: string) => `mock-${stage}-id`);
  const getStageLlmModel = vi.fn((stage: string) => ({ modelId: `stage-${stage}-model` }));
  const getFallbackModelId = vi.fn(() => "mock-fallback-id");
  const getFallbackLlmModel = vi.fn((_stage?: string) => ({ modelId: "fallback-model" }));
  class Exa {
    constructor(public readonly apiKey: string) {}
    async search() {
      return { results: [] };
    }
    async findSimilar() {
      return { results: [] };
    }
  }
  return {
    run,
    createResearcherAgent,
    analystRun,
    createAnalystAgent,
    writerRun,
    createWriterAgent,
    judgeRun,
    createJudgeAgent,
    commercialRun,
    createCommercialAgent,
    getLlmModel,
    getStageModelId,
    getStageLlmModel,
    getFallbackModelId,
    getFallbackLlmModel,
    Exa,
  };
});

vi.mock("@/lib/agents/researcher", () => ({
  createResearcherAgent: agentMocks.createResearcherAgent,
}));

vi.mock("@/lib/agents/analyst", () => ({
  createAnalystAgent: agentMocks.createAnalystAgent,
}));

vi.mock("@/lib/agents/writer", () => ({
  createWriterAgent: agentMocks.createWriterAgent,
}));

vi.mock("@/lib/agents/judge", () => ({
  createJudgeAgent: agentMocks.createJudgeAgent,
}));

vi.mock("@/lib/agents/commercial", () => ({
  createCommercialAgent: agentMocks.createCommercialAgent,
}));

vi.mock("exa-js", () => ({ Exa: agentMocks.Exa }));

vi.mock("@/lib/env", () => ({
  getEnv: () => ({ EXA_API_KEY: "exa-test-key" }),
}));

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: vi.fn().mockReturnValue({}),
}));

vi.mock("@/lib/auth/internal-key", () => ({
  verifyInternalApiKey: mockVerifyInternalApiKey,
}));

vi.mock("@/lib/repository/assessment-repo", () => ({
  createAssessmentRepository: vi.fn().mockReturnValue({
    findByLeadId: repoMocks.assessmentFindByLeadId,
  }),
}));

vi.mock("@/lib/repository/business-profile-repo", () => ({
  createBusinessProfileRepository: vi.fn().mockReturnValue({
    findByLeadId: repoMocks.profileFindByLeadId,
  }),
}));

vi.mock("@/lib/repository/market-insights-repo", () => ({
  createMarketInsightsRepository: vi.fn().mockReturnValue({
    upsert: vi.fn(),
    findByLeadId: vi.fn(),
    markStatus: vi.fn(),
  }),
}));

vi.mock("@/lib/repository/analysis-queue-repo", () => ({
  createAnalysisQueueRepository: vi.fn().mockReturnValue({
    enqueue: vi.fn(),
    pop: vi.fn(),
  }),
}));

vi.mock("@/lib/service/analysis-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/service/analysis-service")>();
  return {
    ...actual,
    createAnalysisService: (deps: unknown) => {
      capturedDeps.value = deps;
      return {
        enqueue: vi.fn(),
        processNext: mockProcessNext,
        failStale: mockFailStale,
      };
    },
  };
});

vi.mock("@/lib/agents/llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agents/llm")>();
  return {
    ...actual,
    getJudgeSettings: mockGetJudgeSettings,
    getJudgeLlmModel: vi.fn().mockReturnValue({ modelId: "judge-model" }),
    getLlmModel: agentMocks.getLlmModel,
    getStageModelId: agentMocks.getStageModelId,
    getStageLlmModel: agentMocks.getStageLlmModel,
    getFallbackModelId: agentMocks.getFallbackModelId,
    getFallbackLlmModel: agentMocks.getFallbackLlmModel,
    // Chamadas internas do módulo real não passam pelos mocks acima; espelha
    // runStageWithFallback sobre eles para observar os modelos escolhidos.
    runStageWithFallback: async <T,>(
      stage: Parameters<typeof actual.runStageWithFallback>[0],
      run: (llm: never, attempt: { fallback: boolean }) => Promise<T>,
    ): Promise<T> => {
      const primaryId = agentMocks.getStageModelId(stage);
      try {
        return await run(agentMocks.getStageLlmModel(stage) as never, { fallback: false });
      } catch (err) {
        if (!actual.isProviderUnavailableError(err)) throw err;
        const fallbackId = agentMocks.getFallbackModelId();
        if (fallbackId === primaryId) throw err;
        console.info(
          `[analysis-worker] fallback de modelo: ${stage} ${primaryId} -> ${fallbackId}`,
        );
        return run(agentMocks.getFallbackLlmModel(stage) as never, { fallback: true });
      }
    },
  };
});

beforeAll(() => {
  process.env.INTERNAL_API_KEY = "a".repeat(64) + "-test-key-for-worker-route";
  process.env.CRON_SECRET = "cron-secret-real";
});

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset();
  mockProcessNext.mockReset();
  mockFailStale.mockReset();
  repoMocks.assessmentFindByLeadId.mockReset();
  repoMocks.profileFindByLeadId.mockReset();
  agentMocks.getStageModelId.mockClear();
  agentMocks.getStageLlmModel.mockClear();
  agentMocks.getLlmModel.mockClear();
  agentMocks.createResearcherAgent.mockClear();
  agentMocks.createAnalystAgent.mockClear();
  agentMocks.createWriterAgent.mockClear();
  agentMocks.createJudgeAgent.mockClear();
  agentMocks.createCommercialAgent.mockClear();
  agentMocks.analystRun.mockReset();
  agentMocks.analystRun.mockImplementation(async () => ({ marcador: "analise" }));
  agentMocks.writerRun.mockReset();
  agentMocks.writerRun.mockImplementation(async () => ({ marcador: "texto" }));
  agentMocks.judgeRun.mockReset();
  agentMocks.judgeRun.mockImplementation(async () => ({ marcador: "juiz" }));
  agentMocks.getFallbackModelId.mockReset();
  agentMocks.getFallbackModelId.mockReturnValue("mock-fallback-id");
  agentMocks.getFallbackLlmModel.mockReset();
  agentMocks.getFallbackLlmModel.mockReturnValue({ modelId: "fallback-model" });
  repoMocks.assessmentFindByLeadId.mockResolvedValue(null);
  repoMocks.profileFindByLeadId.mockResolvedValue(null);
  mockVerifyInternalApiKey.mockReturnValue(true);
  mockProcessNext.mockResolvedValue({ processed: true });
  mockFailStale.mockResolvedValue(0);
  capturedDeps.value = undefined;
  mockGetJudgeSettings.mockReturnValue({
    enabled: true,
    modelo: "modelo-forte",
    esforco: "high",
    maxRetries: 2,
  });
});

function makeRequest() {
  return new Request("http://localhost/api/analysis-worker", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-api-key": process.env.INTERNAL_API_KEY!,
    },
  });
}

const basePayload = {
  versao: "1",
  solicitante: { nome: "Ana Souza", cargo: "CFO" },
  empresa: {
    nome: "Empresa Exemplo",
    porte: "Médio",
    segmento: "Indústria",
    funcionarios: "200",
    faturamento: "R$ 50M",
  },
  contexto: {},
  perfil_empresa: {},
  respostas: [
    {
      dimensao_id: "governanca",
      dimensao: "Governança",
      pergunta: "Como a empresa governa os dados?",
      nivel: 3,
      peso: 10,
      resposta: "Definido",
    },
  ],
  resposta_comercial: { pergunta: "Quem decide?", resposta: "O CFO" },
  score: { valor: 3, faixa: "Estruturado", descricao: "d" },
  risco: { dimensao_id: "governanca", nivel: 2 },
  desequilibrio: false,
  consentimento: { aceito: true, texto: "aceito", aceito_em: "2026-12-08T10:00:00.000Z" },
};

const perfilConfirmado = {
  descricao_curta: "Distribuidora de alimentos para o varejo do interior",
  modelo_negocio: "distribuicao_atacado" as const,
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B" as const,
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

const fontesPerfil = {
  cnpj: {
    status: "ok" as const,
    dados: {
      razao_social: "Empresa Exemplo Ltda",
      nome_fantasia: "Empresa Exemplo",
      cnae_principal: { codigo: "4632001", descricao: "Comércio atacadista de alimentos" },
      cnaes_secundarios: [],
      municipio: "Sorocaba",
      uf: "SP",
      situacao_cadastral: "ATIVA",
      porte: "DEMAIS",
      data_inicio_atividade: "2010-01-01",
    },
  },
  site: {
    status: "ok" as const,
    url: "https://empresa.com.br",
    titulo: "Empresa",
    caracteres: 120,
  },
  frase: { status: "ok" as const },
};

function makeProfileRow(overrides: Partial<BusinessProfileRow> = {}): BusinessProfileRow {
  return {
    lead_id: "lead-1",
    status: "confirmado",
    origem: "llm",
    fontes: fontesPerfil,
    perfil_gerado: perfilConfirmado,
    identidade: {
      status: "confirmada",
      confianca: 0.9,
      justificativa: "Site e CNPJ coerentes",
      fontes_coerentes: ["site", "cnpj"],
      alertas: [],
    },
    perfil_editado: null,
    editado_por: null,
    editado_por_email: null,
    editado_em: null,
    perfil_confirmado: perfilConfirmado,
    sem_perfil: false,
    confirmado_por: "manager-1",
    confirmado_por_email: "gerente@rhema.com",
    confirmado_em: "2026-12-08T12:00:00.000Z",
    modelo: "deepseek/deepseek-v4.1-flash",
    erro: null,
    entradas_editadas_por: null,
    entradas_editadas_por_email: null,
    entradas_editadas_em: null,
    geracao_iniciada_em: null,
    gerado_em: "2026-12-08T11:00:00.000Z",
    modelo_negocio: "distribuicao_atacado",
    pais: "BR",
    uf: "SP",
    municipio: "Sorocaba",
    created_at: "2026-12-08T10:00:00.000Z",
    updated_at: "2026-12-08T12:00:00.000Z",
    ...overrides,
  };
}

describe("POST /api/analysis-worker", () => {
  it("retorna 401 sem internal key", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { POST } = await import("./route");
    const req = new Request("http://localhost/api/analysis-worker", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("retorna 401 genérico quando CRON_SECRET não está configurado (sem revelar config)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const original = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    const { POST } = await import("./route");
    const req = new Request("http://localhost/api/analysis-worker", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toMatchObject({ error: "Não autorizado" });
    process.env.CRON_SECRET = original;
  });

  it("retorna 401 sem internal key e com cron secret errado", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { POST } = await import("./route");
    const req = new Request("http://localhost/api/analysis-worker", {
      method: "POST",
      headers: { authorization: "Bearer cron-secret-errado" },
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("retorna 200 com cron secret válido via Authorization", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { POST } = await import("./route");
    const req = new Request("http://localhost/api/analysis-worker", {
      method: "POST",
      headers: { authorization: "Bearer cron-secret-real" },
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true });
  });

  it("retorna 200 com internal key válida", async () => {
    const { POST } = await import("./route");
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true });
  });

  it("chama failStale com 30 minutos no início do drain", async () => {
    const { POST } = await import("./route");
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(mockFailStale).toHaveBeenCalledWith(30);
  });

  describe("agente juiz", () => {
    type Deps = {
      orchestrator: { judge?: (...args: unknown[]) => unknown };
      judgeMaxRetries?: number;
      judgeInfo?: { modelo: string; esforco: string };
    };

    it("injeta o juiz e as configurações quando LLM_JUDGE_ENABLED=true", async () => {
      mockGetJudgeSettings.mockReturnValue({
        enabled: true,
        modelo: "modelo-forte",
        esforco: "xhigh",
        maxRetries: 3,
      });
      const { POST } = await import("./route");

      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      expect(typeof deps.orchestrator.judge).toBe("function");
      expect(deps.judgeMaxRetries).toBe(3);
      expect(deps.judgeInfo).toEqual({ modelo: "modelo-forte", esforco: "xhigh" });
    });

    it("env do juiz inválida não derruba o worker: 200 e processNext chamado", async () => {
      mockGetJudgeSettings.mockImplementation(() => {
        throw new Error("env inválida");
      });
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const { POST } = await import("./route");

      const res = await POST(makeRequest());

      expect(res.status).toBe(200);
      expect(mockProcessNext).toHaveBeenCalled();
      const deps = capturedDeps.value as Deps;
      expect(deps.orchestrator.judge).toBeUndefined();
      errorSpy.mockRestore();
    });

    it("não injeta o juiz quando LLM_JUDGE_ENABLED=false", async () => {
      mockGetJudgeSettings.mockReturnValue({
        enabled: false,
        modelo: "modelo-forte",
        esforco: "high",
        maxRetries: 2,
      });
      const { POST } = await import("./route");

      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      expect(deps.orchestrator.judge).toBeUndefined();
      expect(deps.judgeInfo).toBeUndefined();
    });
  });

  it("não derruba o worker quando failStale falha (loga e segue)", async () => {
    mockFailStale.mockRejectedValue(new Error("stale rpc down"));
    const { POST } = await import("./route");
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(mockProcessNext).toHaveBeenCalled();
  });

  it("injeta o modelo da etapa de pesquisa no pesquisador do worker", async () => {
    agentMocks.createResearcherAgent.mockClear();
    agentMocks.run.mockClear();

    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: { research: (payload: unknown, options?: unknown) => Promise<unknown> };
    };

    await deps.orchestrator.research({});

    expect(agentMocks.getStageLlmModel).toHaveBeenCalledWith("research");
    expect(agentMocks.createResearcherAgent).toHaveBeenCalledWith(
      expect.objectContaining({ llm: { modelId: "stage-research-model" } }),
    );
    expect(agentMocks.run).toHaveBeenCalledTimes(1);
    expect(agentMocks.run).toHaveBeenLastCalledWith({});
  });

  it("usa o modelo de cada etapa no analista, redator e comercial", async () => {
    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: {
        analyst: (input: unknown) => Promise<unknown>;
        writer: (input: unknown) => Promise<unknown>;
        commercial: (input: unknown) => Promise<unknown>;
      };
    };

    await deps.orchestrator.analyst({});
    await deps.orchestrator.writer({});
    await deps.orchestrator.commercial({});

    expect(agentMocks.getStageLlmModel).toHaveBeenCalledWith("analyst");
    expect(agentMocks.getStageLlmModel).toHaveBeenCalledWith("writer");
    expect(agentMocks.createAnalystAgent).toHaveBeenCalledWith({
      llm: { modelId: "stage-analyst-model" },
    });
    expect(agentMocks.createWriterAgent).toHaveBeenCalledWith({
      llm: { modelId: "stage-writer-model" },
    });
    expect(agentMocks.getLlmModel).toHaveBeenCalled();
    expect(agentMocks.createCommercialAgent).toHaveBeenCalledWith({
      llm: { modelId: "mock-llm-model" },
    });
  });

  describe("fallback de modelo quando o provedor cai (B6)", () => {
    afterEach(() => {
      // Uma falha antes do mockRestore deixaria o console.info mockado para os
      // testes seguintes; garante a restauração mesmo em asserção quebrada.
      const info = console.info as typeof console.info & { mockRestore?: () => void };
      info.mockRestore?.();
    });

    function providerError(): Error {
      return Object.assign(
        new Error("Upstream model provider is temporarily unavailable"),
        { name: "AI_APICallError", statusCode: 503, isRetryable: true },
      );
    }

    type Deps = {
      orchestrator: {
        analyst: (input: unknown) => Promise<unknown>;
        writer: (input: unknown) => Promise<unknown>;
        judge?: (input: unknown) => Promise<unknown>;
      };
    };

    function fallbackLine(spy: { mock: { calls: unknown[][] } }): string | undefined {
      return spy.mock.calls
        .map((args) => args.map(String).join(" "))
        .find((line) => line.startsWith("[analysis-worker] fallback de modelo:"));
    }

    it("analista: tenta uma vez com o modelo de fallback e loga a troca sem dados da empresa", async () => {
      agentMocks.analystRun.mockImplementation(async (llm) => {
        if ((llm as { modelId?: string }).modelId === "stage-analyst-model") throw providerError();
        return { marcador: "analise-fallback" };
      });
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

      const { POST } = await import("./route");
      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      const result = await deps.orchestrator.analyst({ research: {}, payload: {} });

      expect(result).toEqual({ marcador: "analise-fallback" });
      expect(agentMocks.createAnalystAgent).toHaveBeenNthCalledWith(1, {
        llm: { modelId: "stage-analyst-model" },
      });
      // A tentativa de fallback roda sem o teto de 120 s da primária.
      expect(agentMocks.createAnalystAgent).toHaveBeenNthCalledWith(2, {
        llm: { modelId: "fallback-model" },
        timeoutMs: null,
      });
      expect(fallbackLine(infoSpy)).toBe(
        "[analysis-worker] fallback de modelo: analyst mock-analyst-id -> mock-fallback-id",
      );
      expect(fallbackLine(infoSpy)).not.toContain("Empresa Exemplo");
      infoSpy.mockRestore();
    });

    it("juiz: o modelo de fallback assume quando o primário cai", async () => {
      agentMocks.judgeRun.mockImplementation(async (llm) => {
        if ((llm as { modelId?: string }).modelId === "stage-judge-model") throw providerError();
        return { marcador: "juiz-fallback" };
      });
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

      const { POST } = await import("./route");
      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      const result = await deps.orchestrator.judge!({
        research: {},
        payload: {},
        tentativa: 1,
      });

      expect(result).toEqual({ marcador: "juiz-fallback" });
      expect(agentMocks.createJudgeAgent).toHaveBeenCalledTimes(2);
      expect(agentMocks.createJudgeAgent).toHaveBeenLastCalledWith({
        llm: { modelId: "fallback-model" },
        reasoning: "high",
      });
      expect(fallbackLine(infoSpy)).toContain("judge mock-judge-id -> mock-fallback-id");
      infoSpy.mockRestore();
    });

    it("APICallError 400 (requisição inválida) propaga sem fallback", async () => {
      agentMocks.analystRun.mockRejectedValue(
        Object.assign(new Error("bad request"), {
          name: "AI_APICallError",
          statusCode: 400,
          isRetryable: false,
        }),
      );
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

      const { POST } = await import("./route");
      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      await expect(deps.orchestrator.analyst({ research: {}, payload: {} })).rejects.toThrow(
        "bad request",
      );
      expect(agentMocks.createAnalystAgent).toHaveBeenCalledTimes(1);
      expect(fallbackLine(infoSpy)).toBeUndefined();
      infoSpy.mockRestore();
    });

    it("erro que não é do provedor propaga sem fallback", async () => {
      agentMocks.writerRun.mockRejectedValue(new Error("JSON inválido"));
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

      const { POST } = await import("./route");
      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      await expect(deps.orchestrator.writer({ analysis: {}, payload: {} })).rejects.toThrow(
        "JSON inválido",
      );
      expect(agentMocks.createWriterAgent).toHaveBeenCalledTimes(1);
      expect(fallbackLine(infoSpy)).toBeUndefined();
      infoSpy.mockRestore();
    });

    it("fallback igual ao modelo da etapa não repete a chamada", async () => {
      agentMocks.getFallbackModelId.mockReturnValue("mock-analyst-id");
      agentMocks.analystRun.mockRejectedValue(providerError());
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

      const { POST } = await import("./route");
      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      await expect(deps.orchestrator.analyst({ research: {}, payload: {} })).rejects.toThrow(
        "temporarily unavailable",
      );
      expect(agentMocks.createAnalystAgent).toHaveBeenCalledTimes(1);
      expect(fallbackLine(infoSpy)).toBeUndefined();
      infoSpy.mockRestore();
    });
  });

  it("passa o cliente Exa inteiro (com findSimilar) ao pesquisador", async () => {
    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: { research: (payload: unknown) => Promise<unknown> };
    };

    await deps.orchestrator.research({});

    const exa = agentMocks.createResearcherAgent.mock.calls.at(-1)?.[0]?.exa as InstanceType<
      typeof agentMocks.Exa
    >;
    expect(exa).toBeInstanceOf(agentMocks.Exa);
    expect(typeof exa.findSimilar).toBe("function");
    expect(typeof exa.search).toBe("function");
  });

  describe("log de modelos por etapa", () => {
    it("loga os IDs das etapas sem expor chave nem URL", async () => {
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
      const { POST } = await import("./route");

      await POST(makeRequest());

      const linha = infoSpy.mock.calls
        .map((args) => args.map(String).join(" "))
        .find((line) => line.includes("[analysis-worker] modelos:"));
      expect(linha).toBeDefined();
      expect(linha).toContain("research=mock-research-id");
      expect(linha).toContain("analyst=mock-analyst-id");
      expect(linha).toContain("writer=mock-writer-id");
      expect(linha).toContain("commercial=mock-commercial-id");
      expect(linha).toContain("judge=mock-judge-id");
      expect(linha).not.toContain("exa-test-key");
      expect(linha).not.toContain("LLM_API_KEY");
      infoSpy.mockRestore();
    });

    it("loga judge=desligado quando o juiz está desligado", async () => {
      mockGetJudgeSettings.mockReturnValue({
        enabled: false,
        modelo: "modelo-forte",
        esforco: "high",
        maxRetries: 2,
      });
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
      const { POST } = await import("./route");

      await POST(makeRequest());

      const linha = infoSpy.mock.calls
        .map((args) => args.map(String).join(" "))
        .find((line) => line.includes("[analysis-worker] modelos:"));
      expect(linha).toContain("judge=desligado");
      infoSpy.mockRestore();
    });

    it("env inválida não derruba o worker: loga e segue", async () => {
      agentMocks.getStageModelId.mockImplementation(() => {
        throw new Error("env inválida");
      });
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
      const { POST } = await import("./route");

      const res = await POST(makeRequest());

      expect(res.status).toBe(200);
      expect(mockProcessNext).toHaveBeenCalled();
      const linhas = infoSpy.mock.calls.map((args) => args.map(String).join(" "));
      expect(linhas).toContain("[analysis-worker] modelos: env inválida");
      infoSpy.mockRestore();
    });
  });

  it("injeta o agente comercial no orquestrador do worker com o LLM", async () => {
    agentMocks.createCommercialAgent.mockClear();
    agentMocks.commercialRun.mockClear();
    agentMocks.getLlmModel.mockClear();

    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: { commercial?: (input: unknown) => Promise<unknown> };
    };

    expect(typeof deps.orchestrator.commercial).toBe("function");

    const input = { payload: {}, analysis: {}, insights: {} };
    const result = await deps.orchestrator.commercial!(input);

    const modelo = agentMocks.getLlmModel.mock.results[0]?.value;
    expect(modelo).toBeDefined();
    expect(agentMocks.createCommercialAgent).toHaveBeenCalledWith(
      expect.objectContaining({ llm: modelo }),
    );
    expect(agentMocks.commercialRun).toHaveBeenCalledWith(input);
    expect(result).toEqual({ marcador: "arsenal" });
  });

  it("repassa o feedback do juiz ao pesquisador com LLM", async () => {
    agentMocks.createResearcherAgent.mockClear();
    agentMocks.run.mockClear();

    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: { research: (payload: unknown, options?: unknown) => Promise<unknown> };
    };
    const options = { feedback: { tentativa: 2 } };
    await deps.orchestrator.research({}, options);

    expect(agentMocks.createResearcherAgent).toHaveBeenCalledWith(
      expect.objectContaining({ llm: expect.anything() }),
    );
    expect(agentMocks.run).toHaveBeenLastCalledWith({}, options);
  });

  it("a refação do juiz cria o pesquisador com orçamento reduzido (B5)", async () => {
    agentMocks.createResearcherAgent.mockClear();
    agentMocks.run.mockClear();

    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: { research: (payload: unknown, options?: unknown) => Promise<unknown> };
    };

    await deps.orchestrator.research({});
    await deps.orchestrator.research({}, { feedback: { tentativa: 2 } });

    const calls = agentMocks.createResearcherAgent.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0]?.[0]).not.toHaveProperty("limits");
    expect(calls[1]?.[0]).toMatchObject({
      limits: { deadlineMs: 60_000, round2Queries: 0 },
    });
  });

  describe("perfil do negócio no payload", () => {
    type Deps = {
      payloadLoader: (leadId: string) => Promise<Record<string, unknown> | null>;
      orchestrator: { research: (payload: unknown) => Promise<unknown> };
    };

    it("anexa o perfil confirmado e o pesquisador o recebe", async () => {
      repoMocks.assessmentFindByLeadId.mockResolvedValue({ agent_payload: basePayload });
      repoMocks.profileFindByLeadId.mockResolvedValue(makeProfileRow());

      const { POST } = await import("./route");
      await POST(makeRequest());

      const deps = capturedDeps.value as Deps;
      const payload = await deps.payloadLoader("lead-1");
      expect(payload?.perfil_negocio).toMatchObject({
        confirmado_em: "2026-12-08T12:00:00.000Z",
        editado_pelo_gerente: false,
        site: "https://empresa.com.br",
      });

      agentMocks.run.mockClear();
      await deps.orchestrator.research(payload);
      expect(agentMocks.run).toHaveBeenCalledWith(
        expect.objectContaining({ perfil_negocio: payload?.perfil_negocio }),
      );
    });

    const casos: Array<[string, () => BusinessProfileRow | null]> = [
      ["gerado", () => makeProfileRow({ status: "gerado" })],
      ["sem_perfil", () => makeProfileRow({ sem_perfil: true })],
      ["inexistente", () => null],
      ["inválido", () => makeProfileRow({ perfil_confirmado: { modelo_negocio: "x" } })],
    ];

    for (const [rotulo, make] of casos) {
      it(`segue sem perfil_negocio quando o perfil está ${rotulo} e registra o motivo`, async () => {
        repoMocks.assessmentFindByLeadId.mockResolvedValue({ agent_payload: basePayload });
        repoMocks.profileFindByLeadId.mockResolvedValue(make());
        const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

        const { POST } = await import("./route");
        const res = await POST(makeRequest());
        expect(res.status).toBe(200);

        const deps = capturedDeps.value as Deps;
        const payload = await deps.payloadLoader("lead-1");
        expect(payload).not.toBeNull();
        expect(payload).not.toHaveProperty("perfil_negocio");

        const linhas = infoSpy.mock.calls.map((args) => args.map(String).join(" "));
        expect(linhas.some((l) => l.startsWith("[analysis-worker] perfil não anexado:"))).toBe(true);
        infoSpy.mockRestore();
      });
    }

    it("findByLeadId rejeitando não derruba o job nem anexa perfil", async () => {
      repoMocks.assessmentFindByLeadId.mockResolvedValue({ agent_payload: basePayload });
      repoMocks.profileFindByLeadId.mockRejectedValue(new Error("rpc down"));
      const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

      const { POST } = await import("./route");
      const res = await POST(makeRequest());
      expect(res.status).toBe(200);
      expect(mockProcessNext).toHaveBeenCalled();

      const deps = capturedDeps.value as Deps;
      const payload = await deps.payloadLoader("lead-1");
      expect(payload).not.toBeNull();
      expect(payload).not.toHaveProperty("perfil_negocio");
      infoSpy.mockRestore();
    });
  });
});
