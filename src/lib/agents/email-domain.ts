export const GENERIC_EMAIL_PROVIDERS: ReadonlySet<string> = new Set([
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "live.com",
  "msn.com",
  "bol.com.br",
  "uol.com.br",
  "terra.com.br",
  "ig.com.br",
  "protonmail.com",
  "proton.me",
  "aol.com",
  "gmx.com",
  "zoho.com",
  "yandex.com",
]);

export function extractEmailDomain(email: string): string | null {
  if (typeof email !== "string") return null;
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at < 0) return null;

  const domain = trimmed.slice(at + 1).replace(/\.+$/, "");
  if (!domain || !domain.includes(".")) return null;
  if (domain.startsWith(".") || domain.endsWith(".")) return null;

  return domain;
}

export function isGenericEmailProvider(domain: string): boolean {
  if (typeof domain !== "string") return false;
  return GENERIC_EMAIL_PROVIDERS.has(domain.trim().toLowerCase());
}

export function corporateEmailDomain(email: string): string | null {
  const domain = extractEmailDomain(email);
  if (!domain || isGenericEmailProvider(domain)) return null;
  return domain;
}
