import "server-only";
import type { AnalyticsEmitter, ServerEventName } from "./server";

export function fireAnalytics(
  analytics: AnalyticsEmitter,
  name: ServerEventName,
  input: { leadId: string; data?: object },
): void {
  try {
    void Promise.resolve(analytics.emit(name, input)).catch(() => {});
  } catch {
    // Falha do analytics nunca pode alterar o fluxo chamador.
  }
}
