import type { IdentidadeEmpresa, IdentidadeStatus } from "@/lib/agents/types";
import { isGenericEmailProvider } from "@/lib/agents/email-domain";
import { ESTADOS, type UF } from "@/lib/localidades/estados";
import { sanitizeUntrusted } from "@/lib/agents/sanitize";

export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const STOPWORDS = new Set([
  "ltda",
  "sa",
  "s",
  "a",
  "me",
  "epp",
  "eireli",
  "cia",
  "e",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "the",
  "inc",
  "llc",
]);

export function companyNameTokens(nome: string): string[] {
  return normalizeForMatch(nome)
    .split(" ")
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function wordSet(text: string): Set<string> {
  return new Set(normalizeForMatch(text).split(" ").filter(Boolean));
}

export const SEGMENT_KEYWORDS: Record<string, string[]> = {
  Indústria: [
    "industria",
    "industrial",
    "fabrica",
    "fabricante",
    "manufatura",
    "producao",
    "industry",
    "manufacturing",
    "factory",
  ],
  Varejo: [
    "varejo",
    "varejista",
    "loja",
    "lojas",
    "supermercado",
    "atacado",
    "atacadista",
    "comercio",
    "ecommerce",
    "retail",
    "store",
  ],
  Serviços: ["servicos", "consultoria", "prestadora", "terceirizacao", "services", "consulting"],
  Saúde: ["saude", "hospital", "clinica", "laboratorio", "medico", "farmacia", "health", "healthcare", "clinic"],
  "Finanças/Fintech": [
    "banco",
    "financeira",
    "credito",
    "pagamentos",
    "fintech",
    "seguros",
    "investimentos",
    "bank",
    "finance",
    "payments",
    "insurance",
  ],
  Educação: [
    "educacao",
    "escola",
    "faculdade",
    "universidade",
    "ensino",
    "cursos",
    "education",
    "school",
    "university",
  ],
  Governo: ["prefeitura", "governo", "secretaria", "municipal", "autarquia", "government"],
  Agronegócio: [
    "agronegocio",
    "agro",
    "agricola",
    "fazenda",
    "pecuaria",
    "cooperativa",
    "graos",
    "agribusiness",
    "farm",
  ],
};

export type IdentityCandidate = {
  url: string;
  title: string;
  text: string;
  origem: "identidade" | "dominio";
};

export type IdentityContext = {
  nome: string | null;
  segmento: string | null;
  cidade: string | null;
  estado: string | null;
  estadoNome?: string | null;
  pais?: string | null;
  dominioEmail: string | null | undefined;
  dominioUso: IdentidadeEmpresa["dominio_email"]["uso"];
};

type CandidateScore = {
  pontuacao: number;
  sinais: IdentidadeEmpresa["sinais"];
  nomeCompleto: boolean;
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

function hostOf(url: string): string | null {
  const candidates = [url, `https://${url}`];
  for (const value of candidates) {
    try {
      return new URL(value).host.toLowerCase().replace(/^www\./, "");
    } catch {
      continue;
    }
  }
  return null;
}

function findEstado(estado: string): { sigla: UF; nome: string } | null {
  const normalized = normalizeForMatch(estado);
  if (!normalized) return null;
  const upper = estado.trim().toUpperCase();
  return (
    ESTADOS.find(
      (entry) =>
        entry.sigla === upper || entry.sigla === estado.trim() || normalizeForMatch(entry.nome) === normalized,
    ) ?? null
  );
}

function hasIsolatedUppercaseWord(original: string, word: string): boolean {
  return original.split(/[^\p{L}\p{N}]+/u).some((token) => token === word);
}

export function scoreCandidate(c: IdentityCandidate, ctx: IdentityContext): CandidateScore {
  const texto = normalizeForMatch(`${c.title} ${c.text}`);
  const words = wordSet(texto);
  const sinais: IdentidadeEmpresa["sinais"] = [];
  let total = 0;
  let nomeCompleto = false;

  const tokens = ctx.nome ? companyNameTokens(ctx.nome) : [];
  if (tokens.length > 0) {
    const presentes = tokens.filter((token) => words.has(token)).length;
    if (presentes === tokens.length) {
      total += 0.4;
      sinais.push("nome");
      nomeCompleto = true;
    } else if (presentes / tokens.length >= 0.5) {
      total += 0.2;
      sinais.push("nome_parcial");
    }
  }

  const segmento = ctx.segmento;
  if (segmento && segmento !== "Outro") {
    const keywords = SEGMENT_KEYWORDS[segmento] ?? [];
    if (keywords.some((keyword) => words.has(keyword))) {
      total += 0.25;
      sinais.push("segmento");
    }
  }

  const cidade = ctx.cidade ? normalizeForMatch(ctx.cidade) : "";
  if (cidade && texto.includes(cidade)) {
    total += 0.2;
    sinais.push("cidade");
  } else if (ctx.estado || ctx.estadoNome) {
    const naoBrasil = Boolean(ctx.pais) && ctx.pais !== "BR";

    if (naoBrasil) {
      const nomeEstado = ctx.estadoNome ? normalizeForMatch(ctx.estadoNome) : "";
      const codigo = ctx.estado?.trim() ?? "";
      const original = `${c.title} ${c.text}`;
      if (
        (nomeEstado.length > 0 && texto.includes(nomeEstado)) ||
        (codigo.length > 0 && hasIsolatedUppercaseWord(original, codigo))
      ) {
        total += 0.1;
        sinais.push("estado");
      }
    } else if (ctx.estado) {
      const info = findEstado(ctx.estado);
      if (info) {
        const nomeEstado = normalizeForMatch(info.nome);
        const original = `${c.title} ${c.text}`;
        if ((nomeEstado && texto.includes(nomeEstado)) || hasIsolatedUppercaseWord(original, info.sigla)) {
          total += 0.1;
          sinais.push("estado");
        }
      }
    }
  }

  if (nomeCompleto && ctx.dominioUso === "confirmou" && ctx.dominioEmail) {
    const domain = ctx.dominioEmail.trim().toLowerCase();
    if (domain && !isGenericEmailProvider(domain)) {
      const host = hostOf(c.url);
      if (host && (host === domain || host.endsWith(`.${domain}`))) {
        total += 0.15;
        sinais.push("dominio_email");
      }
    }
  }

  return {
    pontuacao: Math.min(1, round2(total)),
    sinais,
    nomeCompleto,
  };
}

export function statusCeiling(score: CandidateScore): IdentidadeStatus {
  const hasLocal =
    score.sinais.includes("segmento") ||
    score.sinais.includes("cidade") ||
    score.sinais.includes("estado");

  if (score.pontuacao >= 0.75 && score.nomeCompleto && hasLocal) return "confirmada";
  if (score.pontuacao >= 0.5 && score.nomeCompleto) return "provavel";
  return "nao_encontrada";
}

export function resolveDomainUse(
  dominio: string | null | undefined,
  domainResults: IdentityCandidate[],
  nome: string | null,
): IdentidadeEmpresa["dominio_email"]["uso"] {
  if (dominio === undefined) return "ausente";
  if (dominio === null || isGenericEmailProvider(dominio)) return "ignorado_generico";
  if (domainResults.length === 0) return "sem_resultado";

  const tokens = nome ? companyNameTokens(nome) : [];
  if (tokens.length === 0) return "ignorado_divergente";

  const confirmou = domainResults.some((result) => {
    const words = wordSet(`${result.title} ${result.text}`);
    return tokens.every((token) => words.has(token));
  });

  return confirmou ? "confirmou" : "ignorado_divergente";
}

export function decideIdentity(candidates: IdentityCandidate[], ctx: IdentityContext): IdentidadeEmpresa {
  const dominioEmail: IdentidadeEmpresa["dominio_email"] = ctx.dominioEmail
    ? { uso: ctx.dominioUso, dominio: ctx.dominioEmail }
    : { uso: ctx.dominioUso };

  if (candidates.length === 0) {
    return {
      status: "nao_encontrada",
      nome_pesquisado: ctx.nome ?? "",
      pontuacao: 0,
      sinais: [],
      fontes: [],
      verificacao_llm: "nao_executada",
      dominio_email: dominioEmail,
    };
  }

  const scored = candidates.map((candidate) => ({ candidate, score: scoreCandidate(candidate, ctx) }));

  let best = scored[0];
  for (const entry of scored.slice(1)) {
    if (
      entry.score.pontuacao > best.score.pontuacao ||
      (entry.score.pontuacao === best.score.pontuacao &&
        entry.candidate.origem === "dominio" &&
        best.candidate.origem !== "dominio")
    ) {
      best = entry;
    }
  }

  const status = statusCeiling(best.score);

  const fontes: string[] = [];
  for (const entry of scored) {
    if (!entry.score.nomeCompleto) continue;
    if (fontes.includes(entry.candidate.url)) continue;
    fontes.push(entry.candidate.url);
    if (fontes.length >= 5) break;
  }

  const result: IdentidadeEmpresa = {
    status,
    nome_pesquisado: ctx.nome ?? "",
    pontuacao: best.score.pontuacao,
    sinais: best.score.sinais,
    fontes,
    verificacao_llm: "nao_executada",
    dominio_email: dominioEmail,
  };

  if (status !== "nao_encontrada") {
    result.site = best.candidate.url;
    result.descricao = sanitizeUntrusted(best.candidate.title, 300);
  }

  return result;
}

export function applyLlmVerdict(
  id: IdentidadeEmpresa,
  verdict: "sim" | "nao" | "incerto",
): IdentidadeEmpresa {
  if (verdict === "nao") {
    const { site: _site, descricao: _descricao, ...rest } = id;
    return { ...rest, status: "nao_encontrada", verificacao_llm: verdict };
  }

  if (verdict === "incerto" && id.status === "confirmada") {
    return { ...id, status: "provavel", verificacao_llm: verdict };
  }

  return { ...id, verificacao_llm: verdict };
}
