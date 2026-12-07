import type { AgentPayload } from "@/lib/screener/agent-payload";
import { sanitizeUntrusted } from "./sanitize";
import { QUERY_TEMPLATES } from "./research-query-templates";
import { resolveResearchLocale, type ResearchLocale } from "./research-locale";
import type { Exa } from "exa-js";
import type {
  MarketResearch,
  ResearchResult,
  ResearchSection,
} from "./types";

type SectionKey = ResearchSection["key"];

function sanitizeLocationPart(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  // sanitizeUntrusted keeps LF/TAB; collapsing whitespace keeps the query on a single line.
  const sanitized = sanitizeUntrusted(value, 80).replace(/\s+/g, " ").trim();
  return sanitized.length > 0 ? sanitized : null;
}

function buildQueries(
  payload: AgentPayload,
  locale: ResearchLocale,
): { key: SectionKey; query: string }[] {
  const { segmento, faturamento, funcionarios, nome, cidade, estado } =
    payload.empresa;

  if (!locale.isBrasil) {
    const template = QUERY_TEMPLATES[locale.idiomaBusca];
    const pais = sanitizeLocationPart(locale.paisNomeBusca) ?? locale.paisNomeBusca;
    const cidadeSanitizada = sanitizeLocationPart(cidade);
    const foreignQueries: { key: SectionKey; query: string }[] = [
      { key: "segmento", query: template.segmento(segmento, pais) },
      { key: "faturamento", query: template.faturamento(faturamento, pais) },
      { key: "porte", query: template.porte(funcionarios, pais) },
    ];

    if (nome) {
      foreignQueries.push({
        key: "concorrentes",
        query: template.concorrentes({
          nome: sanitizeLocationPart(nome) ?? nome,
          cidade: cidadeSanitizada,
          pais,
        }),
      });
    }

    return foreignQueries;
  }

  const queries: { key: SectionKey; query: string }[] = [
    {
      key: "segmento",
      query: `Problemas de maturidade de dados no segmento ${segmento ?? "de mercado"} — data maturity challenges in the ${segmento ?? "market"} segment`,
    },
    {
      key: "faturamento",
      query: faturamento
        ? `Desafios de gestão de dados para empresas com faturamento ${faturamento} — data management challenges for companies with revenue ${faturamento}`
        : `Desafios de gestão de dados para empresas por faixa de faturamento — data management challenges for companies by revenue range`,
    },
    {
      key: "porte",
      query: funcionarios
        ? `Problemas de dados em empresas de ${funcionarios} funcionários — data problems in companies with ${funcionarios} employees`
        : `Problemas de dados em empresas por porte de funcionários — data problems in companies by employee headcount`,
    },
  ];

  if (nome) {
    const cidadeSanitizada = sanitizeLocationPart(cidade);
    const estadoSanitizado = sanitizeLocationPart(estado);
    queries.push({
      key: "concorrentes",
      query:
        cidadeSanitizada && estadoSanitizado
          ? `${nome} concorrentes em ${cidadeSanitizada} ${estadoSanitizado} análise de dados — ${nome} competitors in ${cidadeSanitizada}, ${estadoSanitizado}, Brazil data analytics`
          : `${nome} concorrentes análise de dados — ${nome} competitors data analytics`,
    });
  }

  return queries;
}

function mapResult(result: {
  title: string | null;
  url: string;
  highlights?: string[];
}): ResearchResult {
  return {
    title: sanitizeUntrusted(result.title ?? "", 200),
    url: result.url,
    snippet: sanitizeUntrusted(result.highlights?.join(" ") ?? "", 400),
  };
}

function buildSection(
  key: SectionKey,
  query: string,
  status: "ok" | "erro",
  results: ResearchResult[],
  error?: string,
): ResearchSection {
  return { key, query, results, status, ...(error ? { error } : {}) };
}

export function createResearcherAgent({ exa }: { exa: Pick<Exa, "search"> }) {
  return {
    async run(payload: AgentPayload): Promise<MarketResearch> {
      const locale = resolveResearchLocale(payload);
      const queries = buildQueries(payload, locale);

      const settled = await Promise.allSettled(
        queries.map(({ query }) =>
          exa.search(query, {
            type: "auto",
            numResults: 5,
            contents: { highlights: true },
            userLocation: locale.pais,
          }),
        ),
      );

      const sections: ResearchSection[] = queries.map(({ key, query }, index) => {
        const outcome = settled[index];
        if (outcome.status === "rejected") {
          const reason =
            outcome.reason instanceof Error
              ? outcome.reason.message
              : typeof outcome.reason === "string"
                ? outcome.reason
                : "erro desconhecido";
          return buildSection(key, query, "erro", [], sanitizeUntrusted(reason, 200));
        }
        const results = outcome.value.results.map(mapResult);
        return buildSection(key, query, "ok", results);
      });

      const sources = [
        ...new Set(sections.flatMap((s) => s.results.map((r) => r.url))),
      ];

      return {
        empresa: { ...payload.empresa },
        sections,
        sources,
        locale: {
          pais: locale.pais,
          idioma: locale.idioma,
          idiomaBusca: locale.idiomaBusca,
        },
      };
    },
  };
}
