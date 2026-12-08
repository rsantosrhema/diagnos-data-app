import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

const mockProcessNext = vi.fn();
const mockFailStale = vi.fn();

const { mockVerifyInternalApiKey, mockGetJudgeSettings, capturedDeps } = vi.hoisted(() => ({
  mockVerifyInternalApiKey: vi.fn(),
  mockGetJudgeSettings: vi.fn(),
  capturedDeps: { value: undefined as unknown },
}));

const agentMocks = vi.hoisted(() => {
  const run = vi.fn().mockResolvedValue({ empresa: {}, sections: [], sources: [] });
  const createResearcherAgent = vi.fn((deps: { llm?: unknown; exa?: unknown }) => ({ run }));
  const analystRun = vi.fn().mockResolvedValue({ marcador: "analise" });
  const createAnalystAgent = vi.fn(() => ({ run: analystRun }));
  const writerRun = vi.fn().mockResolvedValue({ marcador: "texto" });
  const createWriterAgent = vi.fn(() => ({ run: writerRun }));
  const commercialRun = vi.fn().mockResolvedValue({ marcador: "arsenal" });
  const createCommercialAgent = vi.fn(() => ({ run: commercialRun }));
  const getLlmModel = vi.fn(() => ({ modelId: "mock-llm-model" }));
  const getStageModelId = vi.fn((stage: string) => `mock-${stage}-id`);
  const getStageLlmModel = vi.fn((stage: string) => ({ modelId: `stage-${stage}-model` }));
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
    commercialRun,
    createCommercialAgent,
    getLlmModel,
    getStageModelId,
    getStageLlmModel,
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
    findByLeadId: vi.fn().mockResolvedValue(null),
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

vi.mock("@/lib/service/analysis-service", () => ({
  createAnalysisService: (deps: unknown) => {
    capturedDeps.value = deps;
    return {
      enqueue: vi.fn(),
      processNext: mockProcessNext,
      failStale: mockFailStale,
    };
  },
}));

vi.mock("@/lib/agents/llm", () => ({
  getJudgeSettings: mockGetJudgeSettings,
  getJudgeLlmModel: vi.fn().mockReturnValue({ modelId: "judge-model" }),
  getLlmModel: agentMocks.getLlmModel,
  getStageModelId: agentMocks.getStageModelId,
  getStageLlmModel: agentMocks.getStageLlmModel,
}));

beforeAll(() => {
  process.env.INTERNAL_API_KEY = "a".repeat(64) + "-test-key-for-worker-route";
  process.env.CRON_SECRET = "cron-secret-real";
});

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset();
  mockProcessNext.mockReset();
  mockFailStale.mockReset();
  agentMocks.getStageModelId.mockClear();
  agentMocks.getStageLlmModel.mockClear();
  agentMocks.getLlmModel.mockClear();
  agentMocks.createResearcherAgent.mockClear();
  agentMocks.createAnalystAgent.mockClear();
  agentMocks.createWriterAgent.mockClear();
  agentMocks.createCommercialAgent.mockClear();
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
});
