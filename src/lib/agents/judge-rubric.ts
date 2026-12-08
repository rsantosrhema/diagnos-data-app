export const JUDGE_RUBRIC_VERSION = "juiz-mercado@3";

export const JUDGE_CRITERION_IDS = [
  "identidade_empresa",
  "aderencia_segmento_pais",
  "coerencia",
  "clareza",
  "fontes_verificaveis",
  "relevancia_diagnostico",
] as const;

export type JudgeCriterionId = (typeof JUDGE_CRITERION_IDS)[number];

export interface JudgeCriterion {
  id: JudgeCriterionId;
  nome: string;
  peso: number;
  eliminatorio: boolean;
  pergunta: string;
}

export const JUDGE_RUBRIC: readonly JudgeCriterion[] = [
  {
    id: "identidade_empresa",
    nome: "Identidade da empresa",
    peso: 25,
    eliminatorio: true,
    pergunta:
      "A pesquisa atribui à empresa do lead fatos (nome, notícias, vagas) de outra empresa homônima, em vez de descrever o mercado do modelo de negócio confirmado pelo gerente?",
  },
  {
    id: "aderencia_segmento_pais",
    nome: "Aderência a segmento e país",
    peso: 15,
    eliminatorio: false,
    pergunta: "As evidências tratam do modelo de negócio do lead (o que vende e para quem) e do país?",
  },
  {
    id: "coerencia",
    nome: "Coerência interna",
    peso: 15,
    eliminatorio: false,
    pergunta:
      "Os dados se sustentam entre si (modelo de negócio, mercado, concorrentes) sem contradição?",
  },
  {
    id: "clareza",
    nome: "Clareza",
    peso: 10,
    eliminatorio: false,
    pergunta:
      "Os trechos são objetivos e interpretáveis, sem ruído, spam ou texto truncado que impeça a leitura?",
  },
  {
    id: "fontes_verificaveis",
    nome: "Fontes verificáveis",
    peso: 15,
    eliminatorio: false,
    pergunta:
      "Há URLs de fontes identificáveis e confiáveis que sustentam as afirmações?",
  },
  {
    id: "relevancia_diagnostico",
    nome: "Relevância para o diagnóstico de dados",
    peso: 20,
    eliminatorio: true,
    pergunta:
      "As evidências ajudam a explicar dores de maturidade de dados do lead (DAMA-DMBOK2)?",
  },
];

export const JUDGE_APPROVAL_THRESHOLD = 70;
export const JUDGE_GATE_MIN_NOTA = 3;
export const JUDGE_MAX_NOTA = 5;

export interface JudgeDecision {
  score: number;
  aprovado: boolean;
  gatesReprovados: JudgeCriterionId[];
}

export function computeJudgeDecision(
  notas: ReadonlyArray<{ criterio: JudgeCriterionId; nota: number }>,
): JudgeDecision {
  const notaPorCriterio = new Map<JudgeCriterionId, number>();
  for (const { criterio, nota } of notas) {
    if (!notaPorCriterio.has(criterio)) notaPorCriterio.set(criterio, nota);
  }

  const totalPonderado = JUDGE_RUBRIC.reduce(
    (acc, criterio) => acc + (notaPorCriterio.get(criterio.id) ?? 0) * criterio.peso,
    0,
  );

  const gatesReprovados = JUDGE_RUBRIC.filter(
    (criterio) =>
      criterio.eliminatorio &&
      (notaPorCriterio.get(criterio.id) ?? 0) < JUDGE_GATE_MIN_NOTA,
  ).map((criterio) => criterio.id);

  const score = Math.round(totalPonderado / JUDGE_MAX_NOTA);

  return {
    score,
    aprovado: score >= JUDGE_APPROVAL_THRESHOLD && gatesReprovados.length === 0,
    gatesReprovados,
  };
}

export function selectBestAttempt<T extends { tentativa: number; score: number | null }>(
  attempts: readonly T[],
): T | null {
  let melhor: T | null = null;

  for (const attempt of attempts) {
    if (melhor === null) {
      melhor = attempt;
      continue;
    }

    const score = attempt.score ?? -1;
    const melhorScore = melhor.score ?? -1;
    if (score > melhorScore || (score === melhorScore && attempt.tentativa > melhor.tentativa)) {
      melhor = attempt;
    }
  }

  return melhor;
}

export function renderRubricText(): string {
  const criterios = JUDGE_RUBRIC.map(
    (criterio) =>
      `## ${criterio.id} — ${criterio.nome}\nPeso: ${criterio.peso}. Eliminatório: ${
        criterio.eliminatorio ? "sim" : "não"
      }.\n${criterio.pergunta}`,
  ).join("\n\n");

  return [
    `<!-- versao: ${JUDGE_RUBRIC_VERSION} -->`,
    "# Skill: Juiz de Pesquisa de Mercado",
    "Você é um especialista de mercado e negócios, cético: reprova a pesquisa que atribui à empresa do lead fatos de outra empresa; pesquisa de mercado ancorada no perfil confirmado pelo gerente, sem fatos sobre a empresa, não é eliminada por identidade fraca.",
    "",
    criterios,
    "",
    "## Decisão",
    `O código decide a aprovação: score = round(Σ(nota × peso) / ${JUDGE_MAX_NOTA}), limiar ${JUDGE_APPROVAL_THRESHOLD} e nota mínima ${JUDGE_GATE_MIN_NOTA} nos critérios eliminatórios.`,
  ].join("\n");
}
