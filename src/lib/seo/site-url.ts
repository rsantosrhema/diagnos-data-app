import { z } from "zod";

const PRODUCTION_SITE_URL = "https://diagnosdata.rhemadata.com";

const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => /^https?:\/\//i.test(value));

// Origem pública para robots, sitemap e canonical. Sem env válida, aponta para produção
// para que um build local nunca publique canonical em localhost.
export function getSiteUrl(
  env: Partial<Record<string, string | undefined>> = { NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL },
): string {
  const parsed = httpUrlSchema.safeParse(env.NEXT_PUBLIC_APP_URL ?? "");
  if (!parsed.success) return PRODUCTION_SITE_URL;
  return parsed.data.replace(/\/+$/, "");
}
