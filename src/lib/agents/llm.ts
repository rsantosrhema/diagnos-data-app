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

/** Modelo de segurança quando o provedor da etapa cai (default: LLM_MODEL). */
export function getFallbackModelId(): string {
  const env = getEnv();
  return env.LLM_FALLBACK_MODEL ?? env.LLM_MODEL;
}

export function getFallbackLlmModel(): LanguageModel {
  return createProvider(getEnv())(getFallbackModelId());
}

const PROVIDER_UNAVAILABLE_MESSAGE =
  /temporarily unavailable|temporarily_unavailable|service unavailable|bad gateway|gateway timeout|internal server error|upstream error|provider is overloaded|overloaded/i;

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

function statusOf(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const { statusCode, status } = error as { statusCode?: unknown; status?: unknown };
  const value = statusCode ?? status;
  return typeof value === "number" ? value : null;
}

/**
 * Indica que a falha veio do provedor (AI_APICallError, status 5xx, mensagem de
 * indisponibilidade), e não de validação de conteúdo ou de resposta do modelo.
 */
export function isProviderUnavailableError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && current !== undefined && current !== null; depth++) {
    const name =
      typeof current === "object" && "name" in current
        ? String((current as { name: unknown }).name)
        : "";
    if (name.includes("APICallError")) return true;

    const status = statusOf(current);
    if (status !== null && status >= 500) return true;

    if (PROVIDER_UNAVAILABLE_MESSAGE.test(messageOf(current))) return true;

    current =
      typeof current === "object" && "cause" in current
        ? (current as { cause: unknown }).cause
        : undefined;
  }
  return false;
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
