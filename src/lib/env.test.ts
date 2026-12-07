import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getEnv, resetEnvCacheForTests } from "./env";

const REQUIRED = {
  LLM_BASE_URL: "https://llm.example.com/v1",
  LLM_API_KEY: "chave",
  EXA_API_KEY: "exa",
};

function setEnv(overrides: Record<string, string> = {}) {
  for (const [key, value] of Object.entries({ ...REQUIRED, ...overrides })) {
    vi.stubEnv(key, value);
  }
}

describe("EnvSchema do agente juiz", () => {
  beforeEach(() => {
    resetEnvCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvCacheForTests();
  });

  it("aplica defaults com apenas as variáveis obrigatórias", () => {
    setEnv();

    const env = getEnv();

    expect(env.LLM_JUDGE_REASONING_EFFORT).toBe("high");
    expect(env.LLM_JUDGE_MAX_RETRIES).toBe(2);
    expect(env.LLM_JUDGE_ENABLED).toBe(true);
    expect(env.LLM_JUDGE_MODEL).toBeUndefined();
  });

  it("aceita xhigh e rejeita max", () => {
    setEnv({ LLM_JUDGE_REASONING_EFFORT: "xhigh" });
    expect(getEnv().LLM_JUDGE_REASONING_EFFORT).toBe("xhigh");

    resetEnvCacheForTests();
    setEnv({ LLM_JUDGE_REASONING_EFFORT: "max" });
    expect(() => getEnv()).toThrow();
  });

  it("valida o intervalo de LLM_JUDGE_MAX_RETRIES", () => {
    setEnv({ LLM_JUDGE_MAX_RETRIES: "0" });
    expect(getEnv().LLM_JUDGE_MAX_RETRIES).toBe(0);

    resetEnvCacheForTests();
    setEnv({ LLM_JUDGE_MAX_RETRIES: "4" });
    expect(() => getEnv()).toThrow();

    resetEnvCacheForTests();
    setEnv({ LLM_JUDGE_MAX_RETRIES: "-1" });
    expect(() => getEnv()).toThrow();
  });

  it("converte LLM_JUDGE_ENABLED em booleano e rejeita valor inválido", () => {
    setEnv({ LLM_JUDGE_ENABLED: "false" });
    expect(getEnv().LLM_JUDGE_ENABLED).toBe(false);

    resetEnvCacheForTests();
    setEnv({ LLM_JUDGE_ENABLED: "yes" });
    expect(() => getEnv()).toThrow();
  });
});
