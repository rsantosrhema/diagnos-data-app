import { z } from "zod";
import { DIMENSION_IDS } from "../screener/contract";

const STEP_VALUES = new Set(["info", "commercial", "consent", ...DIMENSION_IDS]);

const stepSchema = z.string().refine((value) => STEP_VALUES.has(value), {
  message: "step inválido",
});

const indexSchema = z.number().int().min(0).max(12);

export const ANALYTICS_EVENTS = {
  landing_cta_click: z.object({}).strict(),
  lead_form_started: z.object({}).strict(),
  lead_form_error: z
    .object({
      status: z.union([z.literal(400), z.literal(409)]),
    })
    .strict(),
  wizard_step_viewed: z
    .object({
      step: stepSchema,
      index: indexSchema,
    })
    .strict(),
  wizard_step_completed: z
    .object({
      step: stepSchema,
      index: indexSchema,
      durationMs: z.number().int().min(0),
    })
    .strict(),
  wizard_draft_resumed: z
    .object({
      index: indexSchema,
    })
    .strict(),
  wizard_submit_error: z
    .object({
      status: z.number().int(),
    })
    .strict(),
  lead_created: z
    .object({
      pais: z.string().min(1),
    })
    .strict(),
  screener_submitted: z
    .object({
      faixa: z.string().min(1),
    })
    .strict(),
  report_generated: z.object({}).strict(),
  report_email_sent: z.object({}).strict(),
  report_opened: z.object({}).strict(),
} as const;

export type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS;

const EVENT_NAMES = new Set<string>(Object.keys(ANALYTICS_EVENTS));

export function sanitizeEventData(
  name: string,
  data: unknown,
): Record<string, string | number> | undefined {
  if (!EVENT_NAMES.has(name)) return undefined;

  const schema = ANALYTICS_EVENTS[
    name as AnalyticsEventName
  ] as z.ZodObject<z.ZodRawShape>;
  const source =
    typeof data === "object" && data !== null && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};

  const filtered: Record<string, unknown> = {};
  for (const key of Object.keys(schema.shape)) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      filtered[key] = source[key];
    }
  }

  const parsed = schema.safeParse(filtered);
  if (!parsed.success) return undefined;

  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (typeof value === "string" || typeof value === "number") {
      clean[key] = value;
    }
  }
  return clean;
}
