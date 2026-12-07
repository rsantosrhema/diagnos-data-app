import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { getEnv } from "@/lib/env";
import type { LanguageModel } from "ai";
import type { JudgeReasoningEffort } from "@/lib/env";

function createProvider(env: ReturnType<typeof getEnv>) {
  return createOpenAICompatible({
    name: "llm",
    apiKey: env.LLM_API_KEY,
    baseURL: env.LLM_BASE_URL,
    supportsStructuredOutputs: false,
  });
}

export function getLlmModel(): LanguageModel {
  const env = getEnv();
  const provider = createOpenAICompatible({
    name: "llm",
    apiKey: env.LLM_API_KEY,
    baseURL: env.LLM_BASE_URL,
    supportsStructuredOutputs: false,
  });
  return provider(env.LLM_MODEL);
}

export function getJudgeLlmModel(): LanguageModel {
  const env = getEnv();
  const provider = createProvider(env);
  return provider(env.LLM_JUDGE_MODEL ?? env.LLM_MODEL);
}

export function getJudgeSettings(): {
  enabled: boolean;
  modelo: string;
  esforco: JudgeReasoningEffort;
  maxRetries: number;
} {
  const env = getEnv();
  return {
    enabled: env.LLM_JUDGE_ENABLED,
    modelo: env.LLM_JUDGE_MODEL ?? env.LLM_MODEL,
    esforco: env.LLM_JUDGE_REASONING_EFFORT,
    maxRetries: env.LLM_JUDGE_MAX_RETRIES,
  };
}
