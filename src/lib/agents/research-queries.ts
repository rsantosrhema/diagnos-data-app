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

// O perfil confirmado pelo gerente é a autoridade sobre o modelo de negócio,
// mesmo com identidade insuficiente ou divergente: as buscas de mercado e de
// concorrentes nascem dele, nunca do segmento genérico + cidade (defeito B4).
export function profileForMarket(payload: AgentPayload): AgentBusinessProfile | null {
  return payload.perfil_negocio ?? null;
}

// Identidade forte permite atribuir fatos à empresa (eixo (e)) e usar o nome
// dela nas queries; com identidade fraca o perfil só ancora o mercado.
export function identityConfirmed(payload: AgentPayload): boolean {
  const status = payload.perfil_negocio?.identidade.status;
  return status === "confirmada" || status === "provavel";
}

export function usableProfile(payload: AgentPayload): AgentBusinessProfile | null {
  return identityConfirmed(payload) ? profileForMarket(payload) : null;
}

// `AgentBusinessProfile` não carrega `fontes.site.status`. A geração marca a
// identidade como `insuficiente` quando nem CNPJ nem site trouxeram conteúdo, e
// a fonte coerente "site" indica que o conteúdo foi lido: juntas, são o sinal
// disponível de que vale a pena usar o site como semente do findSimilar.
export function siteContentRead(perfil: AgentBusinessProfile | null): boolean {
  if (!perfil?.site) return false;
  const { status, fontes_coerentes } = perfil.identidade;
  return (
    status === "confirmada" || status === "provavel" || fontes_coerentes.includes("site")
  );
}

function segmentLabel(segmento: string | null): string {
  // Rótulo neutro: "mercado" aqui geraria "mercado de mercado" no template.
  if (!segmento || segmento === "Outro") return "diversos setores";
  return sanitizeQueryPart(segmento) ?? "diversos setores";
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
  const perfil = profileForMarket(payload);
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

export function buildProfileCompetitorsQuery(
  payload: AgentPayload,
  locale: ResearchLocale,
): string | null {
  const perfil = profileForMarket(payload);
  if (!perfil) return null;

  const dados = perfil.perfil;
  const tipo = sanitizeQueryPart(dados.tipos_concorrente[0], 120);
  const publico = sanitizeQueryPart(dados.clientes_alvo, 80);
  if (!tipo || !publico) return null;

  const oferta = dados.o_que_vende
    .slice(0, 2)
    .map((item) => sanitizeQueryPart(item, 60))
    .filter((item): item is string => Boolean(item));
  const regiao =
    sanitizeQueryPart(payload.empresa.estado_nome ?? null, 80) ??
    sanitizeQueryPart(payload.empresa.estado ?? null, 20);

  const template = QUERY_TEMPLATES[locale.idiomaBusca];
  return clampQuery(
    template.concorrentesPerfil({
      tipo,
      oferta: oferta.length > 0 ? oferta : [tipo],
      publico,
      regiao,
      pais: paisDeBusca(locale),
    }),
  );
}
