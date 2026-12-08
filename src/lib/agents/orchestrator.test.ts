import { describe, it, expect, vi, beforeEach } from "vitest";
import { createAgentOrchestrator } from "./orchestrator";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { MarketResearch, MarketAnalysis, InsightsBrief } from "./types";

function makePayload(): AgentPayload {
  return {
    versao: "1.0",
    solicitante: { nome: "João", cargo: "CTO" },
    empresa: { nome: "Corp", porte: null, segmento: "Indústria", funcionarios: null, faturamento: null },
    contexto: {},
    perfil_empresa: {},
    respostas: [
      {
        dimensao_id: "d01",
        dimensao: "Governança",
        pergunta: "P?",
        nivel: 2,
        peso: 10,
        resposta: "Ad hoc",
      },
    ],
    resposta_comercial: { pergunta: "Q?", resposta: "Até R$ 50 mil" },
    score: { valor: 2.1, faixa: "Emergente", descricao: "Início" },
    risco: { dimensao_id: "d01", nivel: 2 },
    desequilibrio: false,
    consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-23T12:00:00Z" },
  };
}

function makeResearch(): MarketResearch {
  return {
    empresa: { segmento: "Indústria", faturamento: null, funcionarios: null, nome: "Corp" },
    sections: [],
    sources: ["https://exemplo.com"],
  };
}

function makeAnalysis(): MarketAnalysis {
  return {
    resumo: "Análise de exemplo",
    dores: [],
    contexto_concorrentes: [],
  };
}

function makeBrief(): InsightsBrief {
  return { bullets: [{ texto: "Insight", prioridade: "alta" }] };
}

type AnalystFn = (input: {
  research: MarketResearch;
  payload: AgentPayload;
}) => Promise<MarketAnalysis>;

type WriterFn = (input: {
  analysis: MarketAnalysis;
  payload: AgentPayload;
}) => Promise<InsightsBrief>;

describe("createAgentOrchestrator", () => {
  let researcher: ReturnType<typeof vi.fn<(payload: AgentPayload) => Promise<MarketResearch>>>;
  let analyst: ReturnType<typeof vi.fn<AnalystFn>>;
  let writer: ReturnType<typeof vi.fn<WriterFn>>;
  let payload: AgentPayload;

  beforeEach(() => {
    researcher = vi.fn();
    analyst = vi.fn();
    writer = vi.fn();
    payload = makePayload();
  });

  it("executa researcher → analyst → writer passando saída de um como entrada do próximo", async () => {
    const research = makeResearch();
    const analysis = makeAnalysis();
    const brief = makeBrief();

    researcher.mockResolvedValue(research);
    analyst.mockResolvedValue(analysis);
    writer.mockResolvedValue(brief);

    const orchestrator = createAgentOrchestrator({
      researcher: { run: researcher },
      analyst: { run: analyst },
      writer: { run: writer },
    });

    const output = await orchestrator.run(payload);

    expect(researcher).toHaveBeenCalledTimes(1);
    expect(researcher).toHaveBeenCalledWith(payload);
    expect(analyst).toHaveBeenCalledTimes(1);
    expect(analyst).toHaveBeenCalledWith({ research, payload });
    expect(writer).toHaveBeenCalledTimes(1);
    expect(writer).toHaveBeenCalledWith({ analysis, payload });

    expect(output).toEqual({ research, analysis, insights: brief });
  });

  it("propaga erro do researcher", async () => {
    const error = new Error("Exa falhou");
    researcher.mockRejectedValue(error);
    analyst.mockResolvedValue(makeAnalysis());
    writer.mockResolvedValue(makeBrief());

    const orchestrator = createAgentOrchestrator({
      researcher: { run: researcher },
      analyst: { run: analyst },
      writer: { run: writer },
    });

    await expect(orchestrator.run(payload)).rejects.toThrow("Exa falhou");
    expect(analyst).not.toHaveBeenCalled();
    expect(writer).not.toHaveBeenCalled();
  });

  it("propaga erro do analyst", async () => {
    const error = new Error("LLM inválido");
    researcher.mockResolvedValue(makeResearch());
    analyst.mockRejectedValue(error);
    writer.mockResolvedValue(makeBrief());

    const orchestrator = createAgentOrchestrator({
      researcher: { run: researcher },
      analyst: { run: analyst },
      writer: { run: writer },
    });

    await expect(orchestrator.run(payload)).rejects.toThrow("LLM inválido");
    expect(writer).not.toHaveBeenCalled();
  });

  it("propaga erro do writer", async () => {
    const error = new Error("Brief inválido");
    researcher.mockResolvedValue(makeResearch());
    analyst.mockResolvedValue(makeAnalysis());
    writer.mockRejectedValue(error);

    const orchestrator = createAgentOrchestrator({
      researcher: { run: researcher },
      analyst: { run: analyst },
      writer: { run: writer },
    });

    await expect(orchestrator.run(payload)).rejects.toThrow("Brief inválido");
  });
});

