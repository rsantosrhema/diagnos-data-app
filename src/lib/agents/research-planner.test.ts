import { describe, it, expect, vi } from "vitest";
import type { LanguageModel } from "ai";
import type { Mock } from "vitest";
import {
  achadoBrutoSchema,
  createResearchPlanner,
  gapAnalysisSchema,
  perguntaPlanoSchema,
  researchPlanSchema,
  sanitizePlannedQueries,
  synthesisSchema,
  type GenerateFn,
} from "./research-planner";
import { LlmJsonError } from "./llm-json";
import { RESEARCHER_SYSTEM_PROMPT } from "./research-prompts";

const llm = {} as LanguageModel;

type MockGenerate = Mock<GenerateFn>;

function fakeGenerate(...responses: Array<{ text: string; finishReason?: string }>): MockGenerate {
  const fn = vi.fn();
  for (const response of responses) {
    fn.mockResolvedValueOnce({
      text: response.text,
      finishReason: response.finishReason ?? "stop",
    });
  }
  return fn as unknown as MockGenerate;
}

const PERGUNTA = {
  tema: "Regulação de dados no setor",
  pergunta: "Quais obrigações regulatórias afetam o setor?",
  query: "regulamentação de dados indústria Brasil 2026",
};

const ACHADO = {
  tema: PERGUNTA.tema,
  pergunta: PERGUNTA.pergunta,
  achado: "O setor tem obrigações crescentes de proteção de dados.",
  fontes: ["https://exemplo.com/fonte"],
};

const PERGUNTA_2 = {
  tema: "Tendências de dados",
  pergunta: "Quais tendências de dados movem o setor?",
  query: "tendências de dados indústria Brasil 2026",
};

const PERGUNTA_3 = {
  tema: "Benchmark de dados",
  pergunta: "Qual o benchmark de maturidade do setor?",
  query: "benchmark maturidade de dados indústria Brasil 2026",
};

const PLAN_PAYLOAD = {
  identidade_confere: "sim",
  justificativa_identidade: "Nome, segmento e porte coincidem com o candidato.",
  perguntas: [PERGUNTA, PERGUNTA_2, PERGUNTA_3],
};

const GAPS_PAYLOAD = {
  achados: [ACHADO],
  lacunas: ["Não foi encontrada evidência sobre orçamento de dados."],
  novas_buscas: [
    {
      tema: "Orçamento de dados",
      pergunta: "Qual o orçamento típico de dados no setor?",
      query: "orçamento dados indústria Brasil",
    },
  ],
};

const SYNTHESIS_PAYLOAD = {
  achados: [ACHADO],
  lacunas: ["Permanece sem resposta o investimento em IA."],
};

function plannerWith(generate: MockGenerate) {
  return createResearchPlanner({ llm, generate: generate as unknown as GenerateFn });
}

