import "server-only";
import { getAnalyticsConfig, type AnalyticsConfig } from "./config";
import { sanitizeEventData } from "./events";

export type ServerEventName =
  | "lead_created"
  | "screener_submitted"
  | "report_generated"
  | "report_email_sent"
  | "report_opened";

export interface AnalyticsEmitter {
  emit(
    name: ServerEventName,
    input: { leadId: string; data?: object },
  ): Promise<void>;
}

export interface CreateAnalyticsEmitterDeps {
  fetch?: typeof fetch;
  config?: () => AnalyticsConfig;
  timeoutMs?: number;
  warn?: (msg: string) => void;
}

const FAILURE_WARNING = "[analytics] envio falhou";
const DEFAULT_TIMEOUT_MS = 2000;

export function createAnalyticsEmitter(
  deps: CreateAnalyticsEmitterDeps = {},
): AnalyticsEmitter {
  const readConfig = deps.config ?? (() => getAnalyticsConfig());
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const warn = deps.warn ?? ((message: string) => console.warn(message));

  function warnFailure(): void {
    try {
      warn(FAILURE_WARNING);
    } catch {
      // O emissor nunca pode derrubar o fluxo chamador.
    }
  }

  async function emit(
    name: ServerEventName,
    input: { leadId: string; data?: object },
  ): Promise<void> {
    try {
      const config = readConfig();
      if (!config.server) return;

      const sanitized = sanitizeEventData(name, input.data ?? {});
      if (sanitized === undefined) return;

      const fetchImpl = deps.fetch ?? globalThis.fetch;
      const body = JSON.stringify({
        type: "event",
        payload: {
          website: config.server.websiteId,
          hostname: config.server.hostname,
          url: `/_server/${name}`,
          name,
          id: input.leadId,
          data: sanitized,
        },
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(config.server.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "DiagnosServer/1.0",
          },
          body,
          signal: controller.signal,
        });
        if (!response.ok) warnFailure();
      } finally {
        clearTimeout(timer);
      }
    } catch {
      warnFailure();
    }
  }

  return { emit };
}

export const analyticsEmitter: AnalyticsEmitter = createAnalyticsEmitter();
