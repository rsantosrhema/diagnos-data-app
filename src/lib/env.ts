import "server-only";
import { z } from "zod";

const optionalModel = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

const defaultModel = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).default("deepseek/deepseek-v4.1-flash"),
);

const stageReasoningEffort = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.enum(["low", "medium", "high", "provider-default"]).optional(),
);

// Modelos de raciocínio gastam o orçamento de saída pensando; o analista
// devolve content vazio com finish_reason=length sem esforço baixo (N1).
// Vazio usa o default "low"; "provider-default" desliga o envio.
const analystReasoningEffort = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.enum(["low", "medium", "high", "provider-default"]).default("low"),
);

const EnvSchema = z
  .object({
    LLM_BASE_URL: z.string().url(),
    LLM_API_KEY: z.string().min(1),
    LLM_MODEL: defaultModel,
    LLM_PROFILE_MODEL: optionalModel,
    LLM_RESEARCH_MODEL: optionalModel,
    LLM_ANALYST_MODEL: optionalModel,
    LLM_WRITER_MODEL: optionalModel,
    LLM_JUDGE_MODEL: optionalModel,
    LLM_FALLBACK_MODEL: optionalModel,
    // Esforço de raciocínio por etapa (vazio = não envia e usa o padrão do provedor).
    LLM_PROFILE_REASONING_EFFORT: stageReasoningEffort,
    LLM_RESEARCH_REASONING_EFFORT: stageReasoningEffort,
    LLM_ANALYST_REASONING_EFFORT: analystReasoningEffort,
    LLM_WRITER_REASONING_EFFORT: stageReasoningEffort,
    LLM_JUDGE_REASONING_EFFORT: z
      .enum(["provider-default", "none", "minimal", "low", "medium", "high", "xhigh"])
      .default("high"),
    LLM_JUDGE_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
    LLM_JUDGE_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((v) => v === "true"),
    EXA_API_KEY: z.string().min(1),
  })
  .strict();

const AppSecretsSchema = z
  .object({
    INTERNAL_API_KEY: z.string().min(32, "INTERNAL_API_KEY deve ter 32+ caracteres"),
    CRON_SECRET: z.string().min(32).optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    RESEND_FROM_EMAIL: z.string().optional(),
    MANAGER_NOTIFICATION_EMAIL: z.string().email().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  })
  .strict();

export type Env = z.infer<typeof EnvSchema>;
export type AppSecrets = z.infer<typeof AppSecretsSchema>;
export type JudgeReasoningEffort = Env["LLM_JUDGE_REASONING_EFFORT"];
export type StageReasoningEffort = NonNullable<Env["LLM_ANALYST_REASONING_EFFORT"]>;

let cached: Env | null = null;
let cachedSecrets: AppSecrets | null = null;

const ENV_KEYS = [
  "LLM_BASE_URL",
  "LLM_API_KEY",
  "LLM_MODEL",
  "LLM_PROFILE_MODEL",
  "LLM_RESEARCH_MODEL",
  "LLM_ANALYST_MODEL",
  "LLM_WRITER_MODEL",
  "LLM_JUDGE_MODEL",
  "LLM_FALLBACK_MODEL",
  "LLM_PROFILE_REASONING_EFFORT",
  "LLM_RESEARCH_REASONING_EFFORT",
  "LLM_ANALYST_REASONING_EFFORT",
  "LLM_WRITER_REASONING_EFFORT",
  "LLM_JUDGE_REASONING_EFFORT",
  "LLM_JUDGE_MAX_RETRIES",
  "LLM_JUDGE_ENABLED",
  "EXA_API_KEY",
] as const;

const SECRET_KEYS = [
  "INTERNAL_API_KEY",
  "CRON_SECRET",
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "MANAGER_NOTIFICATION_EMAIL",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

export function resetEnvCacheForTests(): void {
  cached = null;
  cachedSecrets = null;
}

export function getEnv(): Env {
  if (cached) return cached;
  const subset: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) subset[key] = process.env[key];
  cached = EnvSchema.parse(subset);
  return cached;
}

/**
 * Validação fail-fast dos segredos do servidor. Uso opcional: chame em
 * rotas críticas ou num healthcheck para detectar config quebrada antes
 * de requisições reais. CRON_SECRET/RESEND_* são opcionais porque features
 * correspondentes podem estar desabilitadas.
 */
export function getSecrets(): AppSecrets {
  if (cachedSecrets) return cachedSecrets;
  const subset: Record<string, string | undefined> = {};
  for (const key of SECRET_KEYS) subset[key] = process.env[key];
  cachedSecrets = AppSecretsSchema.parse(subset);
  return cachedSecrets;
}