describe("createResearchPlanner", () => {
  it("plan retorna o objeto validado pelo schema", async () => {
    const generate = fakeGenerate({ text: JSON.stringify(PLAN_PAYLOAD) });

    const plan = await plannerWith(generate).plan("planeje a pesquisa");

    expect(plan).toEqual(PLAN_PAYLOAD);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("plan repete a chamada e falha quando o LLM devolve menos de 3 perguntas", async () => {
    const duas = { ...PLAN_PAYLOAD, perguntas: [PERGUNTA, PERGUNTA_2] };
    const generate = fakeGenerate(
      { text: JSON.stringify(duas) },
      { text: JSON.stringify(duas) },
    );

    await expect(plannerWith(generate).plan("planeje a pesquisa")).rejects.toBeInstanceOf(
      LlmJsonError,
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("plan lança LlmJsonError após exatamente 2 tentativas com JSON inválido", async () => {
    const generate = fakeGenerate({ text: "não é json" }, { text: "não é json" });

    await expect(plannerWith(generate).plan("planeje a pesquisa")).rejects.toBeInstanceOf(
      LlmJsonError,
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("plan, gaps e synthesize enviam system, maxOutputTokens 8000 e o modelo injetado", async () => {
    const cases = [
      { payload: PLAN_PAYLOAD, run: (planner: ReturnType<typeof plannerWith>) => planner.plan("p") },
      { payload: GAPS_PAYLOAD, run: (planner: ReturnType<typeof plannerWith>) => planner.gaps("p") },
      {
        payload: SYNTHESIS_PAYLOAD,
        run: (planner: ReturnType<typeof plannerWith>) => planner.synthesize("p"),
      },
    ];

    for (const testCase of cases) {
      const generate = fakeGenerate({ text: JSON.stringify(testCase.payload) });
      await testCase.run(plannerWith(generate));

      const options = generate.mock.calls[0][0];
      expect(options.maxOutputTokens).toBe(8000);
      expect(options.system).toBe(RESEARCHER_SYSTEM_PROMPT);
      expect(options.model).toBe(llm);
    }
  });

  it("gaps retorna o objeto validado pelo schema", async () => {
    const generate = fakeGenerate({ text: JSON.stringify(GAPS_PAYLOAD) });

    const gaps = await plannerWith(generate).gaps("analise as evidências");

    expect(gaps).toEqual(GAPS_PAYLOAD);
  });

  it("synthesize retorna o objeto validado pelo schema", async () => {
    const generate = fakeGenerate({ text: JSON.stringify(SYNTHESIS_PAYLOAD) });

    const synthesis = await plannerWith(generate).synthesize("consolide os achados");

    expect(synthesis).toEqual(SYNTHESIS_PAYLOAD);
  });
});

describe("sanitizePlannedQueries", () => {
  it("limita a quantidade e preserva a ordem", () => {
    const perguntas = Array.from({ length: 7 }, (_, index) => ({
      tema: `tema ${index}`,
      pergunta: `pergunta ${index}`,
      query: `query ${index}`,
    }));

    const result = sanitizePlannedQueries(perguntas, 5);

    expect(result).toHaveLength(5);
    expect(result).toEqual(perguntas.slice(0, 5));
  });

  it("trunca query longa em 300 caracteres", () => {
    const original = "a".repeat(400);

    const [result] = sanitizePlannedQueries(
      [{ tema: "tema", pergunta: "pergunta", query: original }],
      5,
    );

    expect(result.query.length).toBeLessThanOrEqual(303);
    expect(result.query.startsWith(original.slice(0, 100))).toBe(true);
  });

  it("descarta query vazia e normaliza espaços internos", () => {
    const result = sanitizePlannedQueries(
      [
        { tema: "tema vazio", pergunta: "pergunta vazia", query: "   " },
        { tema: "tema\ncom quebra", pergunta: "pergunta  com\nespaços", query: "query\ncom\nquebras" },
      ],
      5,
    );

    expect(result).toHaveLength(1);
    expect(result[0].query).toBe("query com quebras");
    expect(result[0].tema).toBe("tema com quebra");
    expect(result[0].pergunta).toBe("pergunta com espaços");
  });
});

describe("schemas", () => {
  it("rejeitam chaves extras em todos os níveis", () => {
    const schemas = [
      { schema: perguntaPlanoSchema, value: PERGUNTA },
      { schema: achadoBrutoSchema, value: ACHADO },
      { schema: researchPlanSchema, value: PLAN_PAYLOAD },
      { schema: gapAnalysisSchema, value: GAPS_PAYLOAD },
      { schema: synthesisSchema, value: SYNTHESIS_PAYLOAD },
    ];

    for (const { schema, value } of schemas) {
      expect(schema.safeParse({ ...value, campo_extra: true }).success).toBe(false);
      expect(schema.safeParse(value).success).toBe(true);
    }
  });

  it("researchPlanSchema rejeita identidade_confere inválido", () => {
    expect(
      researchPlanSchema.safeParse({ ...PLAN_PAYLOAD, identidade_confere: "talvez" }).success,
    ).toBe(false);
  });

  it("researchPlanSchema exige de 3 a 5 perguntas pedidas (mínimo 3)", () => {
    expect(
      researchPlanSchema.safeParse({ ...PLAN_PAYLOAD, perguntas: [PERGUNTA] }).success,
    ).toBe(false);

    const cinco = {
      ...PLAN_PAYLOAD,
      perguntas: [PERGUNTA, PERGUNTA_2, PERGUNTA_3, PERGUNTA_2, PERGUNTA_3],
    };
    expect(researchPlanSchema.safeParse(cinco).success).toBe(true);

    const dez = {
      ...PLAN_PAYLOAD,
      perguntas: Array.from({ length: 10 }, () => PERGUNTA),
    };
    expect(researchPlanSchema.safeParse(dez).success).toBe(true);
  });
});
