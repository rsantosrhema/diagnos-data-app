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

import { getJudgeLlmModel, getJudgeSettings } from "./llm";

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
});
