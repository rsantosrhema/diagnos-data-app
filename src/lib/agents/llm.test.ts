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
      LLM_FALLBACK_MODEL: undefined as string | undefined,
      LLM_PROFILE_REASONING_EFFORT: undefined as string | undefined,
      LLM_RESEARCH_REASONING_EFFORT: undefined as string | undefined,
      LLM_ANALYST_REASONING_EFFORT: undefined as string | undefined,
      LLM_WRITER_REASONING_EFFORT: undefined as string | undefined,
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

import {
  getFallbackLlmModel,
  getFallbackModelId,
  getJudgeLlmModel,
  getJudgeSettings,
  getLlmModel,
  getStageLlmModel,
  getStageModelId,
  getStageReasoningEffort,
  isProviderUnavailableError,
  runStageWithFallback,
} from "./llm";
import { LlmEmptyOutputError, LlmTimeoutError } from "./llm-json";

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

describe("getStageReasoningEffort", () => {
  it("lê o esforço de cada etapa da variável própria", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_PROFILE_REASONING_EFFORT: "medium",
      LLM_RESEARCH_REASONING_EFFORT: "low",
      LLM_ANALYST_REASONING_EFFORT: "low",
      LLM_WRITER_REASONING_EFFORT: "high",
      LLM_JUDGE_REASONING_EFFORT: "xhigh",
    });

    expect(getStageReasoningEffort("profile")).toBe("medium");
    expect(getStageReasoningEffort("research")).toBe("low");
    expect(getStageReasoningEffort("analyst")).toBe("low");
    expect(getStageReasoningEffort("writer")).toBe("high");
    expect(getStageReasoningEffort("judge")).toBe("xhigh");
  });

  it("commercial nunca envia esforço", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_ANALYST_REASONING_EFFORT: "low",
      LLM_JUDGE_REASONING_EFFORT: "high",
    });

    expect(getStageReasoningEffort("commercial")).toBeUndefined();
  });

  it("vazio e provider-default significam não enviar", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_PROFILE_REASONING_EFFORT: "",
      LLM_RESEARCH_REASONING_EFFORT: "provider-default",
      LLM_ANALYST_REASONING_EFFORT: "provider-default",
    });

    expect(getStageReasoningEffort("profile")).toBeUndefined();
    expect(getStageReasoningEffort("research")).toBeUndefined();
    expect(getStageReasoningEffort("analyst")).toBeUndefined();
  });

  it("sem variável na etapa não envia", () => {
    getEnvMock.mockReturnValue({ ...envState });

    for (const stage of ["profile", "research", "analyst", "writer"] as const) {
      expect(getStageReasoningEffort(stage)).toBeUndefined();
    }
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

describe("getFallbackModelId", () => {
  it("usa LLM_FALLBACK_MODEL quando definido", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_FALLBACK_MODEL: "fallback/modelo" });

    expect(getFallbackModelId()).toBe("fallback/modelo");
  });

  it("cai em LLM_MODEL quando LLM_FALLBACK_MODEL está ausente", () => {
    getEnvMock.mockReturnValue({ ...envState, LLM_FALLBACK_MODEL: undefined });

    expect(getFallbackModelId()).toBe("modelo-padrao");
  });
});

describe("getFallbackLlmModel", () => {
  beforeEach(() => {
    providerMock.mockClear();
  });

  it("cria o modelo de fallback no provider atual", () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_FALLBACK_MODEL: "deepseek/deepseek-v4.1-flash",
    });

    const model = getFallbackLlmModel();

    expect(providerMock).toHaveBeenCalledWith("deepseek/deepseek-v4.1-flash");
    expect(model).toEqual({ modelId: "deepseek/deepseek-v4.1-flash" });
  });
});

