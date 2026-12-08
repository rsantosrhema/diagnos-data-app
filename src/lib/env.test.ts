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

describe("EnvSchema — modelos de LLM por etapa", () => {
  beforeEach(() => {
    resetEnvCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvCacheForTests();
  });

  it("aplica o default novo de LLM_MODEL sem a variável", () => {
    setEnv();
    expect(getEnv().LLM_MODEL).toBe("deepseek/deepseek-v4.1-flash");
  });

  it("trata LLM_MODEL vazio como ausente e cai no default", () => {
    for (const empty of ["", "   "]) {
      resetEnvCacheForTests();
      vi.unstubAllEnvs();
      setEnv({ LLM_MODEL: empty });
      expect(getEnv().LLM_MODEL).toBe("deepseek/deepseek-v4.1-flash");
    }
  });

  it("trata string vazia e só espaços como ausente nas variáveis de etapa", () => {
    for (const key of ["LLM_PROFILE_MODEL", "LLM_RESEARCH_MODEL", "LLM_ANALYST_MODEL", "LLM_WRITER_MODEL"]) {
      for (const empty of ["", "   "]) {
        resetEnvCacheForTests();
        vi.unstubAllEnvs();
        setEnv({ [key]: empty });
        expect(getEnv()[key as keyof ReturnType<typeof getEnv>]).toBeUndefined();
      }
    }
  });

  it("trata LLM_JUDGE_MODEL vazio como ausente", () => {
    setEnv({ LLM_JUDGE_MODEL: "   " });
    expect(getEnv().LLM_JUDGE_MODEL).toBeUndefined();
  });

  it("lê as 4 variáveis novas do process.env", () => {
    setEnv({
      LLM_PROFILE_MODEL: "perfil/modelo",
      LLM_RESEARCH_MODEL: "pesquisa/modelo",
      LLM_ANALYST_MODEL: "minimax/minimax-m4",
      LLM_WRITER_MODEL: "redator/modelo",
    });

    const env = getEnv();

    expect(env.LLM_PROFILE_MODEL).toBe("perfil/modelo");
    expect(env.LLM_RESEARCH_MODEL).toBe("pesquisa/modelo");
    expect(env.LLM_ANALYST_MODEL).toBe("minimax/minimax-m4");
    expect(env.LLM_WRITER_MODEL).toBe("redator/modelo");
  });

  it("não lê chaves de modelo desconhecidas (subset por ENV_KEYS)", () => {
    setEnv({ LLM_UNKNOWN_MODEL: "x/desconhecido" });
    expect(getEnv()).not.toHaveProperty("LLM_UNKNOWN_MODEL");
  });

  it("lê LLM_FALLBACK_MODEL e trata string vazia como ausente", () => {
    setEnv({ LLM_FALLBACK_MODEL: "deepseek/deepseek-v4.1-flash" });
    expect(getEnv().LLM_FALLBACK_MODEL).toBe("deepseek/deepseek-v4.1-flash");

    resetEnvCacheForTests();
    vi.unstubAllEnvs();
    setEnv({ LLM_FALLBACK_MODEL: "   " });
    expect(getEnv().LLM_FALLBACK_MODEL).toBeUndefined();
  });
});
