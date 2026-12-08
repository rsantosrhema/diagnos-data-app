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

const PROVIDER_FAILURE_NAMES = new Set(["LlmProviderFailureError", "LlmEmptyOutputError"]);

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
}

const DEFAULT_ATTEMPTS = 3;
const MAX_ISSUES_IN_FEEDBACK = 8;

export function extractJson(text: string): unknown {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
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
  let feedback = "";
  let lastError = "erro desconhecido";

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const { text, finishReason } = await generate({
      model: opts.llm,
      system: opts.system,
      prompt: feedback ? `${opts.prompt}\n\n${feedback}` : opts.prompt,
      maxOutputTokens: opts.maxOutputTokens,
      ...(opts.reasoning !== undefined ? { reasoning: opts.reasoning } : {}),
      ...(opts.abortSignal !== undefined ? { abortSignal: opts.abortSignal } : {}),
    });

    // Saída vazia (inclusive com finish=length): repetir no mesmo modelo não
    // resolve — o erro sobe e o worker troca para o fallback na hora.
    if (text.trim() === "") throw new LlmEmptyOutputError(finishReason);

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
}
