import "server-only";
import type { Exa } from "exa-js";
import { stripControlChars } from "@/lib/agents/sanitize";
import { withDeadline } from "@/lib/agents/research-budget";
import { normalizeCompanySite } from "@/lib/validation/site-url";

export type SiteContent =
  | { status: "ok"; url: string; titulo: string | null; texto: string; caracteres: number }
  | { status: "vazio" | "indisponivel"; url: string };

type ContentsResult = {
  url?: string;
  title?: string | null;
  text?: string | null;
  subpages?: Array<{ title?: string | null; text?: string | null }>;
};

type ContentsResponse = {
  results?: ContentsResult[];
};

const MAX_TEXT_CHARS = 8000;
const MAX_TITLE_CHARS = 200;
const SEPARATOR = "\n---\n";

function cleanTitle(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const clean = stripControlChars(value).trim();
  if (!clean) return null;
  return clean.slice(0, MAX_TITLE_CHARS);
}

export async function fetchSiteContent(
  url: string,
  deps: { exa: Pick<Exa, "getContents">; timeoutMs?: number; signal?: AbortSignal },
): Promise<SiteContent> {
  const normalized = normalizeCompanySite(url);
  if (!normalized.ok) return { status: "indisponivel", url };
  if (deps.signal?.aborted) return { status: "indisponivel", url };

  try {
    const request = deps.exa.getContents([normalized.url], {
      text: { maxCharacters: 6000 },
      livecrawl: "fallback",
      livecrawlTimeout: 10000,
      subpages: 2,
      subpageTarget: ["sobre", "about", "produtos", "servicos"],
    });

    const response = (await withDeadline(
      request,
      deps.timeoutMs ?? 15000,
    )) as unknown as ContentsResponse;

    const results = response?.results ?? [];
    if (results.length === 0) return { status: "vazio", url };

    const first = results[0];
    const parts = [
      first.text ?? "",
      ...(first.subpages ?? []).map((subpage) => subpage.text ?? ""),
    ].map((part) => stripControlChars(part));

    const texto = parts.join(SEPARATOR).slice(0, MAX_TEXT_CHARS).trim();
    if (!texto) return { status: "vazio", url };

    return {
      status: "ok",
      url: normalized.url,
      titulo: cleanTitle(first.title),
      texto,
      caracteres: texto.length,
    };
  } catch {
    return { status: "indisponivel", url };
  }
}
