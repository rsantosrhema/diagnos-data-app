import type { AgentPayload } from "@/lib/screener/agent-payload";
import { sanitizeUntrusted } from "./sanitize";
import type { Exa } from "exa-js";
import type {
  MarketResearch,
  ResearchFeedback,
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

function buildQueries(payload: AgentPayload): { key: SectionKey; query: string }[] {
  const { segmento, faturamento, funcionarios, nome, cidade, estado } =
    payload.empresa;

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

function applyFeedback(
  queries: { key: SectionKey; query: string }[],
  feedback: ResearchFeedback | undefined,
): { key: SectionKey; query: string }[] {
  if (!feedback) return queries;

  const porKey = new Map<SectionKey, string>();
  for (const sugestao of feedback.queries_sugeridas) {
    if (!porKey.has(sugestao.key)) porKey.set(sugestao.key, sugestao.query);
  }

  return queries.map((item) =>
    porKey.has(item.key) ? { key: item.key, query: porKey.get(item.key)! } : item,
  );
}

export function createResearcherAgent({ exa }: { exa: Pick<Exa, "search"> }) {
  return {
    async run(
      payload: AgentPayload,
      options?: { feedback?: ResearchFeedback },
    ): Promise<MarketResearch> {
      const feedback = options?.feedback;
      const queries = applyFeedback(buildQueries(payload), feedback);
      const descartar = new Set(feedback?.descartar_fontes ?? []);

      const settled = await Promise.allSettled(
        queries.map(({ query }) =>
          exa.search(query, {
            type: "auto",
            numResults: 5,
            contents: { highlights: true },
          }),        ),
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
        const results = outcome.value.results
          .map(mapResult)
          .filter((result) => !descartar.has(result.url));
        return buildSection(key, query, "ok", results);
      });

      const sources = [
        ...new Set(sections.flatMap((s) => s.results.map((r) => r.url))),
      ];

      return {
        empresa: { ...payload.empresa },
        sections,
        sources,
      };
    },
  };
}