import { computeJudgeDecision, JUDGE_CRITERION_IDS, JUDGE_RUBRIC_VERSION } from "./judge-rubric";
import { runResearchWithReview, type ResearchReviewEvent } from "./orchestrator";
import { researchReviewSchema, type JudgeAssessment } from "./types";

function makeAssessment(notas: Partial<Record<string, number>> = {}): JudgeAssessment {
  const notasCompletas = JUDGE_CRITERION_IDS.map((criterio) => ({
    criterio,
    nota: (notas[criterio] ?? 4) as number,
    justificativa: "ok",
  }));

  return {
    tentativa: 1,
    output: {
      empresa_identificada: "Corp",
      notas: notasCompletas,
      problemas: [{ criterio: "identidade_empresa", descricao: "nome divergente" }],
      feedback_pesquisador: {
        instrucoes: "refazer a busca",
        queries_sugeridas: [{ key: "concorrentes", query: "Corp concorrentes" }],
        descartar_fontes: [],
      },
      veredito_sugerido: "reprovado",
    },
    decision: computeJudgeDecision(notasCompletas),
  };
}

function researchCom(nome: string): MarketResearch {
  return {
    empresa: { segmento: "Indústria", faturamento: null, funcionarios: null, nome },
    sections: [],
    sources: [],
  };
}

