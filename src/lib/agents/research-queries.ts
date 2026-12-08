import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { AgentBusinessProfile } from "@/lib/business-profile/schema";
import { sanitizeUntrusted } from "./sanitize";
import { QUERY_TEMPLATES } from "./research-query-templates";
import type { ResearchLocale } from "./research-locale";

const MAX_QUERY_CHARS = 200;

export type MarketQueryKey = "mercado" | "uso_dados" | "indicadores";

export function sanitizeQueryPart(value: string | null | undefined, max = 80): string | null {
  if (typeof value !== "string") return null;
  // sanitizeUntrusted keeps LF/TAB; collapsing whitespace keeps the query on a
  // single line and aspas soltas não quebram o trecho entre aspas da identidade.
  const sanitized = sanitizeUntrusted(value, max)
    .replace(/"/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return sanitized.length > 0 ? sanitized : null;
}

export function usableProfile(payload: AgentPayload): AgentBusinessProfile | null {
  const perfil = payload.perfil_negocio;
  if (!perfil) return null;
  const status = perfil.identidade.status;
  return status === "confirmada" || status === "provavel" ? perfil : null;
}

function segmentLabel(segmento: string | null): string {
  if (!segmento || segmento === "Outro") return "mercado";
  return sanitizeQueryPart(segmento) ?? "mercado";
}

function clampQuery(query: string): string {
  if (query.length <= MAX_QUERY_CHARS) return query;
  const cut = query.slice(0, MAX_QUERY_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

function paisDeBusca(locale: ResearchLocale): string {
  return sanitizeQueryPart(locale.paisNomeBusca, 80) ?? locale.paisNomeBusca;
}

function listarTermos(palavras: string[]): string | null {
  const itens = palavras
    .slice(0, 2)
    .map((palavra) => sanitizeQueryPart(palavra, 60))
    .filter((palavra): palavra is string => Boolean(palavra));
  return itens.length > 0 ? itens.join(", ") : null;
}

export function buildMarketQueries(
  payload: AgentPayload,
  locale: ResearchLocale,
  ano: number,
): { key: MarketQueryKey; query: string }[] {
  const perfil = usableProfile(payload);
  const template = QUERY_TEMPLATES[locale.idiomaBusca];
  const pais = paisDeBusca(locale);
  const assunto =
    (perfil ? sanitizeQueryPart(perfil.perfil.modelo_negocio_detalhe, 120) : null) ??
    segmentLabel(payload.empresa.segmento);
  const publico = perfil ? sanitizeQueryPart(perfil.perfil.clientes_alvo, 80) : null;
  const termos = perfil ? listarTermos(perfil.perfil.palavras_chave_mercado) : null;

  return [
    { key: "mercado", query: clampQuery(template.mercado(assunto, pais, ano)) },
    { key: "uso_dados", query: clampQuery(template.usoDados(assunto, termos)) },
    { key: "indicadores", query: clampQuery(template.indicadores(assunto, publico)) },
  ];
}
