export const BEFORE_SEND_SOURCE = [
  "window.diagnosAnalyticsBeforeSend = function (type, payload) {",
  "  try {",
  '    if (!payload || typeof payload !== "object") return false;',
  '    if (typeof payload.url !== "string" || payload.url.length === 0) return false;',
  "    var url = payload.url;",
  '    var path = new URL(url, "http://localhost").pathname;',
  '    if (path.indexOf("/admin") === 0 || path.indexOf("/api") === 0 || path.indexOf("/r/") === 0) return false;',
  '    var optout = localStorage.getItem("diagnos.analytics.optout");',
  "    if (optout) return false;",
  "    return payload;",
  "  } catch (e) {",
  "    return false;",
  "  }",
  "};",
].join("\n");

type BeforeSendPayload = { url?: string };
type BeforeSend = (type: string, payload: BeforeSendPayload) => unknown;
type BeforeSendFactory = (
  win: Record<string, unknown>,
  storage: Pick<Storage, "getItem">,
) => BeforeSend;

export function createBeforeSend(
  storage: Pick<Storage, "getItem">,
): BeforeSend {
  const factory = new Function(
    "window",
    "localStorage",
    `${BEFORE_SEND_SOURCE}; return window.diagnosAnalyticsBeforeSend;`,
  ) as BeforeSendFactory;
  return factory({}, storage);
}