describe("runResearchWithReview", () => {
  it("aprovada na 1ª: uma pesquisa e um julgamento, chamada sem options", async () => {
    const payload = makePayload();
    const research = researchCom("R1");
    const researchFn = vi.fn().mockResolvedValue(research);
    const judge = vi.fn().mockResolvedValue(makeAssessment());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(1);
    expect(researchFn).toHaveBeenCalledWith(payload);
    expect(judge).toHaveBeenCalledTimes(1);
    expect(result.research).toBe(research);
    expect(result.review.status).toBe("aprovado");
    expect(result.review.tentativas).toBe(1);
    expect(result.review.tentativa_escolhida).toBe(1);
  });

  it("reprova e aprova: refaz com feedback na tentativa 2", async () => {
    const payload = makePayload();
    const r1 = researchCom("R1");
    const r2 = researchCom("R2");
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))))
      .mockResolvedValueOnce(makeAssessment());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(2);
    expect(researchFn).toHaveBeenNthCalledWith(2, payload, {
      feedback: expect.objectContaining({ tentativa: 2 }),
    });
    expect(result.research).toBe(r2);
    expect(result.review.status).toBe("aprovado");
    expect(result.review.historico).toHaveLength(2);
    expect(result.review.historico[0].aprovado).toBe(false);
  });

  it("esgota com scores 50/65/60: escolhe a tentativa 2 como melhor", async () => {
    const payload = makePayload();
    const pesquisas = [researchCom("R1"), researchCom("R2"), researchCom("R3")];
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(pesquisas[0])
      .mockResolvedValueOnce(pesquisas[1])
      .mockResolvedValueOnce(pesquisas[2]);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(makeAssessment({ identidade_empresa: 1 }))
      .mockResolvedValueOnce(makeAssessment({ identidade_empresa: 4, aderencia_segmento_pais: 3, coerencia: 3, clareza: 3, fontes_verificaveis: 3, relevancia_diagnostico: 3 }))
      .mockResolvedValueOnce(
        makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))),
      );

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(3);
    expect(judge).toHaveBeenCalledTimes(3);
    expect(result.research).toBe(pesquisas[1]);
    expect(result.review.status).toBe("baixa_confianca");
    expect(result.review.tentativa_escolhida).toBe(2);
    expect(result.review.score).toBe(65);
  });

  it("empate de score escolhe a tentativa mais recente", async () => {
    const payload = makePayload();
    const pesquisas = [researchCom("R1"), researchCom("R2"), researchCom("R3")];
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(pesquisas[0])
      .mockResolvedValueOnce(pesquisas[1])
      .mockResolvedValueOnce(pesquisas[2]);
    const score65 = makeAssessment({ identidade_empresa: 4, aderencia_segmento_pais: 3, coerencia: 3, clareza: 3, fontes_verificaveis: 3, relevancia_diagnostico: 3 });
    const score60 = makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3])));
    const judge = vi
      .fn()
      .mockResolvedValueOnce(score65)
      .mockResolvedValueOnce(score60)
      .mockResolvedValueOnce(score65);

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(result.review.tentativa_escolhida).toBe(3);
    expect(result.research).toBe(pesquisas[2]);
  });

  it("maxRetries 0 e reprovada: uma pesquisa e baixa confiança", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));
    const judge = vi.fn().mockResolvedValue(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))));

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 0 },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(1);
    expect(result.review.status).toBe("baixa_confianca");
    expect(result.review.tentativas).toBe(1);
  });

  it("juiz lança na 1ª: nao_avaliado com score null e evento judge_error", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));
    const judge = vi.fn().mockRejectedValue(new Error("timeout do juiz"));
    const events: ResearchReviewEvent[] = [];

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2, onEvent: (e) => void events.push(e) },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(1);
    expect(result.review.status).toBe("nao_avaliado");
    expect(result.review.score).toBeNull();
    expect(result.review.tentativa_escolhida).toBe(1);
    expect(events.map((e) => e.type)).toEqual(["research", "judge_error"]);
  });

  it("reprova na 1ª e juiz lança na 2ª: usa a 2ª pesquisa com o score da 1ª", async () => {
    const payload = makePayload();
    const r1 = researchCom("R1");
    const r2 = researchCom("R2");
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(makeAssessment({ identidade_empresa: 4, aderencia_segmento_pais: 3, coerencia: 3, clareza: 3, fontes_verificaveis: 3, relevancia_diagnostico: 3 }))
      .mockRejectedValueOnce(new Error("caiu"));

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(result.research).toBe(r2);
    expect(result.review.status).toBe("baixa_confianca");
    expect(result.review.score).toBe(65);
    expect(result.review.historico[1].erro).toContain("caiu");
  });

  it("pesquisador lança na 2ª: mantém a 1ª pesquisa, baixa confiança e registra a falha", async () => {
    const payload = makePayload();
    const r1 = researchCom("R1");
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockRejectedValueOnce(new Error("exa down"));
    const judge = vi.fn().mockResolvedValue(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(result.research).toBe(r1);
    expect(result.review.status).toBe("baixa_confianca");
    expect(result.review.tentativa_escolhida).toBe(1);
    expect(result.review.historico).toHaveLength(2);
    expect(result.review.historico[1].erro).toContain("exa down");
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("pesquisador lança na 1ª: propaga o mesmo erro", async () => {
    const payload = makePayload();
    const erro = new Error("exa down");
    const researchFn = vi.fn().mockRejectedValue(erro);

    await expect(
      runResearchWithReview({ research: researchFn, maxRetries: 2 }, payload),
    ).rejects.toBe(erro);
  });

  it("sem juiz: uma pesquisa e status nao_avaliado com modelo null", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));

    const result = await runResearchWithReview({ research: researchFn, maxRetries: 2 }, payload);

    expect(researchFn).toHaveBeenCalledTimes(1);
    expect(result.review.status).toBe("nao_avaliado");
    expect(result.review.modelo).toBeNull();
    expect(result.review.esforco).toBeNull();
  });

  it("emite eventos na ordem research, judge, retry, research, judge", async () => {
    const payload = makePayload();
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(researchCom("R1"))
      .mockResolvedValueOnce(researchCom("R2"));
    const judge = vi
      .fn()
      .mockResolvedValueOnce(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))))
      .mockResolvedValueOnce(makeAssessment());
    const events: ResearchReviewEvent[] = [];

    await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2, onEvent: (e) => void events.push(e) },
      payload,
    );

    expect(events.map((e) => e.type)).toEqual(["research", "judge", "retry", "research", "judge"]);
    expect(events[0]).toMatchObject({ type: "research", tentativa: 1 });
    expect(events[1]).toMatchObject({ type: "judge", tentativa: 1 });
    expect(events[2]).toMatchObject({ type: "retry", proximaTentativa: 2 });
  });

  it("onEvent que lança não interrompe o loop", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));
    const judge = vi.fn().mockResolvedValue(makeAssessment());
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await runResearchWithReview(
      {
        research: researchFn,
        judge,
        maxRetries: 2,
        onEvent: () => {
          throw new Error("log down");
        },
      },
      payload,
    );

    expect(result.review.status).toBe("aprovado");
    errorSpy.mockRestore();
  });

  it("todo review devolvido passa em researchReviewSchema.parse", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));
    const judge = vi.fn().mockResolvedValue(makeAssessment());
    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2, judgeInfo: { modelo: "m", esforco: "high" } },
      payload,
    );

    expect(() => researchReviewSchema.parse(result.review)).not.toThrow();
    expect(result.review.versao_rubrica).toBe(JUDGE_RUBRIC_VERSION);
  });
});

