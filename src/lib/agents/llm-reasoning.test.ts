import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateText } from "ai";

const envState = vi.hoisted(() => ({
  LLM_API_KEY: "chave",
  LLM_BASE_URL: "https://llm.example.com/v1",
  LLM_MODEL: "modelo-padrao",
  LLM_PROFILE_MODEL: undefined as string | undefined,
  LLM_RESEARCH_MODEL: undefined as string | undefined,
  LLM_ANALYST_MODEL: "minimax/minimax-m4",
  LLM_WRITER_MODEL: undefined as string | undefined,
  LLM_JUDGE_MODEL: undefined as string | undefined,
  LLM_FALLBACK_MODEL: "deepseek/deepseek-v4.1-flash",
  LLM_PROFILE_REASONING_EFFORT: undefined as string | undefined,
  LLM_RESEARCH_REASONING_EFFORT: undefined as string | undefined,
  LLM_ANALYST_REASONING_EFFORT: "low" as string | undefined,
  LLM_WRITER_REASONING_EFFORT: undefined as string | undefined,
  LLM_JUDGE_REASONING_EFFORT: "high",
  LLM_JUDGE_MAX_RETRIES: 1,
  LLM_JUDGE_ENABLED: true,
}));

vi.mock("@/lib/env", () => ({ getEnv: () => envState }));

import { getFallbackLlmModel, getStageLlmModel } from "./llm";

const RESPOSTA = {
  id: "chatcmpl-1",
  object: "chat.completion",
  created: 1,
  model: "m",
  choices: [
    {
      index: 0,
      message: { role: "assistant", content: '{"ok":true}' },
      finish_reason: "stop",
    },
  ],
  usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
};

let corpos: Record<string, unknown>[] = [];

beforeEach(() => {
  corpos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      corpos.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(RESPOSTA), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
});

async function corpoDoModelo(model: ReturnType<typeof getStageLlmModel>) {
  await generateText({ model, prompt: "resuma" });
  expect(corpos).toHaveLength(1);
  return corpos[0];
}

// Contrato do @ai-sdk/openai-compatible instalado (3.0.40): providerOptions
// `{ llm: { reasoningEffort } }` -> `reasoning_effort` no corpo (dist/index.js:590).
describe("esforço de raciocínio no corpo da requisição", () => {
  it("analista envia reasoning_effort low por padrão", async () => {
    const corpo = await corpoDoModelo(getStageLlmModel("analyst"));

    expect(corpo.reasoning_effort).toBe("low");
    expect(corpo.model).toBe("minimax/minimax-m4");
  });

  it("juiz envia o esforço configurado", async () => {
    const corpo = await corpoDoModelo(getStageLlmModel("judge"));

    expect(corpo.reasoning_effort).toBe("high");
  });

  it("etapa sem esforço configurado não envia reasoning_effort", async () => {
    const corpo = await corpoDoModelo(getStageLlmModel("writer"));

    expect(corpo).not.toHaveProperty("reasoning_effort");
  });

  it("provider-default e vazio não enviam reasoning_effort", async () => {
    envState.LLM_PROFILE_REASONING_EFFORT = "provider-default";
    envState.LLM_RESEARCH_REASONING_EFFORT = "";

    expect(await corpoDoModelo(getStageLlmModel("profile"))).not.toHaveProperty(
      "reasoning_effort",
    );
    corpos = [];
    expect(await corpoDoModelo(getStageLlmModel("research"))).not.toHaveProperty(
      "reasoning_effort",
    );
  });

  it("fallback da etapa mantém o esforço configurado nela", async () => {
    const corpo = await corpoDoModelo(getFallbackLlmModel("analyst"));

    expect(corpo.model).toBe("deepseek/deepseek-v4.1-flash");
    expect(corpo.reasoning_effort).toBe("low");
  });

  it("fallback sem etapa não envia esforço", async () => {
    const corpo = await corpoDoModelo(getFallbackLlmModel());

    expect(corpo).not.toHaveProperty("reasoning_effort");
  });
});
