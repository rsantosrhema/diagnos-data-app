import { beforeEach, describe, expect, it, vi } from "vitest";

const { providerMock, getEnvMock, envState } = vi.hoisted(() => {
  const providerMock = vi.fn((model: string) => ({ modelId: model }));
  return {
    providerMock,
    getEnvMock: vi.fn(),
    envState: {
      LLM_API_KEY: "chave",
      LLM_BASE_URL: "https://llm.example.com/v1",
      LLM_MODEL: "modelo-padrao",
      LLM_PROFILE_MODEL: undefined as string | undefined,
      LLM_RESEARCH_MODEL: undefined as string | undefined,
      LLM_ANALYST_MODEL: undefined as string | undefined,
      LLM_WRITER_MODEL: undefined as string | undefined,
      LLM_JUDGE_MODEL: undefined as string | undefined,
      LLM_JUDGE_REASONING_EFFORT: "high",
      LLM_JUDGE_MAX_RETRIES: 2,
      LLM_JUDGE_ENABLED: true,
    },
  };
});

vi.mock("@/lib/env", () => ({
  getEnv: getEnvMock,
}));

vi.mock("@ai-sdk/openai-compatible", () => ({
  createOpenAICompatible: vi.fn(() => providerMock),
}));

import { getJudgeLlmModel, getJudgeSettings, getLlmModel, getStageLlmModel, getStageModelId } from "./llm";

describe("getJudgeLlmModel", () => {
  beforeEach(() => {
    providerMock.mockClear();
    getEnvMock.mockReturnValue({ ...envState, LLM_JUDGE_MODEL: undefined });
  });

  it("usa LLM_MODEL quando LLM_JUDGE_MODEL não está definido", () => {
    getJudgeLlmModel();

    expect(providerMock).toHaveBeenCalledWith("modelo-padrao");
  });

  it("usa LLM_JUDGE_MODEL quando definido", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_JUDGE_MODEL: "x/modelo-forte" });

    getJudgeLlmModel();

    expect(providerMock).toHaveBeenCalledWith("x/modelo-forte");
  });

  it("passa o ID do juiz ao provider mesmo com outras etapas definidas", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_JUDGE_MODEL: "x/juiz",
      LLM_ANALYST_MODEL: "minimax/minimax-m4",
      LLM_WRITER_MODEL: "redator/modelo",
    });

    getJudgeLlmModel();

    expect(providerMock).toHaveBeenCalledTimes(1);
    expect(providerMock).toHaveBeenCalledWith("x/juiz");
  });
});

describe("getJudgeSettings", () => {
  it("devolve enabled, modelo, esforço e maxRetries do env", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_JUDGE_MODEL: "x/modelo-forte",
      LLM_JUDGE_REASONING_EFFORT: "xhigh",
      LLM_JUDGE_MAX_RETRIES: 3,
      LLM_JUDGE_ENABLED: false,
    });

    expect(getJudgeSettings()).toEqual({
      enabled: false,
      modelo: "x/modelo-forte",
      esforco: "xhigh",
      maxRetries: 3,
    });
  });

  it("modelo é o mesmo de getStageModelId('judge')", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_JUDGE_MODEL: "x/modelo-forte" });

    expect(getJudgeSettings().modelo).toBe(getStageModelId("judge"));
  });
});

describe("getStageModelId", () => {
  it("usa a variável de cada etapa quando definida", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_PROFILE_MODEL: "perfil/modelo",
      LLM_RESEARCH_MODEL: "pesquisa/modelo",
      LLM_ANALYST_MODEL: "minimax/minimax-m4",
      LLM_WRITER_MODEL: "redator/modelo",
      LLM_JUDGE_MODEL: "juiz/modelo",
    });

    expect(getStageModelId("profile")).toBe("perfil/modelo");
    expect(getStageModelId("research")).toBe("pesquisa/modelo");
    expect(getStageModelId("analyst")).toBe("minimax/minimax-m4");
    expect(getStageModelId("writer")).toBe("redator/modelo");
    expect(getStageModelId("judge")).toBe("juiz/modelo");
  });

  it("cai em LLM_MODEL quando a variável da etapa está ausente", () => {
    getEnvMock.mockReturnValue({ ...envState });

    for (const stage of ["profile", "research", "analyst", "writer", "judge"] as const) {
      expect(getStageModelId(stage)).toBe("modelo-padrao");
    }
  });

  it("commercial ignora qualquer variável de etapa", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_PROFILE_MODEL: "perfil/modelo",
      LLM_RESEARCH_MODEL: "pesquisa/modelo",
      LLM_ANALYST_MODEL: "analista/modelo",
      LLM_WRITER_MODEL: "redator/modelo",
      LLM_JUDGE_MODEL: "juiz/modelo",
    });

    expect(getStageModelId("commercial")).toBe("modelo-padrao");
  });

  it("juiz definido não vaza para o analista", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_JUDGE_MODEL: "x/juiz" });

    expect(getStageModelId("analyst")).toBe("modelo-padrao");
    expect(getStageModelId("judge")).toBe("x/juiz");
  });
});

describe("getStageLlmModel", () => {
  beforeEach(() => {
    providerMock.mockClear();
  });

  it("cria o modelo com o provider atual e o ID da etapa", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_ANALYST_MODEL: "minimax/minimax-m4" });

    const model = getStageLlmModel("analyst");

    expect(providerMock).toHaveBeenCalledWith("minimax/minimax-m4");
    expect(model).toEqual({ modelId: "minimax/minimax-m4" });
  });

  it("getLlmModel continua usando LLM_MODEL", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_ANALYST_MODEL: "minimax/minimax-m4" });

    getLlmModel();

    expect(providerMock).toHaveBeenCalledWith("modelo-padrao");
  });
});