describe("createAgentOrchestrator com juiz", () => {
  it("aprovado: analista recebe { research, payload } e output tem review", async () => {
    const payload = makePayload();
    const research = makeResearch();
    const analysis = makeAnalysis();
    const brief = makeBrief();
    const researcher = vi.fn().mockResolvedValue(research);
    const analyst = vi.fn().mockResolvedValue(analysis);
    const writer = vi.fn().mockResolvedValue(brief);
    const judge = vi.fn().mockResolvedValue(makeAssessment());

    const orchestrator = createAgentOrchestrator({
      researcher: { run: researcher },
      judge,
      analyst: { run: analyst },
      writer: { run: writer },
    });

    const output = await orchestrator.run(payload);

    expect(analyst).toHaveBeenCalledWith({ research, payload });
    expect(output.review?.status).toBe("aprovado");
  });

  it("baixa confiança: analista recebe review junto", async () => {
    const payload = makePayload();
    const research = makeResearch();
    const researcher = vi.fn().mockResolvedValue(research);
    const analyst = vi.fn().mockResolvedValue(makeAnalysis());
    const writer = vi.fn().mockResolvedValue(makeBrief());
    const judge = vi.fn().mockResolvedValue(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))));

    const orchestrator = createAgentOrchestrator({
      researcher: { run: researcher },
      judge,
      maxRetries: 0,
      analyst: { run: analyst },
      writer: { run: writer },
    });

    const output = await orchestrator.run(payload);

    expect(analyst).toHaveBeenCalledWith({
      research,
      payload,
      review: expect.objectContaining({ status: "baixa_confianca" }),
    });
    expect(output.review?.status).toBe("baixa_confianca");
  });
});

describe("runResearchWithReview — erro longo do juiz", () => {
  it("corta a mensagem em 200 caracteres e o review passa no schema", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));
    const judge = vi.fn().mockRejectedValue(new Error("x".repeat(500)));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(result.review.status).toBe("nao_avaliado");
    expect(result.review.historico[0].erro!.length).toBeLessThanOrEqual(200);
    expect(() => researchReviewSchema.parse(result.review)).not.toThrow();
    errorSpy.mockRestore();
  });
});

describe("runResearchWithReview — causa da falha do juiz", () => {
  it("loga o erro e registra a causa no histórico", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R1"));
    const judge = vi.fn().mockRejectedValue(new Error("judge: causa verificável"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(errorSpy).toHaveBeenCalled();
    expect(result.review.historico[0].erro).toContain("causa verificável");
    errorSpy.mockRestore();
  });
});

describe("runResearchWithReview — teto de refações", () => {
  it("maxRetries 5 é limitado a 3: exatamente 4 pesquisas", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R"));
    const judge = vi
      .fn()
      .mockResolvedValue(
        makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))),
      );

    await runResearchWithReview({ research: researchFn, judge, maxRetries: 5 }, payload);

    expect(researchFn).toHaveBeenCalledTimes(4);
    expect(judge).toHaveBeenCalledTimes(4);
  });

  it("reprova, reprova, aprova: 3 pesquisas com feedback até a tentativa 3", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R"));
    const reprova = makeAssessment(
      Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3])),
    );
    const aprova = makeAssessment();
    const judge = vi
      .fn()
      .mockResolvedValueOnce(reprova)
      .mockResolvedValueOnce(reprova)
      .mockResolvedValueOnce(aprova);

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(3);
    expect(researchFn).toHaveBeenNthCalledWith(3, payload, {
      feedback: expect.objectContaining({ tentativa: 3 }),
    });
    expect(result.review.status).toBe("aprovado");
    expect(result.review.tentativas).toBe(3);
  });
});

