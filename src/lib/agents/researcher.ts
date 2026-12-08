import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { Exa, RegularSearchOptions } from "exa-js";
import type { LanguageModel } from "ai";
import { sanitizeUntrusted } from "./sanitize";
import { QUERY_TEMPLATES } from "./research-query-templates";
import { researchFeedbackSchema } from "./types";
import type {
  Aprofundamento,
  AchadoPesquisa,
  ConsultaPesquisa,
  IdentidadeEmpresa,
  IdentidadeStatus,
  MarketResearch,
  ResearchFeedback,
  ResearchResult,
  ResearchSection,
} from "./types";
import {
  applyLlmVerdict,
  companyNameTokens,
  decideIdentity,
  normalizeForMatch,
  resolveDomainUse,
  scoreCandidate,
  type IdentityCandidate,
  type IdentityContext,
} from "./identity";
import { isGenericEmailProvider } from "./email-domain";
import {
  DEFAULT_RESEARCH_LIMITS,
  ResearchDeadlineError,
  createResearchBudget,
  withDeadline,
  type ResearchLimits,
} from "./research-budget";
import { collectSources, filterCitations } from "./citations";
import { loadDeepResearchSkill } from "./research-skill";
import { loadSegmentSkill } from "./segment-skills";
import { resolveResearchLocale, type ResearchLocale } from "./research-locale";
import {
  buildMarketQueries,
  buildProfileCompetitorsQuery,
  identityConfirmed,
  profileForMarket,
  sanitizeQueryPart,
  siteContentRead,
  type MarketQueryKey,
} from "./research-queries";
import { identityFromProfile } from "./profile-identity";
import { siteHost } from "@/lib/validation/site-url";
import {
  createResearchPlanner,
  sanitizePlannedQueries,
  type GenerateFn,
  type PerguntaPlano,
} from "./research-planner";
import {
  buildGapPrompt,
  buildPlannerPrompt,
  buildSynthesisPrompt,
  formatEvidence,
  formatFeedback,
} from "./research-prompts";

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

type SimilarFn = (
  url: string,
  options: {
    numResults: number;
    excludeSourceDomain: boolean;
    category: "company";
    contents: { highlights: true };
  },
) => Promise<{ results?: ExaResult[] | null }>;

export type ResearcherDeps = {
  exa: Pick<Exa, "search"> & Partial<Pick<Exa, "findSimilar">>;
  llm?: LanguageModel;
  generate?: GenerateFn;
  resolveLocale?: (payload: AgentPayload) => ResearchLocale;
  loadSkill?: () => { metodologia: string; conteudo: string };
  loadSegmentSkill?: (segmento: string) => string;
  limits?: Partial<ResearchLimits>;
  now?: () => number;
  log?: (line: string) => void;
};

// `unknown` mantém o pesquisador desacoplado da forma do feedback; o contrato
// do juiz (ResearchFeedback) é validado em runtime em `juizFeedback`.
export type ResearcherRunOptions = { feedback?: unknown };

function juizFeedback(
  feedback: unknown,
  log: (line: string) => void,
): ResearchFeedback | null {
  if (feedback === undefined || feedback === null) return null;

  const parsed = researchFeedbackSchema.safeParse(feedback);
  if (parsed.success) return parsed.data;

  log(
    `[researcher] feedback do juiz descartado: ${JSON.stringify(parsed.error.issues)}`,
  );
  return null;
}

function suggestedQueries(feedback: ResearchFeedback | null): Map<SectionKey, string> {
  const porKey = new Map<SectionKey, string>();
  for (const sugestao of feedback?.queries_sugeridas ?? []) {
    const query = sanitizeQueryPart(sugestao.query, 200);
    if (query && !porKey.has(sugestao.key)) porKey.set(sugestao.key, query);
  }
  return porKey;
}

function segmentLabel(segmento: string | null): string {
  if (!segmento || segmento === "Outro") return "mercado";
  return segmento;
}

