import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeArsenal } from "@/lib/agents/commercial-fixture";
import { RESEARCH_RETRY_LIMITS } from "@/lib/service/analysis-service";

const mockVerifyInternalApiKey = vi.fn();
const mockGetJudgeSettings = vi.fn();

const clock = vi.hoisted(() => ({ ms: Date.parse("2026-12-08T10:00:00.000Z") }));

function avancar(ms: number): void {
  clock.ms += ms;
  vi.setSystemTime(clock.ms);
}

async function judgeAssessment(tentativa: number, aprovado: boolean) {
  const { JUDGE_CRITERION_IDS, computeJudgeDecision } = await import(
    "@/lib/agents/judge-rubric"
  );
  const notas = JUDGE_CRITERION_IDS.map((criterio) => ({
    criterio,
    nota: aprovado ? 5 : 3,
    justificativa: "ok",
  }));

  return {
    tentativa,
    output: {
      empresa_identificada: "Corp",
      notas,
      problemas: aprovado
        ? []
        : [{ criterio: "aderencia_mercado" as const, descricao: "análise genérica" }],
      feedback_pesquisador: {
        instrucoes: "refazer a pesquisa",
        queries_sugeridas: [],
        descartar_fontes: [],
      },
      veredito_sugerido: aprovado ? ("aprovado" as const) : ("reprovado" as const),
    },
    decision: computeJudgeDecision(notas),
  };
}

const agentMocks = vi.hoisted(() => ({
  createResearcherAgent: vi.fn((deps: { limits?: { deadlineMs?: number } }) => ({
    run: async () => {
      avancar(deps.limits?.deadlineMs ?? 120_000);
      return {
        empresa: { segmento: "Indústria", faturamento: null, funcionarios: null, nome: "Corp" },
        sections: [],
        sources: [],
      };
    },
  })),
  createJudgeAgent: vi.fn(() => ({
    run: async (input: { tentativa: number }) => {
      const aprovado = input.tentativa > 1;
      avancar(aprovado ? 42_000 : 41_000);
      return judgeAssessment(input.tentativa, aprovado);
    },
  })),
  createAnalystAgent: vi.fn(() => ({
    run: async () => {
      avancar(62_000);
      return { resumo: "resumo", dores: [], contexto_concorrentes: [] };
    },
  })),
  createWriterAgent: vi.fn(() => ({
    run: async () => {
      avancar(40_000);
      return { bullets: [{ texto: "Insight", prioridade: "alta" }] };
    },
  })),
  createCommercialAgent: vi.fn(() => ({
    run: async () => {
      avancar(40_000);
      return makeArsenal();
    },
  })),
  Exa: class {
    constructor(public readonly apiKey: string) {}
    async search() {
      return { results: [] };
    }
    async findSimilar() {
      return { results: [] };
    }
  },
}));

const repoMocks = vi.hoisted(() => ({
  assessmentFindByLeadId: vi.fn(),
  profileFindByLeadId: vi.fn(),
  queueRead: vi.fn(),
  queueAck: vi.fn(),
  insightsUpsert: vi.fn(),
  insightsLogEvent: vi.fn(),
  leadFindById: vi.fn(),
  leadUpdateStatus: vi.fn(),
}));

vi.mock("@/lib/agents/researcher", () => ({
  createResearcherAgent: agentMocks.createResearcherAgent,
}));

vi.mock("@/lib/agents/judge", () => ({
  createJudgeAgent: agentMocks.createJudgeAgent,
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
    upsert: repoMocks.insightsUpsert,
    findByLeadId: vi.fn().mockResolvedValue(null),
    markStatus: vi.fn(),
    logEvent: repoMocks.insightsLogEvent,
  }),
}));

vi.mock("@/lib/repository/analysis-queue-repo", () => ({
  createAnalysisQueueRepository: vi.fn().mockReturnValue({
    enqueue: vi.fn(),
    read: repoMocks.queueRead,
    ack: repoMocks.queueAck,
    requeue: vi.fn(),
    cancel: vi.fn(),
    resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
    stats: vi.fn(),
    failStale: vi.fn().mockResolvedValue(0),
  }),
}));

