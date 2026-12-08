import { describe, it, expect } from "vitest";
import {
  JUDGE_APPROVAL_THRESHOLD,
  JUDGE_CRITERION_IDS,
  JUDGE_GATE_MIN_NOTA,
  JUDGE_MAX_NOTA,
  JUDGE_RUBRIC,
  JUDGE_RUBRIC_VERSION,
  computeJudgeDecision,
  renderRubricText,
  selectBestAttempt,
  type JudgeCriterionId,
} from "./judge-rubric";

function notasCom(valor: number, overrides: Partial<Record<JudgeCriterionId, number>> = {}) {
  return JUDGE_CRITERION_IDS.map((criterio) => ({
    criterio,
    nota: overrides[criterio] ?? valor,
  }));
}

describe("JUDGE_RUBRIC", () => {
  it("tem os 6 critérios na ordem de JUDGE_CRITERION_IDS", () => {
    expect(JUDGE_RUBRIC.map((c) => c.id)).toEqual([...JUDGE_CRITERION_IDS]);
  });

  it("soma dos pesos é 100", () => {
    expect(JUDGE_RUBRIC.reduce((acc, c) => acc + c.peso, 0)).toBe(100);
  });

  it("eliminatórios são identidade_empresa e relevancia_diagnostico", () => {
    expect(JUDGE_RUBRIC.filter((c) => c.eliminatorio).map((c) => c.id)).toEqual([
      "identidade_empresa",
      "relevancia_diagnostico",
    ]);
  });
});

describe("computeJudgeDecision", () => {
  it("todas 5 → 100 aprovado", () => {
    expect(computeJudgeDecision(notasCom(5))).toEqual({
      score: 100,
      aprovado: true,
      gatesReprovados: [],
    });
  });

  it("todas 4 → 80 aprovado", () => {
    expect(computeJudgeDecision(notasCom(4))).toMatchObject({ score: 80, aprovado: true });
  });

  it("todas 3 → 60 reprovado sem gates reprovados", () => {
    expect(computeJudgeDecision(notasCom(3))).toEqual({
      score: 60,
      aprovado: false,
      gatesReprovados: [],
    });
  });

  it("todas 5 e identidade_empresa = 2 → reprovado pelo eliminatório", () => {
    const decision = computeJudgeDecision(notasCom(5, { identidade_empresa: 2 }));
    expect(decision.score).toBe(85);
    expect(decision.aprovado).toBe(false);
    expect(decision.gatesReprovados).toEqual(["identidade_empresa"]);
  });

  it("todas 5 e relevancia_diagnostico = 2 → reprovado pelo eliminatório", () => {
    const decision = computeJudgeDecision(notasCom(5, { relevancia_diagnostico: 2 }));
    expect(decision.aprovado).toBe(false);
    expect(decision.gatesReprovados).toEqual(["relevancia_diagnostico"]);
  });

  it("todas 4 e clareza = 0 → 72 aprovado", () => {
    expect(computeJudgeDecision(notasCom(4, { clareza: 0 }))).toEqual({
      score: 72,
      aprovado: true,
      gatesReprovados: [],
    });
  });

  it("critério ausente conta 0", () => {
    const notas = notasCom(5).filter((n) => n.criterio !== "clareza");
    expect(computeJudgeDecision(notas).score).toBe(90);
  });

  it("limiar e nota mínima são 70 e 3", () => {
    expect(JUDGE_APPROVAL_THRESHOLD).toBe(70);
    expect(JUDGE_GATE_MIN_NOTA).toBe(3);
    expect(JUDGE_MAX_NOTA).toBe(5);
  });
});

describe("selectBestAttempt", () => {
  it("maior score vence", () => {
    const attempts = [
      { tentativa: 1, score: 50 },
      { tentativa: 2, score: 65 },
      { tentativa: 3, score: 60 },
    ];
    expect(selectBestAttempt(attempts)?.tentativa).toBe(2);
  });

  it("empate de score fica com a tentativa mais recente", () => {
    const attempts = [
      { tentativa: 1, score: 65 },
      { tentativa: 3, score: 65 },
    ];
    expect(selectBestAttempt(attempts)?.tentativa).toBe(3);
  });

  it("score null perde de 0", () => {
    const attempts = [
      { tentativa: 2, score: null },
      { tentativa: 1, score: 0 },
    ];
    expect(selectBestAttempt(attempts)?.tentativa).toBe(1);
  });

  it("lista vazia devolve null", () => {
    expect(selectBestAttempt([])).toBeNull();
  });
});

describe("renderRubricText", () => {
  it("contém os 6 ids, a versão e o limiar", () => {
    const text = renderRubricText();
    for (const id of JUDGE_CRITERION_IDS) expect(text).toContain(id);
    expect(text).toContain(JUDGE_RUBRIC_VERSION);
    expect(text).toContain("70");
  });
});

describe("rubrica v3 — modelo de negócio e identidade fraca (MERC-15, B4)", () => {
  function criterio(id: JudgeCriterionId) {
    return JUDGE_RUBRIC.find((c) => c.id === id)!;
  }

  it("a versão é juiz-mercado@3", () => {
    expect(JUDGE_RUBRIC_VERSION).toBe("juiz-mercado@3");
  });

  it("identidade_empresa reprova só fatos de outra empresa/homônima", () => {
    expect(criterio("identidade_empresa").eliminatorio).toBe(true);
    expect(criterio("identidade_empresa").pergunta).toBe(
      "A pesquisa atribui à empresa do lead fatos (nome, notícias, vagas) de outra empresa homônima, em vez de descrever o mercado do modelo de negócio confirmado pelo gerente?",
    );
    expect(criterio("identidade_empresa").pergunta).not.toMatch(/não foi confirmada/i);
  });

  it("aderencia_segmento_pais fala de modelo de negócio (o que vende e para quem) e país", () => {
    expect(criterio("aderencia_segmento_pais").pergunta).toBe(
      "As evidências tratam do modelo de negócio do lead (o que vende e para quem) e do país?",
    );
  });

  it("coerencia cita modelo de negócio, mercado e concorrentes sem faturamento nem porte", () => {
    expect(criterio("coerencia").pergunta).toBe(
      "Os dados se sustentam entre si (modelo de negócio, mercado, concorrentes) sem contradição?",
    );
    expect(criterio("coerencia").pergunta).not.toMatch(/faturamento|porte/i);
  });

  it("mantém ids e pesos da rubrica v1", () => {
    expect(JUDGE_RUBRIC.map((c) => c.id)).toEqual([...JUDGE_CRITERION_IDS]);
    expect(JUDGE_RUBRIC.reduce((acc, c) => acc + c.peso, 0)).toBe(100);
  });
});