describe("runResearchWithReview — maxRetries não finito", () => {
  it("NaN vira 0 refações: uma pesquisa e baixa confiança", async () => {
    const payload = makePayload();
    const researchFn = vi.fn().mockResolvedValue(researchCom("R"));
    const judge = vi
      .fn()
      .mockResolvedValue(
        makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))),
      );

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: Number.NaN },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(1);
    expect(result.review.status).toBe("baixa_confianca");
  });
});

describe("runResearchWithReview — orçamento total de tempo", () => {
  it("estoura 200 s no ciclo: encerra com a melhor tentativa sem refazer a pesquisa", async () => {
    const payload = makePayload();
    const research = researchCom("R1");
    const researchFn = vi.fn().mockResolvedValue(research);
    let relogio = 0;
    const judge = vi.fn().mockImplementation(async () => {
      relogio = 201_000;
      return makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3])));
    });
    const eventos: ResearchReviewEvent[] = [];

    const result = await runResearchWithReview(
      {
        research: researchFn,
        judge,
        maxRetries: 2,
        now: () => relogio,
        onEvent: (event) => {
          eventos.push(event);
        },
      },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(1);
    expect(judge).toHaveBeenCalledTimes(1);
    expect(result.research).toBe(research);
    expect(result.review.status).toBe("baixa_confianca");
    expect(result.review.tentativa_escolhida).toBe(1);
    expect(result.review.tentativas).toBe(1);
    expect(eventos.some((event) => event.type === "retry")).toBe(false);
  });

  it("estoura 200 s depois da 2ª tentativa: não começa a 2ª refação e escolhe a melhor", async () => {
    const payload = makePayload();
    const r1 = researchCom("R1");
    const r2 = researchCom("R2");
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const score65 = makeAssessment({
      identidade_empresa: 4,
      aderencia_segmento_pais: 3,
      coerencia: 3,
      clareza: 3,
      fontes_verificaveis: 3,
      relevancia_diagnostico: 3,
    });
    const score60 = makeAssessment(
      Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3])),
    );
    let relogio = 0;
    // 1ª tentativa fecha em 150 s (refaz); 2ª tentativa fecha em 300 s (> 200 s).
    const judge = vi
      .fn()
      .mockImplementationOnce(async () => {
        relogio = 150_000;
        return score65;
      })
      .mockImplementationOnce(async () => {
        relogio = 300_000;
        return score60;
      });
    const eventos: ResearchReviewEvent[] = [];

    const result = await runResearchWithReview(
      {
        research: researchFn,
        judge,
        maxRetries: 2,
        now: () => relogio,
        onEvent: (event) => {
          eventos.push(event);
        },
      },
      payload,
    );

    expect(researchFn).toHaveBeenCalledTimes(2);
    expect(judge).toHaveBeenCalledTimes(2);
    expect(researchFn).toHaveBeenLastCalledWith(payload, {
      feedback: expect.objectContaining({ tentativa: 2 }),
    });
    expect(eventos.filter((event) => event.type === "retry")).toHaveLength(1);
    expect(result.research).toBe(r1);
    expect(result.review.status).toBe("baixa_confianca");
    expect(result.review.tentativa_escolhida).toBe(1);
    expect(result.review.score).toBe(65);
  });
});

