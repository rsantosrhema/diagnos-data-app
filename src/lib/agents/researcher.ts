import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { Exa, RegularSearchOptions } from "exa-js";
import type { LanguageModel } from "ai";
import { sanitizeUntrusted } from "./sanitize";
import type {
  IdentidadeStatus,
  MarketResearch,
  ResearchResult,
  ResearchSection,
} from "./types";
import {
  decideIdentity,
  resolveDomainUse,
  type IdentityCandidate,
  type IdentityContext,
} from "./identity";
import { isGenericEmailProvider } from "./email-domain";
import {
  DEFAULT_RESEARCH_LIMITS,
  createResearchBudget,
  type ResearchLimits,
} from "./research-budget";
import { collectSources } from "./citations";
import { loadSegmentSkill } from "./segment-skills";
import { resolveResearchLocale, type ResearchLocale } from "./research-locale";
import type { GenerateFn } from "./research-planner";

type SectionKey = ResearchSection["key"];

type ExaResult = {
  title?: string | null;
  url: string;
  text?: string | null;
  highlights?: string[] | null;
};

type SearchOutcome =
  | { ok: true; results: ExaResult[] }
  | { ok: false; error: string };

export type ResearcherDeps = {
  exa: Pick<Exa, "search">;
  llm?: LanguageModel;
  generate?: GenerateFn;
  resolveLocale?: (payload: AgentPayload) => ResearchLocale;
  loadSkill?: () => { metodologia: string; conteudo: string };
  loadSegmentSkill?: (segmento: string) => string;
  limits?: Partial<ResearchLimits>;
  now?: () => number;
  log?: (line: string) => void;
};

export type ResearcherRunOptions = { feedback?: unknown };

function sanitizeQueryPart(value: string | null | undefined, max = 80): string | null {
  if (typeof value !== "string") return null;
  // sanitizeUntrusted keeps LF/TAB; collapsing whitespace keeps the query on a single line.
  const sanitized = sanitizeUntrusted(value, max).replace(/\s+/g, " ").trim();
  return sanitized.length > 0 ? sanitized : null;
}

function segmentLabel(segmento: string | null): string {
  if (!segmento || segmento === "Outro") return "mercado";
  return segmento;
}

function locationLabel(payload: AgentPayload, locale: ResearchLocale): string {
  const partes = [
    sanitizeQueryPart(payload.empresa.cidade),
    sanitizeQueryPart(payload.empresa.estado),
    locale.paisNome,
  ].filter((parte): parte is string => Boolean(parte));

  return partes.join(", ");
}

