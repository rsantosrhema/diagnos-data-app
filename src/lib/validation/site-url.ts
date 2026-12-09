export type SiteUrlResult =
  | { ok: true; url: string; host: string }
  | { ok: false; reason: "vazio" | "formato" | "protocolo" | "host" | "tamanho" };

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const INTERNAL_SUFFIXES = /\.(local|internal|localhost)$/;

function isPublicHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  // IPv6 chega entre colchetes e com ":"; nunca é site público de empresa.
  if (host.includes(":") || host.startsWith("[")) return false;
  if (IPV4_RE.test(host)) return false;
  if (host === "localhost" || INTERNAL_SUFFIXES.test(host)) return false;
  if (!host.includes(".")) return false;
  const labels = host.split(".");
  if (labels.some((label) => label.length === 0)) return false;
  // O TLD precisa ser alfabético (mínimo 2 letras): recusa "empresa.c0m" e "empresa.1".
  return /^[a-z]{2,}$/.test(labels[labels.length - 1]);
}

export function normalizeCompanySite(input: string): SiteUrlResult {
  const raw = input.trim();
  if (!raw) return { ok: false, reason: "vazio" };

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, reason: "formato" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { ok: false, reason: "protocolo" };
  if (parsed.username || parsed.password) return { ok: false, reason: "host" };

  const host = parsed.hostname.toLowerCase();
  if (!isPublicHostname(host)) return { ok: false, reason: "host" };

  const path = parsed.pathname.replace(/\/+$/, "");
  const url = `https://${host}${path}`;
  if (url.length > 300) return { ok: false, reason: "tamanho" };

  return { ok: true, url, host };
}

export function siteHost(url: string): string | null {
  const result = normalizeCompanySite(url);
  if (!result.ok) return null;
  return result.host.replace(/^www\./, "");
}
