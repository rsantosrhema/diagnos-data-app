import { beforeEach, describe, expect, it, vi } from "vitest";
import { createResearcherAgent } from "./researcher";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { ResearchFeedback } from "./types";
import type { Exa } from "exa-js";

function makePayload(overrides: Partial<AgentPayload> = {}): AgentPayload {
  return {
    versao: "1.0",
    solicitante: { nome: "João Silva", cargo: "CTO" },
    empresa: {
      nome: "Corp LTDA",
      porte: "51 a 200",
      segmento: "Indústria",
      funcionarios: "51 a 200",
      faturamento: "R$ 5 a 50 milhões",
    },
    contexto: {},
    perfil_empresa: {},
    respostas: [],
    resposta_comercial: { pergunta: "Q?", resposta: "Até R$ 50 mil" },
    score: { valor: 2.1, faixa: "Emergente", descricao: "Início" },
    risco: { dimensao_id: "d01", nivel: 2 },
    desequilibrio: false,
    consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-23T12:00:00Z" },
    ...overrides,
  };
}

function makeFeedback(overrides: Partial<ResearchFeedback> = {}): ResearchFeedback {
  return {
    tentativa: 2,
    instrucoes: "refazer",
    problemas: [],
    criterios_reprovados: ["identidade_empresa"],
    queries_sugeridas: [],
    descartar_fontes: [],
    ...overrides,
  };
}

describe("researcher com feedback do juiz", () => {
  let searchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    searchMock = vi.fn().mockResolvedValue({ results: [] });
  });

  function agent() {
    return createResearcherAgent({ exa: { search: searchMock } as unknown as Pick<Exa, "search"> });
  }

  it("sem options usa exatamente as queries padrão", async () => {
    const semOptions = await agent().run(makePayload());
    const queriesSemOptions = searchMock.mock.calls.map((c) => c[0]);

    searchMock.mockClear();
    const comOptionsVazio = await agent().run(makePayload(), {});
    const queriesComOptions = searchMock.mock.calls.map((c) => c[0]);

    expect(queriesComOptions).toEqual(queriesSemOptions);
    expect(comOptionsVazio.sections.map((s) => s.query)).toEqual(
      semOptions.sections.map((s) => s.query),
    );
  });

  it("substitui só a query da seção de mesma key", async () => {
    const research = await agent().run(
      makePayload(),
      {
        feedback: makeFeedback({
          queries_sugeridas: [
            { key: "concorrentes", query: "Grupo Silva varejo Recife concorrentes" },
          ],
        }),
      },
    );

    expect(searchMock).toHaveBeenCalledWith(
      "Grupo Silva varejo Recife concorrentes",
      expect.objectContaining({ type: "auto" }),
    );
    expect(research.sections.find((s) => s.key === "concorrentes")!.query).toBe(
      "Grupo Silva varejo Recife concorrentes",
    );
    expect(research.sections.map((s) => s.key)).toEqual([
      "mercado",
      "uso_dados",
      "indicadores",
      "concorrentes",
    ]);

    // A busca de identidade da F2 (category "company") não é seção nem aceita sugestão.
    const queriesChamadas = searchMock.mock.calls
      .filter(([, options]) => (options as { category?: string }).category !== "company")
      .map((c) => c[0] as string);
    expect(queriesChamadas).toHaveLength(4);
    expect(
      queriesChamadas.filter((q) => q === "Grupo Silva varejo Recife concorrentes"),
    ).toHaveLength(1);
  });

  it("descarta a sugestão de concorrentes com o nome da empresa em nao_encontrada (A-4)", async () => {
    const research = await agent().run(makePayload(), {
      feedback: makeFeedback({
        queries_sugeridas: [{ key: "concorrentes", query: "Corp LTDA concorrentes em Recife" }],
      }),
    });

    const queries = searchMock.mock.calls.map((c) => c[0] as string);
    expect(queries).not.toContain("Corp LTDA concorrentes em Recife");
    const conc = research.sections.find((s) => s.key === "concorrentes")!;
    expect(conc.query).toBe(
      "principais empresas de Indústria em Brasil — leading Indústria companies in Brasil",
    );
  });

  it("usa a sugestão de concorrentes com o nome da empresa quando a identidade é confirmada", async () => {
    searchMock.mockImplementation((query: string) =>
      Promise.resolve({
        results: query.startsWith('"Corp LTDA"')
          ? [
              {
                title: "Corp LTDA Indústria",
                url: "https://corp.com.br",
                text: "Corp LTDA, indústria metalúrgica",
              },
            ]
          : [],
      }),
    );

    const research = await agent().run(makePayload(), {
      feedback: makeFeedback({
        queries_sugeridas: [{ key: "concorrentes", query: "Corp LTDA concorrentes em Recife" }],
      }),
    });

    expect(research.identidade?.status).not.toBe("nao_encontrada");
    const conc = research.sections.find((s) => s.key === "concorrentes")!;
    expect(conc.query).toBe("Corp LTDA concorrentes em Recife");
  });

  it("não usa a sugestão quando não há nome nem perfil e mantém a seção como erro (B3)", async () => {
    const research = await agent().run(
      makePayload({ empresa: { ...makePayload().empresa, nome: null } }),
      {
        feedback: makeFeedback({
          queries_sugeridas: [{ key: "concorrentes", query: "não deve ser chamada" }],
        }),
      },
    );

    expect(searchMock).toHaveBeenCalledTimes(3);
    expect(research.sections.map((s) => s.key)).toEqual([
      "mercado",
      "uso_dados",
      "indicadores",
      "concorrentes",
    ]);
    expect(research.sections.find((s) => s.key === "concorrentes")?.status).toBe("erro");
    expect(searchMock.mock.calls.map((c) => c[0])).not.toContain("não deve ser chamada");
  });

  it("remove dos resultados e de sources as fontes descartadas", async () => {
    searchMock.mockResolvedValue({
      results: [
        { title: "Errada", url: "https://errada.com", highlights: ["ruído"] },
        { title: "Certa", url: "https://certa.com", highlights: ["útil"] },
      ],
    });

    const research = await agent().run(makePayload(), {
      feedback: makeFeedback({ descartar_fontes: ["https://errada.com"] }),
    });

    for (const section of research.sections) {
      expect(section.results.map((r) => r.url)).not.toContain("https://errada.com");
    }
    expect(research.sources).toEqual(["https://certa.com"]);
  });
});

