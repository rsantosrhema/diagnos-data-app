import { describe, expect, it } from "vitest";
import { computeJudgeDecision, JUDGE_CRITERION_IDS, type JudgeCriterionId } from "./judge-rubric";
import { buildResearchFeedback } from "./research-feedback";
import { researchFeedbackSchema, type JudgeAssessment, type MarketResearch } from "./types";

const RESEARCH: MarketResearch = {
  empresa: { segmento: "Indústria", faturamento: null, funcionarios: null, nome: "Corp" },
  sections: [],
  sources: ["https://a.com", "https://b.com"],
};

function makeAssessment(
  overrides: {
    notas?: Partial<Record<JudgeCriterionId, number>>;
    problemas?: { criterio: JudgeCriterionId; descricao: string }[];
    instrucoes?: string;
    queries?: { key: "segmento" | "faturamento" | "porte" | "concorrentes"; query: string }[];
    descartar?: string[];
  } = {},
): JudgeAssessment {
  const notas = JUDGE_CRITERION_IDS.map((criterio) => ({
    criterio,
    nota: overrides.notas?.[criterio] ?? 4,
    justificativa: "ok",
  }));

  const output = {
    empresa_identificada: "Corp",
    notas,
    problemas: (overrides.problemas ?? []).map((p) => ({ ...p })),
    feedback_pesquisador: {
      instrucoes: overrides.instrucoes ?? "refazer a busca",
      queries_sugeridas: overrides.queries ?? [],
      descartar_fontes: overrides.descartar ?? [],
    },
    veredito_sugerido: "reprovado" as const,
  };

  return { tentativa: 1, output, decision: computeJudgeDecision(notas) };
}

describe("buildResearchFeedback", () => {
  it("mantém só descartar_fontes que existe em research.sources", () => {
    const feedback = buildResearchFeedback(
      makeAssessment({ descartar: ["https://a.com", "https://estranha.com"] }),
      RESEARCH,
      2,
    );

    expect(feedback.descartar_fontes).toEqual(["https://a.com"]);
  });

  it("normaliza queries: quebra de linha vira uma linha, corta em 200 e descarta vazias", () => {
    const feedback = buildResearchFeedback(
      makeAssessment({
        queries: [
          { key: "concorrentes", query: "linha 1\nlinha 2" },
          { key: "segmento", query: "a".repeat(300) },
          { key: "porte", query: "   " },
        ],
      }),
      RESEARCH,
      2,
    );

    expect(feedback.queries_sugeridas[0]).toEqual({
      key: "concorrentes",
      query: "linha 1 linha 2",
    });
    const segmento = feedback.queries_sugeridas.find((q) => q.key === "segmento");
    expect(segmento!.query.length).toBeLessThanOrEqual(200);
    expect(feedback.queries_sugeridas.map((q) => q.key)).toEqual(["concorrentes", "segmento"]);
  });

  it("duas queries com a mesma key mantêm a primeira", () => {
    const feedback = buildResearchFeedback(
      makeAssessment({
        queries: [
          { key: "concorrentes", query: "primeira" },
          { key: "concorrentes", query: "segunda" },
        ],
      }),
      RESEARCH,
      2,
    );

    expect(feedback.queries_sugeridas).toEqual([{ key: "concorrentes", query: "primeira" }]);
  });

  it("criterios_reprovados lista notas < 3 na ordem da rubrica", () => {
    const feedback = buildResearchFeedback(
      makeAssessment({ notas: { clareza: 2, identidade_empresa: 2 } }),
      RESEARCH,
      2,
    );

    expect(feedback.criterios_reprovados).toEqual(["identidade_empresa", "clareza"]);
  });

  it("usa proximaTentativa e o resultado passa em researchFeedbackSchema", () => {
    const feedback = buildResearchFeedback(makeAssessment(), RESEARCH, 3);

    expect(feedback.tentativa).toBe(3);
    expect(researchFeedbackSchema.parse(feedback)).toEqual(feedback);
  });

  it("limita a 10 problemas", () => {
    const problemas = Array.from({ length: 12 }, (_, i) => ({
      criterio: "coerencia" as const,
      descricao: `problema ${i}`,
    }));

    const feedback = buildResearchFeedback(makeAssessment({ problemas }), RESEARCH, 2);

    expect(feedback.problemas).toHaveLength(10);
  });
});

describe("buildResearchFeedback — limite de nota", () => {
  it("critério com nota exatamente 3 não entra em criterios_reprovados", () => {
    const feedback = buildResearchFeedback(
      makeAssessment({ notas: { clareza: 3, coerencia: 2 } }),
      RESEARCH,
      2,
    );

    expect(feedback.criterios_reprovados).toEqual(["coerencia"]);
    expect(feedback.criterios_reprovados).not.toContain("clareza");
  });
});
