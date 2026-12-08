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
  const createResearcherAgent = vi.fn(() => ({ run }));
  const commercialRun = vi.fn().mockResolvedValue({ marcador: "arsenal" });
  const createCommercialAgent = vi.fn(() => ({ run: commercialRun }));
  const getLlmModel = vi.fn(() => ({ modelId: "mock-llm-model" }));
  class Exa {
    constructor(public readonly apiKey: string) {}
  }
  return { run, createResearcherAgent, commercialRun, createCommercialAgent, getLlmModel, Exa };
});

vi.mock("@/lib/agents/researcher", () => ({
  createResearcherAgent: agentMocks.createResearcherAgent,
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
}));

beforeAll(() => {
  process.env.INTERNAL_API_KEY = "a".repeat(64) + "-test-key-for-worker-route";
  process.env.CRON_SECRET = "cron-secret-real";
});

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset();
  mockProcessNext.mockReset();
  mockFailStale.mockReset();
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

  it("injeta o LLM no pesquisador do worker", async () => {
    agentMocks.createResearcherAgent.mockClear();
    agentMocks.getLlmModel.mockClear();

    const { POST } = await import("./route");
    await POST(makeRequest());

    const deps = capturedDeps.value as {
      orchestrator: { research: (payload: unknown, options?: unknown) => Promise<unknown> };
    };

    await deps.orchestrator.research({});

    const modelo = agentMocks.getLlmModel.mock.results[0]?.value;
    expect(modelo).toBeDefined();
    expect(agentMocks.createResearcherAgent).toHaveBeenCalledWith(
      expect.objectContaining({ llm: modelo }),
    );
    expect(agentMocks.run).toHaveBeenCalledTimes(1);
    expect(agentMocks.run).toHaveBeenLastCalledWith({});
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
