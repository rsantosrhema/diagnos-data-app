import "server-only";
import type { Exa, RegularSearchOptions } from "exa-js";
import { z } from "zod";
import { stripControlChars } from "@/lib/agents/sanitize";
import { withDeadline } from "@/lib/agents/research-budget";
import { siteHost } from "@/lib/validation/site-url";

export type CompanyWebSearchInput = {
  nome: string | null;
  site: string | null;
  cidade: string | null;
  estado: string | null;
  pais: string | null;
};

export type CompanyWebSearch =
  | { status: "ok"; resultados: number; texto: string; caracteres: number }
  | { status: "vazio" | "indisponivel"; resultados: 0; texto: ""; caracteres: 0 };

const exaSearchResultSchema = z.object({
  title: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
});

const exaSearchResponseSchema = z.object({
  results: z.array(exaSearchResultSchema).nullable().optional(),
});

type SearchResult = z.infer<typeof exaSearchResultSchema>;

const MAX_QUERY_CHARS = 200;
const MAX_RESULTS = 5;
const MAX_RESULT_TEXT_CHARS = 1200;
const MAX_TOTAL_CHARS = 6000;
const MAX_TITLE_CHARS = 200;
const MAX_URL_CHARS = 500;
const DEFAULT_TIMEOUT_MS = 10_000;
const SEPARATOR = "\n---\n";

function cutAtWord(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

function cleanPart(value: string | null | undefined, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = stripControlChars(value).replace(/"/g, " ").replace(/\s+/g, " ").trim();
  return clean ? cutAtWord(clean, max) : null;
}

function empty(status: "vazio" | "indisponivel"): CompanyWebSearch {
  return { status, resultados: 0, texto: "", caracteres: 0 };
}

export function buildCompanySearchQuery(input: CompanyWebSearchInput): string | null {
  const nome = cleanPart(input.nome, 120);
  const host = input.site ? siteHost(input.site) : null;
  if (!nome && !host) return null;

  const partes = [
    nome ? `"${nome}"` : null,
    host,
    cleanPart(input.cidade, 80),
    cleanPart(input.estado, 80),
  ].filter((parte): parte is string => Boolean(parte));

  return cutAtWord(partes.join(" "), MAX_QUERY_CHARS);
}

function formatResult(result: SearchResult): string | null {
  if (typeof result.url !== "string") return null;
  const url = stripControlChars(result.url).trim().slice(0, MAX_URL_CHARS);
  if (!url) return null;

  const titulo =
    typeof result.title === "string"
      ? stripControlChars(result.title).trim().slice(0, MAX_TITLE_CHARS)
      : "";
  const texto =
    typeof result.text === "string"
      ? stripControlChars(result.text).trim().slice(0, MAX_RESULT_TEXT_CHARS)
      : "";

  return [
    titulo ? `Título: ${titulo}` : null,
    `URL: ${url}`,
    texto ? `Texto: ${texto}` : null,
  ]
    .filter((linha): linha is string => Boolean(linha))
    .join("\n");
}

export async function fetchCompanyWebSearch(
  input: CompanyWebSearchInput,
  deps: {
    exa: Pick<Exa, "search">;
    timeoutMs?: number;
    signal?: AbortSignal;
  },
): Promise<CompanyWebSearch> {
  try {
    if (deps.signal?.aborted) return empty("indisponivel");

    const query = buildCompanySearchQuery(input);
    if (!query) return empty("vazio");

    const pais =
      typeof input.pais === "string" && /^[A-Za-z]{2}$/.test(input.pais.trim())
        ? input.pais.trim().toUpperCase()
        : null;

    const options: RegularSearchOptions = {
      type: "auto",
      category: "company",
      numResults: MAX_RESULTS,
      ...(pais ? { userLocation: pais } : {}),
      contents: { text: { maxCharacters: MAX_RESULT_TEXT_CHARS } },
    };

    const request = deps.exa.search(query, options);
    const response: unknown = await withDeadline(
      request,
      deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
    const parsed = exaSearchResponseSchema.safeParse(response);
    if (!parsed.success) return empty("indisponivel");

    const results = (parsed.data.results ?? []).slice(0, MAX_RESULTS);
    const formatted = results
      .map(formatResult)
      .filter((item): item is string => Boolean(item));

    if (formatted.length === 0) return empty("vazio");

    const texto = formatted.join(SEPARATOR).slice(0, MAX_TOTAL_CHARS).trim();
    if (!texto) return empty("vazio");

    return {
      status: "ok",
      resultados: formatted.length,
      texto,
      caracteres: texto.length,
    };
  } catch {
    return empty("indisponivel");
  }
}