export function buildBaselineQueries(payload: AgentPayload): {
  key: "segmento" | "faturamento" | "porte";
  query: string;
}[] {
  const { segmento, faturamento, funcionarios } = payload.empresa;

  return [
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
}

export function buildIdentityQuery(
  payload: AgentPayload,
  locale: ResearchLocale,
): string | null {
  const nome = sanitizeQueryPart(payload.empresa.nome, 120);
  if (!nome) return null;

  const { segmento } = payload.empresa;
  const partes = [
    `"${nome}"`,
    segmento && segmento !== "Outro" ? sanitizeQueryPart(segmento) : null,
    sanitizeQueryPart(payload.empresa.cidade),
    sanitizeQueryPart(payload.empresa.estado),
    locale.paisNome,
  ].filter((parte): parte is string => Boolean(parte));

  return partes.join(" ");
}

export function buildCompetitorsQuery(
  payload: AgentPayload,
  locale: ResearchLocale,
  status: IdentidadeStatus,
): string {
  const nome = sanitizeQueryPart(payload.empresa.nome, 120) ?? "";
  const segmentoTxt = segmentLabel(payload.empresa.segmento);
  const local = locationLabel(payload, locale);

  if (status === "nao_encontrada") {
    return `principais empresas de ${segmentoTxt} em ${local} — leading ${segmentoTxt} companies in ${local}`;
  }

  return `principais concorrentes de ${nome}, empresa de ${segmentoTxt} em ${local} — main competitors of ${nome}, ${segmentoTxt} company in ${local}`;
}

function mapResult(result: ExaResult): ResearchResult {
  return {
    title: sanitizeUntrusted(result.title ?? "", 200),
    url: result.url,
    snippet: sanitizeUntrusted(result.highlights?.join(" ") ?? "", 400),
  };
}

function toCandidate(result: ExaResult, origem: IdentityCandidate["origem"]): IdentityCandidate {
  return {
    url: result.url,
    title: result.title ?? "",
    text: result.text ?? result.highlights?.join(" ") ?? "",
    origem,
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

function errorMessage(reason: unknown): string {
  const message =
    reason instanceof Error
      ? reason.message
      : typeof reason === "string"
        ? reason
        : "erro desconhecido";
  return sanitizeUntrusted(message, 200);
}

function publicEmpresa(payload: AgentPayload): MarketResearch["empresa"] {
  const { dominio_email: _dominio, ...empresa } = payload.empresa;
  return empresa;
}

export function createResearcherAgent(deps: ResearcherDeps) {
  const resolveLocale = deps.resolveLocale ?? resolveResearchLocale;
  const limits: ResearchLimits = { ...DEFAULT_RESEARCH_LIMITS, ...deps.limits };
  const now = deps.now ?? Date.now;

  return {
    async run(
      payload: AgentPayload,
      _options?: ResearcherRunOptions,
    ): Promise<MarketResearch> {
      const budget = createResearchBudget(limits, now);
      const locale = resolveLocale(payload);

      const search = async (
        query: string,
        options: RegularSearchOptions,
      ): Promise<SearchOutcome> => {
        if (!budget.takeSearch()) {
          return { ok: false, error: "orçamento de buscas esgotado" };
        }
        try {
          const response = await deps.exa.search(query, options);
          return { ok: true, results: (response.results ?? []) as ExaResult[] };
        } catch (err) {
          return { ok: false, error: errorMessage(err) };
        }
      };

      const identityQuery = buildIdentityQuery(payload, locale);
      const dominio = payload.empresa.dominio_email;
      const domainQuery =
        typeof dominio === "string" &&
        dominio.length > 0 &&
        !isGenericEmailProvider(dominio)
          ? sanitizeQueryPart(payload.empresa.nome, 120)
          : null;

      const identityOptions: RegularSearchOptions = {
        type: "auto",
        category: "company",
        numResults: 8,
        userLocation: locale.pais,
        contents: {
          text: { maxCharacters: limits.identityTextMaxCharacters },
          highlights: { maxCharacters: 400 },
        },
      };

      const domainOptions: RegularSearchOptions = {
        type: "auto",
        includeDomains: domainQuery ? [dominio as string] : undefined,
        numResults: 3,
        contents: { text: { maxCharacters: limits.identityTextMaxCharacters } },
      };

      const baseOptions: RegularSearchOptions = {
        type: "auto",
        numResults: 5,
        userLocation: locale.pais,
        contents: { highlights: true },
      };

      const baseQueries = buildBaselineQueries(payload);

      const [identityOutcome, domainOutcome, ...baseOutcomes] = await Promise.all([
        identityQuery ? search(identityQuery, identityOptions) : Promise.resolve(null),
        domainQuery ? search(domainQuery, domainOptions) : Promise.resolve(null),
        ...baseQueries.map(({ query }) => search(query, baseOptions)),
      ]);

      const identityCandidates = identityOutcome?.ok
        ? identityOutcome.results.map((r) => toCandidate(r, "identidade"))
        : [];
      const domainCandidates = domainOutcome?.ok
        ? domainOutcome.results.map((r) => toCandidate(r, "dominio"))
        : [];

      const dominioUso = resolveDomainUse(dominio, domainCandidates, payload.empresa.nome);
      const ctx: IdentityContext = {
        nome: payload.empresa.nome,
        segmento: payload.empresa.segmento,
        cidade: payload.empresa.cidade ?? null,
        estado: payload.empresa.estado ?? null,
        dominioEmail: dominio,
        dominioUso,
      };
      const identidade = decideIdentity([...identityCandidates, ...domainCandidates], ctx);

      const sections: ResearchSection[] = baseQueries.map(({ key, query }, index) => {
        const outcome = baseOutcomes[index];
        if (!outcome.ok) {
          return buildSection(key, query, "erro", [], outcome.error);
        }
        return buildSection(key, query, "ok", outcome.results.map(mapResult));
      });

      if (payload.empresa.nome) {
        const competitorsQuery = buildCompetitorsQuery(payload, locale, identidade.status);
        const outcome = await search(competitorsQuery, baseOptions);
        sections.push(
          outcome.ok
            ? buildSection(
                "concorrentes",
                competitorsQuery,
                "ok",
                outcome.results.map(mapResult),
              )
            : buildSection("concorrentes", competitorsQuery, "erro", [], outcome.error),
        );
      }

      const sources = collectSources(
        sections.flatMap((s) => s.results.map((r) => r.url)),
        identidade.fontes,
      );

      return {
        empresa: publicEmpresa(payload),
        sections,
        sources,
        identidade,
      };
    },
  };
}