describe("isProviderUnavailableError", () => {
  function apiCallError(overrides: Record<string, unknown> = {}): Error {
    return Object.assign(new Error("chamada falhou"), {
      name: "AI_APICallError",
      isRetryable: false,
      ...overrides,
    });
  }

  function retryError(errors: unknown[]): Error {
    return Object.assign(new Error(`Failed after ${errors.length} attempts`), {
      name: "AI_RetryError",
      lastError: errors[errors.length - 1],
      errors,
    });
  }

  it("reconhece status 5xx no erro ou na causa", () => {
    expect(isProviderUnavailableError(Object.assign(new Error("boom"), { statusCode: 503 }))).toBe(
      true,
    );
    expect(
      isProviderUnavailableError({
        statusCode: 502,
        message: "bad gateway",
      }),
    ).toBe(true);

    const comCausa = new Error("encadeado", {
      cause: Object.assign(new Error("upstream"), { statusCode: 500 }),
    });
    expect(isProviderUnavailableError(comCausa)).toBe(true);
  });

  it("reconhece 408 e 429", () => {
    expect(isProviderUnavailableError(apiCallError({ statusCode: 408 }))).toBe(true);
    expect(isProviderUnavailableError(apiCallError({ statusCode: 429 }))).toBe(true);
  });

  it("reconhece APICallError com isRetryable=true mesmo sem status", () => {
    expect(isProviderUnavailableError(apiCallError({ statusCode: undefined, isRetryable: true }))).toBe(
      true,
    );
  });

  it("não dispara fallback para 400, 401 nem 422, mesmo com mensagem de indisponibilidade", () => {
    for (const statusCode of [400, 401, 422]) {
      const err = apiCallError({
        statusCode,
        isRetryable: false,
        message: "Upstream model provider is temporarily unavailable",
      });
      expect(isProviderUnavailableError(err)).toBe(false);
    }
  });

  it("não trata o nome APICallError sozinho como queda do provedor", () => {
    expect(isProviderUnavailableError(apiCallError())).toBe(false);
  });

  it("reconhece AI_RetryError pelo lastError", () => {
    expect(
      isProviderUnavailableError(
        retryError([apiCallError({ statusCode: 400 }), apiCallError({ statusCode: 503 })]),
      ),
    ).toBe(true);
  });

  it("AI_RetryError cujo último erro é 4xx não dispara fallback", () => {
    expect(
      isProviderUnavailableError(
        retryError([apiCallError({ statusCode: 401 }), apiCallError({ statusCode: 422 })]),
      ),
    ).toBe(false);
  });

  it("percorre a cadeia err.cause (AnalystError/WriterError)", () => {
    const wrapper = new Error("analista falhou", {
      cause: apiCallError({ statusCode: 502 }),
    });
    expect(isProviderUnavailableError(wrapper)).toBe(true);

    const encadeado = new Error("etapa", {
      cause: new Error("agente", { cause: apiCallError({ statusCode: 429 }) }),
    });
    expect(isProviderUnavailableError(encadeado)).toBe(true);
  });

  it("reconhece a mensagem de indisponibilidade temporária", () => {
    expect(
      isProviderUnavailableError(
        new Error("Upstream model provider is temporarily unavailable"),
      ),
    ).toBe(true);
    expect(isProviderUnavailableError(new Error("service unavailable"))).toBe(true);
  });

  it("reconhece saída vazia do modelo como falha do provedor, mesmo aninhada na causa", () => {
    expect(isProviderUnavailableError(new LlmEmptyOutputError("length"))).toBe(true);
    expect(
      isProviderUnavailableError(
        new Error("analista falhou", { cause: new LlmEmptyOutputError("stop") }),
      ),
    ).toBe(true);
  });

  it("reconhece tempo esgotado do modelo como falha do provedor", () => {
    expect(isProviderUnavailableError(new LlmTimeoutError(120_000))).toBe(true);
    expect(
      isProviderUnavailableError(new Error("etapa", { cause: new LlmTimeoutError(120_000) })),
    ).toBe(true);
  });

  it("não confunde erro de validação, resposta ruim ou ausência de erro com queda do provedor", () => {
    expect(isProviderUnavailableError(new Error("JSON inválido"))).toBe(false);
    expect(
      isProviderUnavailableError(Object.assign(new Error("bad request"), { statusCode: 400 })),
    ).toBe(false);
    expect(isProviderUnavailableError(undefined)).toBe(false);
    expect(isProviderUnavailableError("texto")).toBe(false);
  });
});

describe("runStageWithFallback", () => {
  beforeEach(() => {
    providerMock.mockClear();
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_ANALYST_MODEL: "minimax/minimax-m4",
      LLM_FALLBACK_MODEL: "deepseek/deepseek-v4.1-flash",
    });
  });

  it("marca a tentativa primária como fallback=false e a repetição como true", async () => {
    const tentativas: { modelo: string; fallback: boolean }[] = [];
    const indisponivel = Object.assign(new Error("temporarily unavailable"), {
      statusCode: 503,
    });

    const resultado = await runStageWithFallback("analyst", async (llm, attempt) => {
      tentativas.push({
        modelo: (llm as { modelId: string }).modelId,
        fallback: attempt.fallback,
      });
      if (!attempt.fallback) throw indisponivel;
      return "ok";
    });

    expect(resultado).toBe("ok");
    expect(tentativas).toEqual([
      { modelo: "minimax/minimax-m4", fallback: false },
      { modelo: "deepseek/deepseek-v4.1-flash", fallback: true },
    ]);
  });

  it("não repete quando o erro não é do provedor", async () => {
    const run = vi.fn().mockRejectedValue(new Error("JSON inválido"));

    await expect(runStageWithFallback("analyst", run)).rejects.toThrow("JSON inválido");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("não repete quando o modelo de fallback é o mesmo da etapa", async () => {
    getEnvMock.mockReturnValue({
      ...envState,
      LLM_ANALYST_MODEL: "mesmo/modelo",
      LLM_FALLBACK_MODEL: "mesmo/modelo",
    });
    const run = vi.fn().mockRejectedValue(Object.assign(new Error("boom"), { statusCode: 503 }));

    await expect(runStageWithFallback("analyst", run)).rejects.toThrow("boom");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("loga apenas etapa e IDs de modelo ao acionar o fallback", async () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      await runStageWithFallback("analyst", async (_llm, attempt) => {
        if (attempt.fallback) return "ok";
        throw Object.assign(new Error("temporarily unavailable"), { statusCode: 502 });
      });

      expect(spy).toHaveBeenCalledWith(
        "[analysis-worker] fallback de modelo: analyst minimax/minimax-m4 -> deepseek/deepseek-v4.1-flash",
      );
    } finally {
      spy.mockRestore();
    }
  });
});
