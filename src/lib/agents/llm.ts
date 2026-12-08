import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { wrapLanguageModel } from "ai";
import { getEnv } from "@/lib/env";
import { isLlmProviderFailureError } from "./llm-json";
import type { LanguageModel, LanguageModelMiddleware } from "ai";
import type { Env, JudgeReasoningEffort, StageReasoningEffort } from "@/lib/env";

export type LlmStage = "profile" | "research" | "analyst" | "writer" | "commercial" | "judge";

/** Nome do provider OpenAI-compatible; é também a chave de `providerOptions`. */
export const LLM_PROVIDER_NAME = "llm";

const STAGE_ENV: Record<LlmStage, keyof Env | null> = {
  profile: "LLM_PROFILE_MODEL",
  research: "LLM_RESEARCH_MODEL",
  analyst: "LLM_ANALYST_MODEL",
  writer: "LLM_WRITER_MODEL",
  judge: "LLM_JUDGE_MODEL",
  commercial: null,
};

const STAGE_EFFORT_ENV: Record<LlmStage, keyof Env | null> = {
  profile: "LLM_PROFILE_REASONING_EFFORT",
  research: "LLM_RESEARCH_REASONING_EFFORT",
  analyst: "LLM_ANALYST_REASONING_EFFORT",
  writer: "LLM_WRITER_REASONING_EFFORT",
  judge: "LLM_JUDGE_REASONING_EFFORT",
  commercial: null,
};

function createProvider(env: ReturnType<typeof getEnv>) {
  return createOpenAICompatible({
    name: LLM_PROVIDER_NAME,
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

/**
 * Esforço de raciocínio configurado para a etapa. `undefined` (e
 * `provider-default`) significa não enviar `reasoning_effort` ao provedor.
 * O juiz reaproveita `LLM_JUDGE_REASONING_EFFORT`; as demais etapas têm a
 * própria variável e o analista usa `low` por padrão.
 */
export function getStageReasoningEffort(
  stage: LlmStage,
): StageReasoningEffort | JudgeReasoningEffort | undefined {
  const key = STAGE_EFFORT_ENV[stage];
  if (!key) return undefined;
  const value = getEnv()[key];
  if (typeof value !== "string" || value.length === 0) return undefined;
  if (value === "provider-default") return undefined;
  return value as StageReasoningEffort | JudgeReasoningEffort;
}

// O esforço viaja nas providerOptions da chamada (chave do provider "llm"),
// que o @ai-sdk/openai-compatible mapeia para `reasoning_effort` no corpo.
function withReasoningEffort(model: LanguageModel, stage: LlmStage): LanguageModel {
  const effort = getStageReasoningEffort(stage);
  if (!effort || typeof model === "string") return model;

  const middleware: LanguageModelMiddleware = {
    transformParams: async ({ params }) => {
      const providerOptions = (params.providerOptions ?? {}) as Record<
        string,
        Record<string, unknown>
      >;
      return {
        ...params,
        providerOptions: {
          ...providerOptions,
          [LLM_PROVIDER_NAME]: {
            ...providerOptions[LLM_PROVIDER_NAME],
            reasoningEffort: effort,
          },
        },
      };
    },
  };

  return wrapLanguageModel({ model, middleware });
}

export function getStageLlmModel(stage: LlmStage): LanguageModel {
  return withReasoningEffort(createProvider(getEnv())(getStageModelId(stage)), stage);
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

/** Fallback da etapa mantém o mesmo esforço de raciocínio configurado nela. */
export function getFallbackLlmModel(stage?: LlmStage): LanguageModel {
  const model = createProvider(getEnv())(getFallbackModelId());
  return stage ? withReasoningEffort(model, stage) : model;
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
 * AI_APICallError, mensagem de indisponibilidade ou saída vazia/tempo esgotado
 * do modelo), e não de validação de conteúdo ou de requisição inválida
 * (400/401/422). Percorre a cadeia `err.cause` e, para AI_RetryError, o
 * `lastError`/`errors` do SDK.
 */
export function isProviderUnavailableError(error: unknown): boolean {
  const visit = (value: unknown, depth: number): boolean => {
    if (value === undefined || value === null || depth > MAX_CAUSE_DEPTH) return false;

    if (isLlmProviderFailureError(value)) return true;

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

/**
 * Executa uma etapa com o modelo configurado e, se o provedor cair
 * (AI_APICallError, 5xx, "temporarily unavailable", saída vazia ou tempo
 * esgotado) depois das tentativas do SDK, repete uma vez com
 * LLM_FALLBACK_MODEL antes de falhar o job. `attempt.fallback` identifica a
 * repetição para a etapa tratá-la de forma própria (o analista roda o fallback
 * sem o teto de tempo). O log leva apenas etapa e IDs de modelo.
 */
export async function runStageWithFallback<T>(
  stage: LlmStage,
  run: (llm: LanguageModel, attempt: { fallback: boolean }) => Promise<T>,
): Promise<T> {
  const primaryId = getStageModelId(stage);
  try {
    return await run(getStageLlmModel(stage), { fallback: false });
  } catch (err) {
    if (!isProviderUnavailableError(err)) throw err;
    const fallbackId = getFallbackModelId();
    if (fallbackId === primaryId) throw err;
    console.info(
      `[analysis-worker] fallback de modelo: ${stage} ${primaryId} -> ${fallbackId}`,
    );
    return run(getFallbackLlmModel(stage), { fallback: true });
  }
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