vi.mock("@/lib/repository/lead-repo", () => ({
  createLeadRepository: vi.fn().mockReturnValue({
    updateStatus: repoMocks.leadUpdateStatus,
    findById: repoMocks.leadFindById,
  }),
}));

vi.mock("@/lib/report/report-generator", () => ({
  generateScreenerPdf: vi.fn().mockResolvedValue({
    pdf: Buffer.from("fake-pdf"),
    filename: "diagnostico.pdf",
  }),
}));

vi.mock("@/lib/email/send-report", () => ({
  sendReportEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/agents/llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agents/llm")>();
  return {
    ...actual,
    getJudgeSettings: mockGetJudgeSettings,
    getJudgeLlmModel: vi.fn(() => ({ modelId: "judge-model" })),
    getLlmModel: vi.fn(() => ({ modelId: "commercial-model" })),
    getStageModelId: vi.fn((stage: string) => `mock-${stage}-id`),
    getStageLlmModel: vi.fn((stage: string) => ({ modelId: `stage-${stage}-model` })),
    getFallbackModelId: vi.fn(() => "fallback-id"),
    getFallbackLlmModel: vi.fn(() => ({ modelId: "fallback-model" })),
  };
});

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

beforeEach(() => {
  process.env.INTERNAL_API_KEY = "a".repeat(64) + "-test-key-for-worker-route";
  mockVerifyInternalApiKey.mockReturnValue(true);
  mockGetJudgeSettings.mockReturnValue({
    enabled: true,
    modelo: "modelo-forte",
    esforco: "high",
    maxRetries: 1,
  });
  for (const mock of Object.values(agentMocks)) {
    if (typeof mock === "function" && "mockClear" in mock) mock.mockClear();
  }
  for (const mock of Object.values(repoMocks)) mock.mockReset();

  repoMocks.assessmentFindByLeadId.mockResolvedValue({ agent_payload: basePayload });
  repoMocks.profileFindByLeadId.mockResolvedValue(null);
  repoMocks.queueRead
    .mockResolvedValueOnce({ msgId: "42", leadId: "lead-1" })
    .mockResolvedValue(null);
  repoMocks.queueAck.mockResolvedValue(undefined);
  repoMocks.insightsUpsert.mockResolvedValue(undefined);
  repoMocks.insightsLogEvent.mockResolvedValue(undefined);
  repoMocks.leadFindById.mockResolvedValue(null);
  repoMocks.leadUpdateStatus.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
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

describe("POST /api/analysis-worker — orçamento de tempo do job", () => {
  it("caso mediano com 1 refação (120 s + 60 s + juiz, analista e redator típicos): o Arsenal NÃO é pulado", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(clock.ms);

    const { POST } = await import("./route");
    const res = await POST(makeRequest());

    expect(res.status).toBe(200);

    // A refação pedida pelo juiz usa o orçamento reduzido; a 1ª pesquisa, o padrão.
    expect(agentMocks.createResearcherAgent).toHaveBeenCalledTimes(2);
    expect(agentMocks.createResearcherAgent.mock.calls[0][0]).not.toHaveProperty("limits");
    expect(agentMocks.createResearcherAgent.mock.calls[1][0]).toMatchObject({
      limits: RESEARCH_RETRY_LIMITS,
    });

    // 120 s + 60 s + 41 s + 42 s + 62 s + 40 s = 365 s < 420 s
    const steps = repoMocks.insightsLogEvent.mock.calls.map((call) => call[1]);
    expect(steps).toContain("arsenal");
    expect(steps).not.toContain("arsenal_failed");
    expect(repoMocks.insightsUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        leadId: "lead-1",
        arsenal: expect.objectContaining({ servico_recomendado: expect.anything() }),
        status: "analisado",
      }),
    );
  });
});
