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

const MAX_CAUSE_DEPTH = 6;

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

function nameOf(error: unknown): string {
  if (typeof error !== "object" || error === null || !("name" in error)) return "";
  return String((error as { name: unknown }).name);
}

function statusOf(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const { statusCode, status } = error as { statusCode?: unknown; status?: unknown };
  const value = statusCode ?? status;
  return typeof value === "number" ? value : null;
}

function causeOf(error: unknown): unknown {
  if (typeof error !== "object" || error === null || !("cause" in error)) return undefined;
  return (error as { cause: unknown }).cause;
}

/** HTTP que indica indisponibilidade temporária do provedor. */
function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

/**
 * Indica que a falha veio do provedor (5xx/408/429, `isRetryable` do
 * AI_APICallError ou mensagem de indisponibilidade), e não de validação de
 * conteúdo ou de requisição inválida (400/401/422). Percorre a cadeia
 * `err.cause` e, para AI_RetryError, o `lastError`/`errors` do SDK.
 */
export function isProviderUnavailableError(error: unknown): boolean {
  const visit = (value: unknown, depth: number): boolean => {
    if (value === undefined || value === null || depth > MAX_CAUSE_DEPTH) return false;

    const status = statusOf(value);
    if (status !== null) return isRetryableStatus(status);

    if (
      typeof value === "object" &&
      value !== null &&
      (value as { isRetryable?: unknown }).isRetryable === true
    ) {
      return true;
    }

    if (nameOf(value).includes("RetryError")) {
      const lastError = (value as { lastError?: unknown }).lastError;
      if (lastError !== undefined && visit(lastError, depth + 1)) return true;
      const errors = (value as { errors?: unknown }).errors;
      return (
        Array.isArray(errors) && errors.some((item) => visit(item, depth + 1))
      );
    }

    if (PROVIDER_UNAVAILABLE_MESSAGE.test(messageOf(value))) return true;

    return visit(causeOf(value), depth + 1);
  };

  return visit(error, 0);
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