describe("runResearchWithReview — locale do juiz (T23)", () => {
  it("passa país e idioma resolvidos do payload ao juiz em toda tentativa", async () => {
    const base = makePayload();
    const payload: AgentPayload = {
      ...base,
      empresa: { ...base.empresa, pais: "CA", idioma: "en" },
    };
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(researchCom("R1"))
      .mockResolvedValueOnce(researchCom("R2"));
    const judge = vi
      .fn()
      .mockResolvedValueOnce(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))))
      .mockResolvedValueOnce(makeAssessment());

    await runResearchWithReview({ research: researchFn, judge, maxRetries: 2 }, payload);

    expect(judge).toHaveBeenCalledTimes(2);
    for (const [input] of judge.mock.calls) {
      expect(input.locale).toEqual({ paisNome: "Canadá", idiomaNome: "inglês" });
    }
  });

  it("payload sem país passa Brasil e português do Brasil", async () => {
    const judge = vi.fn().mockResolvedValue(makeAssessment());

    await runResearchWithReview(
      { research: vi.fn().mockResolvedValue(researchCom("R1")), judge, maxRetries: 0 },
      makePayload(),
    );

    expect(judge.mock.calls[0][0].locale).toEqual({
      paisNome: "Brasil",
      idiomaNome: "português do Brasil",
    });
  });
});

describe("runResearchWithReview — log sem o prompt do AI SDK", () => {
  function apiCallError(): Error {
    return Object.assign(new Error("Bad Request", { cause: new Error("socket hang up") }), {
      name: "AI_APICallError",
      requestBodyValues: { prompt: "Corp LTDA segredo da empresa" },
    });
  }

  it("falha do juiz loga só message e cause", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await runResearchWithReview(
      {
        research: vi.fn().mockResolvedValue(researchCom("R1")),
        judge: vi.fn().mockRejectedValue(apiCallError()),
        maxRetries: 2,
      },
      makePayload(),
    );

    const call = errorSpy.mock.calls.find((c) => String(c[0]).includes("juiz falhou"))!;
    expect(call[2]).toEqual({ message: "Bad Request", cause: "Error: socket hang up" });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("segredo da empresa");
    errorSpy.mockRestore();
  });

  it("falha do pesquisador na refação loga só message e cause", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await runResearchWithReview(
      {
        research: vi
          .fn()
          .mockResolvedValueOnce(researchCom("R1"))
          .mockRejectedValueOnce(apiCallError()),
        judge: vi
          .fn()
          .mockResolvedValue(makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3])))),
        maxRetries: 1,
      },
      makePayload(),
    );

    const call = errorSpy.mock.calls.find((c) => String(c[0]).includes("refação"))!;
    expect(call[2]).toEqual({ message: "Bad Request", cause: "Error: socket hang up" });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("segredo da empresa");
    errorSpy.mockRestore();
  });
});