function knownSegment(segmento: string | null): string | null {
  if (!segmento || segmento === "Outro") return null;
  return sanitizeQueryPart(segmento);
}

function estadoLabel(
  payload: AgentPayload,
  locale: ResearchLocale,
): string | null {
  if (locale.isBrasil) return payload.empresa.estado ?? null;
  return payload.empresa.estado_nome ?? payload.empresa.estado ?? null;
}

function cidadeLabel(
  payload: AgentPayload,
  locale: ResearchLocale,
): string | null {
  const partes = [
    sanitizeQueryPart(payload.empresa.cidade),
    sanitizeQueryPart(estadoLabel(payload, locale)),
  ].filter((parte): parte is string => Boolean(parte));

  return partes.length > 0 ? partes.join(", ") : null;
}

function locationLabel(payload: AgentPayload, locale: ResearchLocale): string {
  const partes = [
    sanitizeQueryPart(payload.empresa.cidade),
    sanitizeQueryPart(estadoLabel(payload, locale)),
    locale.paisNomeBusca,
  ].filter((parte): parte is string => Boolean(parte));

  return partes.join(", ");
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
    sanitizeQueryPart(estadoLabel(payload, locale)),
    locale.paisNomeBusca,
  ].filter((parte): parte is string => Boolean(parte));

  return partes.join(" ");
}

