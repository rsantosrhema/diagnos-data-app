import { generateText } from "ai";
import type { LanguageModel } from "ai";
import type { ZodType, ZodTypeDef } from "zod";
import type { JudgeReasoningEffort } from "@/lib/env";

export class LlmJsonError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "LlmJsonError";
  }
}

/**
 * Falha do provedor que não melhora repetindo no mesmo modelo: o worker deve
 * trocar imediatamente para o modelo de fallback (ver `isProviderUnavailableError`).
 */
export class LlmProviderFailureError extends LlmJsonError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "LlmProviderFailureError";
  }
}

/** Modelo de raciocínio gastou todo o orçamento de saída e devolveu content vazio. */
export class LlmEmptyOutputError extends LlmProviderFailureError {
  constructor(finishReason: string) {
    super(
      finishReason === "length"
        ? "O modelo gastou o orçamento de saída em raciocínio e devolveu saída vazia (finish=length)"
        : "O modelo devolveu saída vazia",
    );
    this.name = "LlmEmptyOutputError";
  }
}

/** A tentativa primária excedeu o teto de tempo; o worker deve usar o fallback. */
export class LlmTimeoutError extends LlmProviderFailureError {
  constructor(timeoutMs: number, options?: ErrorOptions) {
    super(`O modelo não respondeu em ${timeoutMs} ms`, options);
    this.name = "LlmTimeoutError";
  }
}

const PROVIDER_FAILURE_NAMES = new Set([
  "LlmProviderFailureError",
  "LlmEmptyOutputError",
  "LlmTimeoutError",
]);

export function isLlmProviderFailureError(error: unknown): boolean {
  if (error instanceof LlmProviderFailureError) return true;
  if (typeof error !== "object" || error === null || !("name" in error)) return false;
  return PROVIDER_FAILURE_NAMES.has(String((error as { name: unknown }).name));
}

export type GenerateTextFn = (options: {
  model: LanguageModel;
  system?: string;
  prompt: string;
  maxOutputTokens: number;
  reasoning?: JudgeReasoningEffort;
  abortSignal?: AbortSignal;
}) => Promise<{ text: string; finishReason: string }>;

export interface GenerateValidatedJsonOptions<T> {
  llm: LanguageModel;
  system?: string;
  prompt: string;
  schema: ZodType<T, ZodTypeDef, unknown>;
  maxOutputTokens: number;
  attempts?: number;
  normalize?: (raw: unknown) => unknown;
  generate?: GenerateTextFn;
  reasoning?: JudgeReasoningEffort;
  abortSignal?: AbortSignal;
  /** Teto de tempo de toda a chamada (todas as tentativas) antes do fallback. */
  timeoutMs?: number;
}

const DEFAULT_ATTEMPTS = 3;
const MAX_ISSUES_IN_FEEDBACK = 8;

type TimeoutHandle = {
  signal?: AbortSignal;
  didTimeout: () => boolean;
  clear: () => void;
};

function createTimeout(timeoutMs: number | undefined, external?: AbortSignal): TimeoutHandle {
  if (timeoutMs === undefined || timeoutMs <= 0) {
    return { signal: external, didTimeout: () => false, clear: () => {} };
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  (timer as { unref?: () => void }).unref?.();

  return {
    signal: external ? AbortSignal.any([external, controller.signal]) : controller.signal,
    didTimeout: () => timedOut,
    clear: () => clearTimeout(timer),
  };
}

export function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function extractJson(text: string): unknown {
  const cleaned = stripThinking(text);
  if (!cleaned) throw new LlmJsonError("Resposta vazia do LLM");

  const candidates = [cleaned];
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) candidates.push(fenced[1].trim());
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) candidates.push(cleaned.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      /* tenta o próximo candidato */
    }
  }
  throw new LlmJsonError("Resposta do LLM não contém JSON válido");
}

// Modelos de raciocínio às vezes estouram o limite de tokens ou devolvem um
// campo fora do schema; uma nova tentativa com o erro explícito costuma corrigir.
export async function generateValidatedJson<T>(opts: GenerateValidatedJsonOptions<T>): Promise<T> {
  const generate = opts.generate ?? (generateText as unknown as GenerateTextFn);
  const attempts = opts.attempts ?? DEFAULT_ATTEMPTS;
  const timeout = createTimeout(opts.timeoutMs, opts.abortSignal);
  let feedback = "";
  let lastError = "erro desconhecido";

  try {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      let response: { text: string; finishReason: string };
      try {
        response = await generate({
          model: opts.llm,
          system: opts.system,
          prompt: feedback ? `${opts.prompt}\n\n${feedback}` : opts.prompt,
          maxOutputTokens: opts.maxOutputTokens,
          ...(opts.reasoning !== undefined ? { reasoning: opts.reasoning } : {}),
          ...(timeout.signal !== undefined ? { abortSignal: timeout.signal } : {}),
        });
      } catch (err) {
        if (timeout.didTimeout()) {
          throw new LlmTimeoutError(opts.timeoutMs ?? 0, { cause: err });
        }
        throw err;
      }

      const { text, finishReason } = response;

      // Saída vazia (inclusive só com <think> ou com finish=length): repetir no mesmo modelo não
      // resolve — o erro sobe e o worker troca para o fallback na hora.
      if (stripThinking(text) === "") throw new LlmEmptyOutputError(finishReason);

      if (finishReason === "length") {
        lastError = "Resposta do LLM foi cortada por limite de tokens";
        feedback =
          "ATENÇÃO: sua resposta anterior foi cortada por excesso de tamanho. Seja mais conciso (frases curtas) e devolva o JSON completo.";
        continue;
      }

      let raw: unknown;
      try {
        raw = extractJson(text);
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Resposta do LLM não contém JSON válido";
        feedback =
          "ATENÇÃO: sua resposta anterior não era um JSON válido. Responda SOMENTE com o objeto JSON, sem texto ou markdown.";
        continue;
      }

      const parsed = opts.schema.safeParse(opts.normalize ? opts.normalize(raw) : raw);
      if (parsed.success) return parsed.data;

      const issues = parsed.error.issues
        .slice(0, MAX_ISSUES_IN_FEEDBACK)
        .map((i) => `- ${i.path.join(".") || "(raiz)"}: ${i.message}`)
        .join("\n");
      lastError = "Resposta do LLM não validou o schema esperado";
      feedback = `ATENÇÃO: sua resposta anterior não seguiu o schema. Corrija estes campos e devolva o JSON completo:\n${issues}`;
    }

    throw new LlmJsonError(`${lastError} (após ${attempts} tentativas)`);
  } finally {
    timeout.clear();
  }
}