describe("researcher com feedback do juiz — pesquisador da F2 (T24)", () => {
  const PLANO = {
    identidade_confere: "incerto",
    justificativa_identidade: "sem evidência",
    perguntas: [
      { tema: "Regulação", pergunta: "Qual a regulação?", query: "regulação indústria Brasil 2026" },
      { tema: "Tendências", pergunta: "Quais tendências?", query: "tendências dados indústria 2026" },
      { tema: "Benchmark", pergunta: "Qual o benchmark?", query: "benchmark dados indústria 2026" },
    ],
  };
  const LACUNAS = {
    achados: [],
    lacunas: [],
    novas_buscas: [{ tema: "Custos", pergunta: "Qual o custo?", query: "custo dados indústria 2026" }],
  };
  const SINTESE = {
    achados: [
      { tema: "Regulação", pergunta: "Qual a regulação?", achado: "Achado da fonte boa.", fontes: ["https://boa.com"] },
      { tema: "Custos", pergunta: "Qual o custo?", achado: "Achado da fonte descartada.", fontes: ["https://errada.com"] },
    ],
    lacunas: [],
  };

  function deepAgent(searchMock: ReturnType<typeof vi.fn>) {
    const prompts: string[] = [];
    const generate = vi.fn(async ({ prompt }: { prompt: string }) => {
      prompts.push(prompt);
      const json = prompt.includes("Planeje a pesquisa profunda")
        ? PLANO
        : prompt.includes("Analise as evidências coletadas")
          ? LACUNAS
          : SINTESE;
      return { text: JSON.stringify(json), finishReason: "stop" };
    });
    const agent = createResearcherAgent({
      exa: { search: searchMock } as unknown as Pick<Exa, "search">,
      llm: {} as never,
      generate: generate as never,
      loadSkill: () => ({ metodologia: "deep-research@1", conteudo: "metodologia" }),
      loadSegmentSkill: () => "skill",
      log: () => {},
    });
    return { agent, prompts };
  }

  function resultadosMistos() {
    return Promise.resolve({
      results: [
        { title: "Errada", url: "https://errada.com", text: "ruído", highlights: ["ruído"] },
        { title: "Boa", url: "https://boa.com", text: "útil", highlights: ["útil"] },
      ],
    });
  }

  it("leva o feedback aos prompts de planejamento e lacunas e marca feedback_aplicado", async () => {
    const searchMock = vi.fn(resultadosMistos);
    const { agent, prompts } = deepAgent(searchMock);

    const research = await agent.run(makePayload(), {
      feedback: makeFeedback({ instrucoes: "buscar concorrentes locais de Corp" }),
    });

    const planner = prompts.find((p) => p.includes("Planeje a pesquisa profunda"))!;
    const gaps = prompts.find((p) => p.includes("Analise as evidências coletadas"))!;
    expect(planner).toContain("buscar concorrentes locais de Corp");
    expect(gaps).toContain("buscar concorrentes locais de Corp");
    expect(research.aprofundamento?.feedback_aplicado).toBe(true);
  });

  it("fonte descartada não chega às evidências do LLM, aos achados nem a sources", async () => {
    const searchMock = vi.fn(resultadosMistos);
    const { agent, prompts } = deepAgent(searchMock);

    const research = await agent.run(makePayload(), {
      feedback: makeFeedback({ descartar_fontes: ["https://errada.com"] }),
    });

    for (const prompt of prompts) {
      expect(prompt).not.toContain("<evidencias_web>\n[1] Errada");
      expect(prompt).not.toMatch(/\(https:\/\/errada\.com\)/);
    }
    const achados = research.aprofundamento!.achados;
    expect(achados.flatMap((a) => a.fontes)).not.toContain("https://errada.com");
    expect(achados.map((a) => a.achado)).toContain("Achado da fonte boa.");
    expect(research.sources).not.toContain("https://errada.com");
    for (const consulta of research.aprofundamento!.consultas) {
      expect(consulta.resultados.map((r) => r.url)).not.toContain("https://errada.com");
    }
  });

  it("query sugerida é sanitizada antes de ir ao Exa", async () => {
    const searchMock = vi.fn().mockResolvedValue({ results: [] });

    await createResearcherAgent({
      exa: { search: searchMock } as unknown as Pick<Exa, "search">,
    }).run(makePayload(), {
      feedback: makeFeedback({
        queries_sugeridas: [{ key: "mercado", query: "dados\nindústria\u0001 \"Recife\"" }],
      }),
    });

    const queries = searchMock.mock.calls.map((c) => c[0] as string);
    expect(queries).toContain("dados indústria Recife");
    for (const query of queries) {
      expect(query).not.toMatch(/[\n\r\u0000-\u001F]/);
    }
  });

  it("feedback fora do contrato não troca queries nem descarta fontes", async () => {
    const semFeedback = vi.fn().mockResolvedValue({ results: [] });
    await createResearcherAgent({
      exa: { search: semFeedback } as unknown as Pick<Exa, "search">,
    }).run(makePayload());

    const comFeedbackInvalido = vi.fn().mockResolvedValue({ results: [] });
    await createResearcherAgent({
      exa: { search: comFeedbackInvalido } as unknown as Pick<Exa, "search">,
    }).run(makePayload(), {
      feedback: { queries_sugeridas: [{ key: "mercado", query: "não deve ser usada" }] },
    });

    expect(comFeedbackInvalido.mock.calls.map((c) => c[0])).toEqual(
      semFeedback.mock.calls.map((c) => c[0]),
    );
  });

  it("loga uma linha com as issues ao descartar feedback fora do contrato (M-2)", async () => {
    const log = vi.fn();
    const searchMock = vi.fn().mockResolvedValue({ results: [] });

    await createResearcherAgent({
      exa: { search: searchMock } as unknown as Pick<Exa, "search">,
      log,
    }).run(makePayload(), {
      feedback: makeFeedback({ tentativa: 1 }),
    });

    const descartes = log.mock.calls
      .map(([line]) => String(line))
      .filter((line) => line.includes("feedback do juiz descartado"));

    expect(descartes).toHaveLength(1);
    expect(descartes[0]).toContain("tentativa");
  });

  it("query sugerida para lead estrangeiro mantém userLocation do país (F1)", async () => {
    const searchMock = vi.fn().mockResolvedValue({ results: [] });

    await createResearcherAgent({
      exa: { search: searchMock } as unknown as Pick<Exa, "search">,
    }).run(
      makePayload({ empresa: { ...makePayload().empresa, pais: "CA", cidade: "Toronto" } }),
      {
        feedback: makeFeedback({
          queries_sugeridas: [{ key: "concorrentes", query: "Indústria competitors Toronto" }],
        }),
      },
    );

    const chamada = searchMock.mock.calls.find((c) => c[0] === "Indústria competitors Toronto");
    expect(chamada?.[1]).toEqual(expect.objectContaining({ userLocation: "CA" }));
    for (const [, options] of searchMock.mock.calls) {
      expect(options).toEqual(expect.objectContaining({ userLocation: "CA" }));
    }
  });
});