export function buildCompetitorsQuery(
  payload: AgentPayload,
  locale: ResearchLocale,
  status: IdentidadeStatus,
): string {
  const nome = sanitizeQueryPart(payload.empresa.nome, 120) ?? "";

  if (!locale.isBrasil) {
    const template = QUERY_TEMPLATES[locale.idiomaBusca];
    const pais = sanitizeQueryPart(locale.paisNomeBusca) ?? locale.paisNomeBusca;
    const cidade = cidadeLabel(payload, locale);
    if (status === "nao_encontrada" || !nome) {
      return template.empresasLideres({
        segmento: knownSegment(payload.empresa.segmento),
        cidade,
        pais,
      });
    }
    return template.concorrentes({ nome, cidade, pais });
  }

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

function evidenceOf(results: ExaResult[]): { url: string; title: string; text: string }[] {
  return results.map((result) => ({
    url: result.url,
    title: result.title ?? "",
    text: result.text ?? result.highlights?.join(" ") ?? "",
  }));
}

function bestCandidate(
  candidates: IdentityCandidate[],
  ctx: IdentityContext,
): IdentityCandidate | null {
  let best: IdentityCandidate | null = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    const score = scoreCandidate(candidate, ctx).pontuacao;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}

function carriesCompanyName(text: string, nome: string | null): boolean {
  if (!nome) return false;

  // Tokens sem sufixo societário: "Grupo Silva Ltda" tem que casar "Grupo Silva".
  const alvo = companyNameTokens(nome).join(" ");
  if (!alvo) return false;

  return normalizeForMatch(text).includes(alvo);
}

function dropCompanyQuestions(
  perguntas: PerguntaPlano[],
  nome: string | null,
  bloquearNome: boolean,
): PerguntaPlano[] {
  if (!bloquearNome || !nome) return perguntas;

  return perguntas.filter(
    (pergunta) =>
      !carriesCompanyName(`${pergunta.tema} ${pergunta.pergunta} ${pergunta.query}`, nome),
  );
}

function toConsulta(
  rodada: 1 | 2,
  pergunta: PerguntaPlano,
  outcome: SearchOutcome,
): ConsultaPesquisa {
  if (!outcome.ok) {
    return {
      rodada,
      tema: pergunta.tema,
      query: pergunta.query,
      status: "erro",
      resultados: [],
      error: outcome.error,
    };
  }
  return {
    rodada,
    tema: pergunta.tema,
    query: pergunta.query,
    status: "ok",
    resultados: outcome.results.map(mapResult),
  };
}

type Encerramento = Aprofundamento["encerramento"];

export function createResearcherAgent(deps: ResearcherDeps) {
  const resolveLocale = deps.resolveLocale ?? resolveResearchLocale;
  const limits: ResearchLimits = { ...DEFAULT_RESEARCH_LIMITS, ...deps.limits };
  const now = deps.now ?? Date.now;
  const loadSkill = deps.loadSkill ?? (() => loadDeepResearchSkill());
  const loadSegSkill = deps.loadSegmentSkill ?? loadSegmentSkill;
  const log = deps.log ?? ((line: string) => console.info(line));

  return {
    async run(
      payload: AgentPayload,
      options?: ResearcherRunOptions,
    ): Promise<MarketResearch> {
      const budget = createResearchBudget(limits, now);
      const locale = resolveLocale(payload);
      const feedbackJuiz = juizFeedback(options?.feedback, log);
      const sugeridas = suggestedQueries(feedbackJuiz);
      const descartar = new Set(feedbackJuiz?.descartar_fontes ?? []);

      const search = async (
        query: string,
        searchOptions: RegularSearchOptions,
      ): Promise<SearchOutcome> => {
        if (!budget.takeSearch()) {
          return { ok: false, error: "orçamento de buscas esgotado" };
        }
        try {
          const response = await withDeadline(
            deps.exa.search(query, searchOptions),
            budget.remainingMs(),
          );
          const results = (response.results ?? []) as ExaResult[];
          return {
            ok: true,
            results: results.filter((result) => !descartar.has(result.url)),
          };
        } catch (err) {
          if (err instanceof ResearchDeadlineError) {
            return { ok: false, error: "tempo esgotado" };
          }
          return { ok: false, error: errorMessage(err) };
        }
      };

      const perfil = profileForMarket(payload);
      const perfilIdentidade = identityFromProfile(payload);
      const identityQuery = perfilIdentidade ? null : buildIdentityQuery(payload, locale);
      const dominio = payload.empresa.dominio_email;
      const domainQuery =
        !perfilIdentidade &&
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
        userLocation: locale.pais,
        contents: { text: { maxCharacters: limits.identityTextMaxCharacters } },
      };

      const baseOptions: RegularSearchOptions = {
        type: "auto",
        numResults: 5,
        userLocation: locale.pais,
        contents: { highlights: true },
      };

      const roundOptions: RegularSearchOptions = {
        type: "auto",
        numResults: 5,
        userLocation: locale.pais,
        contents: {
          text: { maxCharacters: limits.textMaxCharacters },
          highlights: { maxCharacters: 400 },
        },
      };

      // A identidade da busca ainda não existe neste ponto: com perfil fraco
      // (ou sem perfil) uma sugestão do juiz com o nome da empresa não pode
      // virar query de mercado — vale a query do perfil.
      const bloqueiaNomeSugestao = perfil === null || !identityConfirmed(payload);
      const sugestaoDeMercado = (key: MarketQueryKey, padrao: string): string => {
        const sugestao = sugeridas.get(key);
        if (!sugestao) return padrao;
        if (bloqueiaNomeSugestao && carriesCompanyName(sugestao, payload.empresa.nome)) {
          return padrao;
        }
        return sugestao;
      };

      const baseQueries = buildMarketQueries(
        payload,
        locale,
        new Date(now()).getFullYear(),
      ).map((item) => ({
        key: item.key,
        query: sugestaoDeMercado(item.key, item.query),
      }));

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
        estadoNome: payload.empresa.estado_nome ?? null,
        pais: locale.pais,
        dominioEmail: dominio,
        dominioUso,
      };

      const candidates = [...identityCandidates, ...domainCandidates];
      let identidade =
        perfilIdentidade ?? { ...decideIdentity(candidates, ctx), origem: "busca" as const };

      // Perfil confirmado com identidade fraca: um homônimo achado na web não
      // pode atribuir fatos à empresa. A pesquisa de mercado segue ancorada no
      // perfil; a identidade da web é rebaixada para nao_encontrada.
      const perfilIdentidadeFraca = perfil !== null && !identityConfirmed(payload);
      if (perfilIdentidadeFraca && identidade.status !== "nao_encontrada") {
        identidade = {
          ...identidade,
          status: "nao_encontrada",
          pontuacao: 0,
          sinais: [],
          site: undefined,
          descricao: undefined,
          fontes: [],
        };
      }
      const rebaixamento = perfilIdentidadeFraca ? "perfil_identidade_fraca" : null;

      // Com identidade fraca (web sem confirmação ou perfil sem identificação)
      // o nome da empresa não entra nas queries nem em perguntas planejadas.
      const bloqueiaNome = (): boolean =>
        identidade.status === "nao_encontrada" ||
        (perfil !== null && !identityConfirmed(payload));

      const sections: ResearchSection[] = baseQueries.map(({ key, query }, index) => {
        const outcome = baseOutcomes[index];
        if (!outcome.ok) {
          return buildSection(key, query, "erro", [], outcome.error);
        }
        return buildSection(key, query, "ok", outcome.results.map(mapResult));
      });

      const seenUrls = new Set<string>(
        sections.flatMap((s) => s.results.map((r) => r.url)),
      );

      // URLs de candidatos de identidade só valem como evidência quando a
      // identidade não foi rejeitada: em nao_encontrada, o candidato é homônimo.
      const revealIdentityUrls = (): void => {
        if (identidade.status === "nao_encontrada") return;
        for (const candidate of candidates) seenUrls.add(candidate.url);
      };

      const perfilCompetidores = perfil;
      const siteEmpresa = perfilCompetidores?.site ?? payload.empresa.site ?? null;
      const hostEmpresa = siteEmpresa ? siteHost(siteEmpresa) : null;
      // findSimilar usa o site como semente: só vale quando o site teve
      // conteúdo lido (identidade fraca costuma vir de site vazio).
      const similarSite = siteContentRead(perfilCompetidores) ? siteEmpresa : null;

      // A própria empresa nunca é concorrente: vale para as duas seções.
      // Subdomínios (blog., www.) do site do lead também são a própria empresa.
      const isLeadHost = (url: string): boolean => {
        if (hostEmpresa === null) return false;
        const host = siteHost(url);
        return host !== null && (host === hostEmpresa || host.endsWith(`.${hostEmpresa}`));
      };

      const dropLeadHost = (results: ResearchResult[]): ResearchResult[] =>
        hostEmpresa === null ? results : results.filter((result) => !isLeadHost(result.url));

      const companyOptions: RegularSearchOptions = {
        type: "auto",
        category: "company",
        numResults: 8,
        userLocation: locale.pais,
        ...(hostEmpresa ? { excludeDomains: [hostEmpresa] } : {}),
        contents: { highlights: true },
      };

      const similar = async (site: string): Promise<SearchOutcome> => {
        const findSimilar = deps.exa.findSimilar as SimilarFn | undefined;
        if (!findSimilar) return { ok: false, error: "findSimilar indisponível" };
        if (!budget.takeSearch()) {
          return { ok: false, error: "orçamento de buscas esgotado" };
        }
        try {
          const response = await withDeadline(
            findSimilar.call(deps.exa, site, {
              numResults: 8,
              excludeSourceDomain: true,
              category: "company",
              contents: { highlights: true },
            }),
            budget.remainingMs(),
          );
          const results = (response.results ?? []) as ExaResult[];
          return {
            ok: true,
            results: results.filter(
              (result) => !descartar.has(result.url) && !isLeadHost(result.url),
            ),
          };
        } catch (err) {
          if (err instanceof ResearchDeadlineError) {
            return { ok: false, error: "tempo esgotado" };
          }
          return { ok: false, error: errorMessage(err) };
        }
      };

      const buscarConcorrentes = async (): Promise<void> => {
        if (!payload.empresa.nome && !perfilCompetidores) {
          sections.push(
            buildSection(
              "concorrentes",
              "",
              "erro",
              [],
              "sem nome de empresa nem perfil confirmado",
            ),
          );
          return;
        }

        const sugestao = sugeridas.get("concorrentes");
        const sugestaoValida =
          sugestao !== undefined &&
          !(bloqueiaNome() && carriesCompanyName(sugestao, payload.empresa.nome));

        // Com identidade fraca o fallback nunca pode usar o nome: tratamos como
        // nao_encontrada mesmo que a busca web tenha achado um candidato.
        const statusFallback = bloqueiaNome() ? "nao_encontrada" : identidade.status;
        const competitorsQuery = perfilCompetidores
          ? sugestaoValida
            ? sugestao
            : buildProfileCompetitorsQuery(payload, locale) ??
              buildCompetitorsQuery(payload, locale, statusFallback)
          : sugestaoValida
            ? sugestao
            : buildCompetitorsQuery(payload, locale, statusFallback);

        if (budget.expired()) {
          sections.push(
            buildSection("concorrentes", competitorsQuery, "erro", [], "tempo esgotado"),
          );
          if (similarSite) {
            sections.push(
              buildSection("concorrentes_similares", similarSite, "erro", [], "tempo esgotado"),
            );
          }
          return;
        }

        const [outcome, similarOutcome] = await Promise.all([
          search(competitorsQuery, perfilCompetidores ? companyOptions : baseOptions),
          similarSite ? similar(similarSite) : Promise.resolve(null),
        ]);

        if (outcome.ok) {
          const mapped = dropLeadHost(outcome.results.map(mapResult));
          for (const result of mapped) seenUrls.add(result.url);
          sections.push(buildSection("concorrentes", competitorsQuery, "ok", mapped));
        } else {
          sections.push(buildSection("concorrentes", competitorsQuery, "erro", [], outcome.error));
        }

        if (similarSite) {
          if (similarOutcome?.ok) {
            const mapped = dropLeadHost(similarOutcome.results.map(mapResult));
            for (const result of mapped) seenUrls.add(result.url);
            sections.push(
              buildSection("concorrentes_similares", similarSite, "ok", mapped),
            );
          } else {
            sections.push(
              buildSection(
                "concorrentes_similares",
                similarSite,
                "erro",
                [],
                similarOutcome?.error ?? "findSimilar indisponível",
              ),
            );
          }
        }
      };

      const addCompetitors = async (): Promise<void> => {
        try {
          await buscarConcorrentes();
        } catch (err) {
          if (!sections.some((section) => section.key === "concorrentes")) {
            sections.push(buildSection("concorrentes", "", "erro", [], errorMessage(err)));
          }
        }
      };

      let concorrentesBuscados = false;
      const ensureCompetitors = async (): Promise<void> => {
        if (concorrentesBuscados) return;
        concorrentesBuscados = true;
        await addCompetitors();
      };

      const finish = (aprofundamento?: Aprofundamento): MarketResearch => {
        if (!sections.some((section) => section.key === "concorrentes")) {
          sections.push(
            buildSection("concorrentes", "", "erro", [], "busca de concorrentes não executada"),
          );
        }
        revealIdentityUrls();
        const achadosFontes = aprofundamento?.achados.flatMap((a) => a.fontes) ?? [];
        const research: MarketResearch = {
          empresa: publicEmpresa(payload),
          sections,
          sources: collectSources(
            sections.flatMap((s) => s.results.map((r) => r.url)),
            identidade.status === "nao_encontrada" ? [] : identidade.fontes,
            achadosFontes,
          ),
          identidade,
          ...(aprofundamento ? { aprofundamento } : {}),
          locale: {
            pais: locale.pais,
            idioma: locale.idioma,
            idiomaBusca: locale.idiomaBusca,
          },
        };

        const stats = budget.stats();
        log(
          `[researcher] buscas=${stats.searches} llm=${stats.llmCalls} rodadas=${aprofundamento?.rodadas ?? 0} identidade=${identidade.status}${rebaixamento ? ` rebaixamento=${rebaixamento}` : ""} encerramento=${aprofundamento?.encerramento ?? "sem_deep_research"} ms=${stats.elapsedMs}`,
        );

        return research;
      };

      if (!deps.llm) {
        await ensureCompetitors();
        return finish();
      }

      const feedback = formatFeedback(options?.feedback ?? null);
      const skill = loadSkill();
      const segmentSkill = loadSegSkill(payload.empresa.segmento ?? "");
      const topCandidate = perfilIdentidadeFraca
        ? null
        : identidade.site
          ? candidates.find((c) => c.url === identidade.site) ?? null
          : bestCandidate(candidates, ctx);

      const encerramentoVazio = (encerramento: Encerramento): Aprofundamento => ({
        metodologia: skill.metodologia,
        rodadas: 0,
        consultas: [],
        achados: [],
        lacunas: [],
        encerramento,
        feedback_aplicado: feedback !== null,
        idioma: locale.idioma,
      });

      // Concorrentes com perfil confirmado não dependem do veredito de
      // identidade (a query nasce do modelo de negócio): rodam antes do
      // planejador para garantir prioridade no orçamento (B3).
      if (perfil !== null) await ensureCompetitors();

      if (budget.expired() || !budget.takeLlm()) {
        await ensureCompetitors();
        return finish(encerramentoVazio("tempo_esgotado"));
      }

      const planner = createResearchPlanner({ llm: deps.llm, generate: deps.generate });

      const plannerPrompt = buildPlannerPrompt({
        payload,
        locale,
        skill: skill.conteudo,
        segmentSkill,
        identidade,
        topCandidate,
        baseline: sections,
        feedback,
        maxPerguntas: limits.round1Queries,
        perfil,
      });

      let plan;
      try {
        plan = await withDeadline(planner.plan(plannerPrompt), budget.remainingMs());
      } catch (err) {
        await ensureCompetitors();
        return finish(
          encerramentoVazio(err instanceof ResearchDeadlineError ? "tempo_esgotado" : "falha_llm"),
        );
      }

      if (!perfilIdentidade) {
        identidade = applyLlmVerdict(identidade, plan.identidade_confere);
      }
      revealIdentityUrls();

      // Sem perfil a query depende do veredito: roda logo após o planejador,
      // ainda antes das buscas das rodadas de aprofundamento.
      await ensureCompetitors();

      const perguntas1 = dropCompanyQuestions(
        sanitizePlannedQueries(plan.perguntas, limits.round1Queries),
        payload.empresa.nome,
        bloqueiaNome(),
      ).slice(0, Math.max(0, limits.maxSearches - budget.stats().searches));

      const round1Outcomes = await Promise.all(
        perguntas1.map((pergunta) => search(pergunta.query, roundOptions)),
      );

      const consultas: ConsultaPesquisa[] = perguntas1.map((pergunta, index) =>
        toConsulta(1, pergunta, round1Outcomes[index]),
      );

      const round1Results = round1Outcomes.flatMap((outcome) =>
        outcome.ok ? outcome.results : [],
      );
      for (const result of round1Results) seenUrls.add(result.url);

      const gapsPrompt = () =>
        buildGapPrompt({
          locale,
          skill: skill.conteudo,
          identidade,
          perguntas: perguntas1,
          evidence: formatEvidence(evidenceOf(round1Results)),
          feedback,
          maxNovasBuscas: limits.round2Queries,
          perfil,
        });

      const falhaAprofundamento = (encerramento: Encerramento): Aprofundamento => ({
        ...encerramentoVazio(encerramento),
        rodadas: 1,
        consultas,
      });

      if (budget.expired() || !budget.takeLlm()) {
        return finish(falhaAprofundamento("tempo_esgotado"));
      }

      let gaps;
      try {
        gaps = await withDeadline(planner.gaps(gapsPrompt()), budget.remainingMs());
      } catch (err) {
        return finish(
          falhaAprofundamento(
            err instanceof ResearchDeadlineError ? "tempo_esgotado" : "falha_llm",
          ),
        );
      }

      const filtroLacunas = filterCitations(gaps.achados, seenUrls);
      const lacunas: string[] = [...gaps.lacunas, ...filtroLacunas.lacunasExtras];

      const buscasRestantes = Math.max(
        0,
        limits.maxSearches - budget.stats().searches,
      );
      const novasPedidas = sanitizePlannedQueries(gaps.novas_buscas, limits.round2Queries);
      const novasPermitidas = dropCompanyQuestions(
        novasPedidas,
        payload.empresa.nome,
        bloqueiaNome(),
      );
      const novas = novasPermitidas.slice(0, buscasRestantes);

      if (novas.length === 0) {
        return finish({
          metodologia: skill.metodologia,
          rodadas: 1,
          consultas,
          achados: filtroLacunas.achados,
          lacunas,
          encerramento:
            novasPermitidas.length > 0 && buscasRestantes === 0
              ? "orcamento_esgotado"
              : "completo",
          feedback_aplicado: feedback !== null,
          idioma: locale.idioma,
        });
      }

      if (budget.expired()) {
        return finish({
          metodologia: skill.metodologia,
          rodadas: 1,
          consultas,
          achados: filtroLacunas.achados,
          lacunas,
          encerramento: "tempo_esgotado",
          feedback_aplicado: feedback !== null,
          idioma: locale.idioma,
        });
      }

      const round2Outcomes = await Promise.all(
        novas.map((pergunta) => search(pergunta.query, roundOptions)),
      );
      for (const [index, pergunta] of novas.entries()) {
        consultas.push(toConsulta(2, pergunta, round2Outcomes[index]));
      }

      const round2Results = round2Outcomes.flatMap((outcome) =>
        outcome.ok ? outcome.results : [],
      );
      for (const result of round2Results) seenUrls.add(result.url);

      const synthesisPrompt = buildSynthesisPrompt({
        locale,
        identidade,
        achadosAnteriores: filtroLacunas.achados,
        lacunasAnteriores: lacunas,
        evidence: formatEvidence(evidenceOf([...round1Results, ...round2Results])),
        perfil,
      });

      const concluir = (
        achados: AchadoPesquisa[],
        lacunasFinais: string[],
        encerramento: Encerramento,
      ): Aprofundamento => ({
        metodologia: skill.metodologia,
        rodadas: 2,
        consultas,
        achados,
        lacunas: lacunasFinais,
        encerramento,
        feedback_aplicado: feedback !== null,
        idioma: locale.idioma,
      });

      if (budget.expired() || !budget.takeLlm()) {
        return finish(concluir(filtroLacunas.achados, lacunas, "tempo_esgotado"));
      }

      try {
        const synth = await withDeadline(
          planner.synthesize(synthesisPrompt),
          budget.remainingMs(),
        );
        const filtroSynth = filterCitations(synth.achados, seenUrls);
        const lacunasFinais = [
          ...new Set([...synth.lacunas, ...filtroSynth.lacunasExtras]),
        ];
        return finish(concluir(filtroSynth.achados, lacunasFinais, "completo"));
      } catch (err) {
        return finish(
          concluir(
            filtroLacunas.achados,
            lacunas,
            err instanceof ResearchDeadlineError ? "tempo_esgotado" : "falha_llm",
          ),
        );
      }
    },
  };
}