describe("runResearchWithReview — concorrentes herdados da melhor tentativa (B3)", () => {
  type SecaoFake = { status: "ok" | "erro"; url?: string } | null;

  function researchComConcorrentes(
    nome: string,
    concorrentes: { status: "ok" | "erro"; url?: string },
    similares: SecaoFake = null,
  ): MarketResearch {
    const secaoSimilares =
      similares === null
        ? []
        : [
            {
              key: "concorrentes_similares" as const,
              query: `similares ${nome}`,
              status: similares.status,
              results: similares.url
                ? [{ title: `Similar ${nome}`, url: similares.url, snippet: nome }]
                : [],
              ...(similares.status === "erro" ? { error: "findSimilar indisponível" } : {}),
            },
          ];

    return {
      empresa: { segmento: "Indústria", faturamento: null, funcionarios: null, nome },
      sections: [
        {
          key: "mercado",
          query: `mercado ${nome}`,
          status: "ok",
          results: [{ title: `Mercado ${nome}`, url: `https://mercado-${nome}.com`, snippet: nome }],
        },
        {
          key: "concorrentes",
          query: `concorrentes ${nome}`,
          status: concorrentes.status,
          results: concorrentes.url
            ? [{ title: `Concorrente ${nome}`, url: concorrentes.url, snippet: nome }]
            : [],
          ...(concorrentes.status === "erro" ? { error: "tempo esgotado" } : {}),
        },
        ...secaoSimilares,
      ],
      sources: [concorrentes.url, similares?.url].filter(
        (url): url is string => typeof url === "string",
      ),
    };
  }

  const score60 = () => makeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3])));
  const score65 = () =>
    makeAssessment({
      identidade_empresa: 4,
      aderencia_segmento_pais: 3,
      coerencia: 3,
      clareza: 3,
      fontes_verificaveis: 3,
      relevancia_diagnostico: 3,
    });

  it("melhor tentativa sem concorrentes ok herda a seção ok de outra tentativa", async () => {
    const r1 = researchComConcorrentes("R1", { status: "ok", url: "https://concorrente-r1.com" });
    const r2 = researchComConcorrentes("R2", { status: "erro" });
    const r3 = researchComConcorrentes("R3", { status: "erro" });
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(r1)
      .mockResolvedValueOnce(r2)
      .mockResolvedValueOnce(r3);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(score60())
      .mockResolvedValueOnce(score65())
      .mockResolvedValueOnce(score60());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 2 },
      makePayload(),
    );

    expect(result.review.tentativa_escolhida).toBe(2);
    const conc = result.research.sections.find((section) => section.key === "concorrentes")!;
    expect(conc.status).toBe("ok");
    expect(conc.results.map((r) => r.url)).toEqual(["https://concorrente-r1.com"]);
    expect(result.research.sections.filter((s) => s.key === "concorrentes")).toHaveLength(1);
    expect(result.research.sections.find((s) => s.key === "mercado")!.query).toBe("mercado R2");
    expect(result.research.sources).toContain("https://concorrente-r1.com");
  });

  it("melhor tentativa com concorrentes ok é devolvida intacta", async () => {
    const r1 = researchComConcorrentes("R1", { status: "ok", url: "https://concorrente-r1.com" });
    const r2 = researchComConcorrentes("R2", { status: "ok", url: "https://concorrente-r2.com" });
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(score60())
      .mockResolvedValueOnce(score65());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 1 },
      makePayload(),
    );

    expect(result.research).toBe(r2);
    expect(
      result.research.sections.find((section) => section.key === "concorrentes")!.results[0].url,
    ).toBe("https://concorrente-r2.com");
  });

  it("sem nenhuma tentativa com concorrentes ok devolve a melhor como está", async () => {
    const r1 = researchComConcorrentes("R1", { status: "erro" });
    const r2 = researchComConcorrentes("R2", { status: "erro" });
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(score60())
      .mockResolvedValueOnce(score65());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 1 },
      makePayload(),
    );

    expect(result.research).toBe(r2);
    expect(
      result.research.sections.find((section) => section.key === "concorrentes")!.status,
    ).toBe("erro");
  });

  it("herda concorrentes e concorrentes_similares ok quando a melhor tem as duas com erro", async () => {
    const r1 = researchComConcorrentes(
      "R1",
      { status: "ok", url: "https://concorrente-r1.com" },
      { status: "ok", url: "https://similar-r1.com" },
    );
    const r2 = researchComConcorrentes(
      "R2",
      { status: "erro" },
      { status: "erro" },
    );
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(score60())
      .mockResolvedValueOnce(score65());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 1 },
      makePayload(),
    );

    expect(result.review.tentativa_escolhida).toBe(2);
    const conc = result.research.sections.find((s) => s.key === "concorrentes")!;
    const sim = result.research.sections.find((s) => s.key === "concorrentes_similares")!;
    expect(conc.status).toBe("ok");
    expect(sim.status).toBe("ok");
    expect(conc.results[0].url).toBe("https://concorrente-r1.com");
    expect(sim.results[0].url).toBe("https://similar-r1.com");
    expect(result.research.sections.find((s) => s.key === "mercado")!.query).toBe("mercado R2");
    expect(result.research.sources).toEqual(
      expect.arrayContaining(["https://concorrente-r1.com", "https://similar-r1.com"]),
    );
  });

  it("herda concorrentes_similares ok mesmo quando a melhor não tem a seção", async () => {
    const r1 = researchComConcorrentes(
      "R1",
      { status: "ok", url: "https://concorrente-r1.com" },
      { status: "ok", url: "https://similar-r1.com" },
    );
    const r2 = researchComConcorrentes("R2", { status: "ok", url: "https://concorrente-r2.com" });
    const researchFn = vi.fn().mockResolvedValueOnce(r1).mockResolvedValueOnce(r2);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(score60())
      .mockResolvedValueOnce(score65());

    const result = await runResearchWithReview(
      { research: researchFn, judge, maxRetries: 1 },
      makePayload(),
    );

    expect(result.research.sections.find((s) => s.key === "concorrentes")!.results[0].url).toBe(
      "https://concorrente-r2.com",
    );
    expect(
      result.research.sections.find((s) => s.key === "concorrentes_similares")!.results[0].url,
    ).toBe("https://similar-r1.com");
  });
});
