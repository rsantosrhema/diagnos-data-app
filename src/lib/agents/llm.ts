import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { getEnv } from "@/lib/env";
import type { LanguageModel } from "ai";
import type { Env, JudgeReasoningEffort } from "@/lib/env";

export type LlmStage = "profile" | "research" | "analyst" | "writer" | "commercial" | "judge";

const STAGE_ENV: Record<LlmStage, keyof Env | null> = {
  profile: "LLM_PROFILE_MODEL",
  research: "LLM_RESEARCH_MODEL",
  analyst: "LLM_ANALYST_MODEL",
  writer: "LLM_WRITER_MODEL",
  judge: "LLM_JUDGE_MODEL",
  commercial: null,
};

function createProvider(env: ReturnType<typeof getEnv>) {
  return createOpenAICompatible({
    name: "llm",
    apiKey: env.LLM_API_KEY,
    baseURL: env.LLM_BASE_URL,
    supportsStructuredOutputs: false,
  });
}

export function getStageModelId(stage: LlmStage): string {
  const env = getEnv();
  const key = STAGE_ENV[stage];
  const value = key ? env[key] : undefined;
  return typeof value === "string" && value.length > 0 ? value : env.LLM_MODEL;
}

export function getStageLlmModel(stage: LlmStage): LanguageModel {
  return createProvider(getEnv())(getStageModelId(stage));
}

export function getLlmModel(): LanguageModel {
  return getStageLlmModel("commercial");
}

export function getJudgeLlmModel(): LanguageModel {
  return getStageLlmModel("judge");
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
    modelo: getStageModelId("judge"),
    esforco: env.LLM_JUDGE_REASONING_EFFORT,
    maxRetries: env.LLM_JUDGE_MAX_RETRIES,
  };
}
