import { describe, it, expect } from "vitest";
import {
  marketResearchSchema,
  marketAnalysisSchema,
  insightsBriefSchema,
  researchSectionSchema,
  researchResultSchema,
  analysisPainSchema,
  competitorContextSchema,
  insightBulletSchema,
  type MarketResearch,
  type MarketAnalysis,
  type InsightsBrief,
  judgeLlmOutputSchema,
  researchFeedbackSchema,
  researchReviewSchema,
} from "./types";

const RESEARCH_RESULT = {
  title: "Pain points de dados na Indústria",
  url: "https://exemplo.com/industria",
  snippet: "Problemas de qualidade de dados...",
};

const RESEARCH_SECTION = {
  key: "segmento" as const,
  query: "maturidade de dados indústria pt OR en",
  results: [RESEARCH_RESULT],
  status: "ok" as const,
};

const MARKET_RESEARCH: MarketResearch = {
  empresa: {
    segmento: "Indústria",
    faturamento: "R$ 5 a 50 milhões",
    funcionarios: "51 a 200",
    nome: "Corp LTDA",
  },
  sections: [RESEARCH_SECTION],
  sources: ["https://exemplo.com/industria"],
};

const MARKET_ANALYSIS: MarketAnalysis = {
  resumo: "A empresa enfrenta dores típicas do segmento.",
  dores: [
    {
      dimensao_id: "d01",
      dimensao: "Governança",
      dor: "Falta de governança de dados",
      evidencia_mercado: true,
      confianca: 0.85,
    },
  ],
  contexto_concorrentes: [
    { nome: "Concorrente X", contexto: "Investe em dados" },
  ],
};

const INSIGHTS_BRIEF: InsightsBrief = {
  bullets: [
    { texto: "Priorizar governança", prioridade: "alta" },
    { texto: "Investir em qualidade", prioridade: "media" },
  ],
};

describe("researchResultSchema", () => {
  it("aceita resultado válido", () => {
    expect(researchResultSchema.safeParse(RESEARCH_RESULT).success).toBe(true);
  });

  it("rejeita resultado sem url", () => {
    const { url, ...semUrl } = RESEARCH_RESULT;
    expect(researchResultSchema.safeParse(semUrl).success).toBe(false);
  });

  it("rejeita chaves extras", () => {
    expect(
      researchResultSchema.safeParse({ ...RESEARCH_RESULT, extra: true }).success,
    ).toBe(false);
  });
});

describe("researchSectionSchema", () => {
  it("aceita seção ok", () => {
    expect(researchSectionSchema.safeParse(RESEARCH_SECTION).success).toBe(true);
  });

  it("aceita seção com status erro e error", () => {
    expect(
      researchSectionSchema.safeParse({
        ...RESEARCH_SECTION,
        status: "erro",
        error: "timeout",
        results: [],
      }).success,
    ).toBe(true);
  });

  it("rejeita key fora do conjunto", () => {
    expect(
      researchSectionSchema.safeParse({ ...RESEARCH_SECTION, key: "outro" }).success,
    ).toBe(false);
  });

  it("rejeita status inválido", () => {
    expect(
      researchSectionSchema.safeParse({ ...RESEARCH_SECTION, status: "falhou" }).success,
    ).toBe(false);
  });

  it("aceita as chaves de mercado, uso_dados e indicadores", () => {
    for (const key of ["mercado", "uso_dados", "indicadores"] as const) {
      expect(researchSectionSchema.safeParse({ ...RESEARCH_SECTION, key }).success).toBe(true);
    }
  });

  it("continua aceitando pesquisa antiga com faturamento e porte", () => {
    for (const key of ["faturamento", "porte"] as const) {
      expect(researchSectionSchema.safeParse({ ...RESEARCH_SECTION, key }).success).toBe(true);
    }
  });
});

describe("marketResearchSchema", () => {
  it("aceita payload válido", () => {
    expect(marketResearchSchema.safeParse(MARKET_RESEARCH).success).toBe(true);
  });

  it("aceita empresa com campos nulos", () => {
    const { nome, ...semNome } = MARKET_RESEARCH.empresa;
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        empresa: { ...semNome, nome: null },
      }).success,
    ).toBe(true);
  });

  it("rejeita chave desconhecida", () => {
    expect(
      marketResearchSchema.safeParse({ ...MARKET_RESEARCH, outras: [] }).success,
    ).toBe(false);
  });

  it("tipo inferido é atribuível a MarketResearch", () => {
    const parsed = marketResearchSchema.parse(MARKET_RESEARCH);
    const verificado: MarketResearch = parsed;
    expect(verificado.sources).toContain("https://exemplo.com/industria");
  });

  it("aceita research sem locale (payload antigo)", () => {
    const parsed = marketResearchSchema.safeParse(MARKET_RESEARCH);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.locale).toBeUndefined();
  });

  it("aceita e preserva locale de pesquisa", () => {
    const parsed = marketResearchSchema.safeParse({
      ...MARKET_RESEARCH,
      locale: { pais: "CA", idioma: "en", idiomaBusca: "en" },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.locale).toEqual({ pais: "CA", idioma: "en", idiomaBusca: "en" });
    }
  });

  it("aceita empresa com localização e idioma que o researcher devolve (F-05)", () => {
    const parsed = marketResearchSchema.safeParse({
      ...MARKET_RESEARCH,
      empresa: {
        ...MARKET_RESEARCH.empresa,
        porte: "51 a 200",
        cidade: "Toronto",
        estado: null,
        pais: "CA",
        idioma: "en",
      },
      locale: { pais: "CA", idioma: "en", idiomaBusca: "en" },
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.empresa.pais).toBe("CA");
      expect(parsed.data.empresa.idioma).toBe("en");
    }
  });

  it("rejeita locale com chave extra (strict)", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        locale: { pais: "CA", idioma: "en", idiomaBusca: "en", extra: "x" },
      }).success,
    ).toBe(false);
  });
});

describe("analysisPainSchema", () => {
  it("aceita dor válida", () => {
    expect(analysisPainSchema.safeParse(MARKET_ANALYSIS.dores[0]).success).toBe(true);
  });

  it("rejeita confianca fora de 0-1", () => {
    expect(
      analysisPainSchema.safeParse({
        ...MARKET_ANALYSIS.dores[0],
        confianca: 1.5,
      }).success,
    ).toBe(false);
  });

  it("rejeita evidencia_mercado não booleano", () => {
    expect(
      analysisPainSchema.safeParse({
        ...MARKET_ANALYSIS.dores[0],
        evidencia_mercado: "sim",
      }).success,
    ).toBe(false);
  });
});

describe("competitorContextSchema", () => {
  it("aceita contexto de concorrente válido", () => {
    expect(
      competitorContextSchema.safeParse(MARKET_ANALYSIS.contexto_concorrentes[0]).success,
    ).toBe(true);
  });

  it("rejeita contexto sem nome", () => {
    const { nome, ...semNome } = MARKET_ANALYSIS.contexto_concorrentes[0];
    expect(competitorContextSchema.safeParse(semNome).success).toBe(false);
  });
});

describe("marketAnalysisSchema", () => {
  it("aceita payload válido", () => {
    expect(marketAnalysisSchema.safeParse(MARKET_ANALYSIS).success).toBe(true);
  });

  it("aceita listas vazias", () => {
    expect(
      marketAnalysisSchema.safeParse({ ...MARKET_ANALYSIS, dores: [], contexto_concorrentes: [] }).success,
    ).toBe(true);
  });

  it("rejeita chave desconhecida", () => {
    expect(
      marketAnalysisSchema.safeParse({ ...MARKET_ANALYSIS, extra: 1 }).success,
    ).toBe(false);
  });

  it("tipo inferido é atribuível a MarketAnalysis", () => {
    const parsed = marketAnalysisSchema.parse(MARKET_ANALYSIS);
    const verificado: MarketAnalysis = parsed;
    expect(verificado.dores).toHaveLength(1);
  });

  it("aceita análise antiga sem referencias_mercado", () => {
    const parsed = marketAnalysisSchema.safeParse(MARKET_ANALYSIS);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.referencias_mercado).toBeUndefined();
  });

  it("aceita 4 referências de mercado e recusa 5", () => {
    const referencia = { nome: "Líder do setor", contexto: "Referência nacional" };
    const quatro = Array.from({ length: 4 }, () => referencia);
    expect(
      marketAnalysisSchema.safeParse({ ...MARKET_ANALYSIS, referencias_mercado: quatro })
        .success,
    ).toBe(true);
    expect(
      marketAnalysisSchema.safeParse({
        ...MARKET_ANALYSIS,
        referencias_mercado: [...quatro, referencia],
      }).success,
    ).toBe(false);
  });

  it("aceita a seção concorrentes_similares", () => {
    expect(
      researchSectionSchema.safeParse({ ...RESEARCH_SECTION, key: "concorrentes_similares" })
        .success,
    ).toBe(true);
  });
});

describe("insightBulletSchema", () => {
  it("aceita bullet válido", () => {
    expect(insightBulletSchema.safeParse(INSIGHTS_BRIEF.bullets[0]).success).toBe(true);
  });

  it("rejeita prioridade fora do conjunto", () => {
    expect(
      insightBulletSchema.safeParse({ texto: "x", prioridade: "urgente" }).success,
    ).toBe(false);
  });
});

describe("campos opcionais do portal (back-compat)", () => {
  it("fixture antiga de dor sem campos novos continua validando", () => {
    const legado = {
      dimensao_id: "d01",
      dimensao: "Governança",
      dor: "x",
      evidencia_mercado: true,
      confianca: 0.8,
    };
    expect(analysisPainSchema.safeParse(legado).success).toBe(true);
  });

  it("dor enriquecida valida com nivel_atual, impacto_negocio e recomendacao_curta", () => {
    const enriquecida = {
      dimensao_id: "d01",
      dimensao: "Governança",
      dor: "x",
      evidencia_mercado: true,
      confianca: 0.8,
      nivel_atual: 2,
      impacto_negocio: "Decisões lentas",
      recomendacao_curta: "Definir dono de dados",
    };
    const parsed = analysisPainSchema.safeParse(enriquecida);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nivel_atual).toBe(2);
      expect(parsed.data.impacto_negocio).toBe("Decisões lentas");
      expect(parsed.data.recomendacao_curta).toBe("Definir dono de dados");
    }
  });

  it("rejeita nivel_atual fora de 1..5", () => {
    expect(
      analysisPainSchema.safeParse({
        dimensao_id: "d01",
        dimensao: "Governança",
        dor: "x",
        evidencia_mercado: true,
        confianca: 0.8,
        nivel_atual: 6,
      }).success,
    ).toBe(false);
  });

  it("trunca impacto_negocio acima de 300 chars", () => {
    const parsed = analysisPainSchema.safeParse({
      dimensao_id: "d01",
      dimensao: "Governança",
      dor: "x",
      evidencia_mercado: true,
      confianca: 0.8,
      impacto_negocio: "a".repeat(301),
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.impacto_negocio!.length).toBeLessThanOrEqual(300);
  });

  it("concorrente legado valida; enriquecido aceita url e diferencial", () => {
    const legado = { nome: "Concorrente X", contexto: "Investe em dados" };
    expect(competitorContextSchema.safeParse(legado).success).toBe(true);

    const enriquecido = {
      ...legado,
      url: "https://concorrente.com",
      diferencial: "Atua com analytics avançado",
    };
    const parsed = competitorContextSchema.safeParse(enriquecido);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.url).toBe("https://concorrente.com");
      expect(parsed.data.diferencial).toBe("Atua com analytics avançado");
    }
  });

  it("análise legada valida e mantém .strict() para chaves desconhecidas; enriched valida", () => {
    expect(marketAnalysisSchema.safeParse(MARKET_ANALYSIS).success).toBe(true);
    const enriquecida = {
      ...MARKET_ANALYSIS,
      posicionamento_setor: "Líder regional em analytics",
      oportunidade_principal: "Governança de dados como diferencial",
    };
    const parsed = marketAnalysisSchema.safeParse(enriquecida);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.posicionamento_setor).toBe("Líder regional em analytics");
      expect(parsed.data.oportunidade_principal).toBe(
        "Governança de dados como diferencial",
      );
    }
    expect(
      marketAnalysisSchema.safeParse({ ...enriquecida, extra: 1 }).success,
    ).toBe(false);
  });

  it("trunca posicionamento_setor acima de 500 chars", () => {
    const parsed = marketAnalysisSchema.safeParse({
      ...MARKET_ANALYSIS,
      posicionamento_setor: "a".repeat(501),
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.posicionamento_setor!.length).toBeLessThanOrEqual(500);
  });

  it("bullet legado valida; enriquecido aceita titulo, dimensao_ids e proximo_passo", () => {
    const legado = { texto: "Priorizar governança", prioridade: "alta" as const };
    expect(insightBulletSchema.safeParse(legado).success).toBe(true);

    const enriquecido = {
      ...legado,
      titulo: "Definir dono de dados",
      dimensao_ids: ["d01", "d02"],
      proximo_passo: "Nomear responsável em 30 dias",
    };
    const parsed = insightBulletSchema.safeParse(enriquecido);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.titulo).toBe("Definir dono de dados");
      expect(parsed.data.dimensao_ids).toEqual(["d01", "d02"]);
      expect(parsed.data.proximo_passo).toBe("Nomear responsável em 30 dias");
    }
  });

  it("trunca titulo acima de 70 chars e proximo_passo acima de 300", () => {
    const titulo = insightBulletSchema.safeParse({
      texto: "x",
      prioridade: "alta",
      titulo: "a".repeat(71),
    });
    expect(titulo.success).toBe(true);
    if (titulo.success) expect(titulo.data.titulo!.length).toBeLessThanOrEqual(70);

    const passo = insightBulletSchema.safeParse({
      texto: "x",
      prioridade: "alta",
      proximo_passo: "a".repeat(301),
    });
    expect(passo.success).toBe(true);
    if (passo.success) expect(passo.data.proximo_passo!.length).toBeLessThanOrEqual(300);
  });
});

describe("insightsBriefSchema", () => {
  it("aceita brief válido", () => {
    expect(insightsBriefSchema.safeParse(INSIGHTS_BRIEF).success).toBe(true);
  });

  it("aceita até 13 bullets", () => {
    const bullets = Array.from({ length: 13 }, (_, i) => ({
      texto: `Bullet ${i}`,
      prioridade: "media" as const,
    }));
    expect(insightsBriefSchema.safeParse({ bullets }).success).toBe(true);
  });

  it("rejeita mais de 13 bullets", () => {
    const bullets = Array.from({ length: 14 }, (_, i) => ({
      texto: `Bullet ${i}`,
      prioridade: "media" as const,
    }));
    expect(insightsBriefSchema.safeParse({ bullets }).success).toBe(false);
  });

  it("rejeita chave desconhecida", () => {
    expect(
      insightsBriefSchema.safeParse({ ...INSIGHTS_BRIEF, titulo: "x" }).success,
    ).toBe(false);
  });

  it("tipo inferido é atribuível a InsightsBrief", () => {
    const parsed = insightsBriefSchema.parse(INSIGHTS_BRIEF);
    const verificado: InsightsBrief = parsed;
    expect(verificado.bullets).toHaveLength(2);
  });
});

describe("clamp de campos opcionais longos", () => {
  it("trunca posicionamento_setor acima de 500 caracteres em vez de rejeitar a análise", () => {
    const result = marketAnalysisSchema.safeParse({
      resumo: "r",
      dores: [],
      contexto_concorrentes: [],
      posicionamento_setor: "palavra ".repeat(100),
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.posicionamento_setor!.length).toBeLessThanOrEqual(500);
  });
});

const IDENTIDADE = {
  status: "confirmada" as const,
  nome_pesquisado: "Grupo Silva",
  pontuacao: 0.85,
  sinais: ["nome" as const, "segmento" as const, "cidade" as const],
  site: "https://gruposilva.com.br",
  descricao: "Grupo Silva Supermercados — lojas em Ribeirão Preto",
  fontes: ["https://gruposilva.com.br"],
  verificacao_llm: "sim" as const,
  dominio_email: { uso: "confirmou" as const, dominio: "gruposilva.com.br" },
};

const APROFUNDAMENTO = {
  metodologia: "deep-research@1",
  rodadas: 2,
  consultas: [
    {
      rodada: 1 as const,
      tema: "Regulação",
      query: "LGPD varejo Brasil 2026",
      status: "ok" as const,
      resultados: [RESEARCH_RESULT],
    },
  ],
  achados: [
    {
      tema: "Regulação",
      pergunta: "Qual a regulação de dados do varejo?",
      achado: "A LGPD exige base legal para tratamento.",
      fontes: ["https://exemplo.com/industria"],
    },
  ],
  lacunas: ["Sem dados de investimento do setor"],
  encerramento: "completo" as const,
  feedback_aplicado: false,
  idioma: "pt-BR",
};

describe("campos de deep research em MarketResearch", () => {
  it("research antigo sem identidade nem aprofundamento continua válido", () => {
    expect(marketResearchSchema.safeParse(MARKET_RESEARCH).success).toBe(true);
  });

  it("aceita research com identidade e aprofundamento completos", () => {
    const parsed = marketResearchSchema.safeParse({
      ...MARKET_RESEARCH,
      identidade: IDENTIDADE,
      aprofundamento: APROFUNDAMENTO,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.identidade?.status).toBe("confirmada");
      expect(parsed.data.aprofundamento?.rodadas).toBe(2);
    }
  });

  it("rejeita status de identidade fora do enum", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        identidade: { ...IDENTIDADE, status: "talvez" },
      }).success,
    ).toBe(false);
  });

  it("rejeita pontuação de identidade acima de 1", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        identidade: { ...IDENTIDADE, pontuacao: 1.2 },
      }).success,
    ).toBe(false);
  });

  it("rejeita achado sem fonte", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        aprofundamento: {
          ...APROFUNDAMENTO,
          achados: [{ ...APROFUNDAMENTO.achados[0], fontes: [] }],
        },
      }).success,
    ).toBe(false);
  });

  it("rejeita mais de 2 rodadas de aprofundamento", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        aprofundamento: { ...APROFUNDAMENTO, rodadas: 3 },
      }).success,
    ).toBe(false);
  });

  it("rejeita chave extra em identidade", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        identidade: { ...IDENTIDADE, extra: true },
      }).success,
    ).toBe(false);
  });

  it("aceita identidade antiga sem origem", () => {
    const parsed = marketResearchSchema.safeParse({
      ...MARKET_RESEARCH,
      identidade: IDENTIDADE,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.identidade?.origem).toBeUndefined();
  });

  it("aceita identidade vinda do perfil com os sinais novos", () => {
    const parsed = marketResearchSchema.safeParse({
      ...MARKET_RESEARCH,
      identidade: {
        ...IDENTIDADE,
        origem: "perfil",
        sinais: ["perfil", "nome", "site", "cnpj"],
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.identidade?.origem).toBe("perfil");
  });

  it("rejeita origem de identidade fora de perfil/busca", () => {
    expect(
      marketResearchSchema.safeParse({
        ...MARKET_RESEARCH,
        identidade: { ...IDENTIDADE, origem: "x" },
      }).success,
    ).toBe(false);
  });
});

describe("judgeLlmOutputSchema", () => {
  const NOTAS = [
    "identidade_empresa",
    "aderencia_segmento_pais",
    "coerencia",
    "clareza",
    "fontes_verificaveis",
    "relevancia_diagnostico",
  ].map((criterio) => ({ criterio, nota: 4, justificativa: "sustentado pelas fontes" }));

  const OUTPUT = {
    empresa_identificada: "Corp LTDA",
    notas: NOTAS,
    problemas: [
      { criterio: "coerencia", descricao: "faturamento divergente", fonte_url: "https://a.com" },
    ],
    feedback_pesquisador: {
      instrucoes: "buscar concorrentes locais",
      queries_sugeridas: [{ key: "concorrentes", query: "Corp concorrentes Recife" }],
      descartar_fontes: ["https://errada.com"],
    },
    veredito_sugerido: "aprovado",
  };

  it("aceita um exemplo com os 6 critérios", () => {
    expect(judgeLlmOutputSchema.safeParse(OUTPUT).success).toBe(true);
  });

  it("rejeita 5 critérios", () => {
    expect(judgeLlmOutputSchema.safeParse({ ...OUTPUT, notas: NOTAS.slice(0, 5) }).success).toBe(false);
  });

  it("rejeita critério repetido", () => {
    const notas = NOTAS.map((n, i) => (i === 1 ? { ...n, criterio: NOTAS[0].criterio } : n));
    expect(judgeLlmOutputSchema.safeParse({ ...OUTPUT, notas }).success).toBe(false);
  });

  it("rejeita nota 6 e nota fracionada", () => {
    const nota6 = NOTAS.map((n, i) => (i === 0 ? { ...n, nota: 6 } : n));
    expect(judgeLlmOutputSchema.safeParse({ ...OUTPUT, notas: nota6 }).success).toBe(false);

    const notaFracionada = NOTAS.map((n, i) => (i === 0 ? { ...n, nota: 2.5 } : n));
    expect(judgeLlmOutputSchema.safeParse({ ...OUTPUT, notas: notaFracionada }).success).toBe(false);
  });

  it("rejeita chave extra na raiz e key de seção inválida", () => {
    expect(judgeLlmOutputSchema.safeParse({ ...OUTPUT, extra: true }).success).toBe(false);
    expect(
      judgeLlmOutputSchema.safeParse({
        ...OUTPUT,
        feedback_pesquisador: {
          ...OUTPUT.feedback_pesquisador,
          queries_sugeridas: [{ key: "outra", query: "q" }],
        },
      }).success,
    ).toBe(false);
  });

  it("corta mais de 4 queries sugeridas para 4", () => {
    const queries = Array.from({ length: 5 }, () => ({ key: "concorrentes", query: "q" }));
    const parsed = judgeLlmOutputSchema.safeParse({
      ...OUTPUT,
      feedback_pesquisador: { ...OUTPUT.feedback_pesquisador, queries_sugeridas: queries },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.feedback_pesquisador.queries_sugeridas).toHaveLength(4);
    }
  });

  it("aceita empresa_identificada ausente e corta problemas/descartar_fontes", () => {
    const { empresa_identificada, ...semEmpresa } = OUTPUT;
    const parsed = judgeLlmOutputSchema.safeParse({
      ...semEmpresa,
      problemas: Array.from({ length: 11 }, () => ({
        criterio: "coerencia",
        descricao: "problema",
      })),
      feedback_pesquisador: {
        ...OUTPUT.feedback_pesquisador,
        descartar_fontes: Array.from({ length: 21 }, (_, i) => `https://fonte-${i}.com`),
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.empresa_identificada).toBeNull();
      expect(parsed.data.problemas).toHaveLength(10);
      expect(parsed.data.feedback_pesquisador.descartar_fontes).toHaveLength(20);
    }
  });

  it("corta justificativa de 400 caracteres para 300 em vez de rejeitar", () => {
    const notas = NOTAS.map((n, i) =>
      i === 0 ? { ...n, justificativa: "palavra ".repeat(50) } : n,
    );
    const parsed = judgeLlmOutputSchema.safeParse({ ...OUTPUT, notas });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.notas[0].justificativa.length).toBeLessThanOrEqual(300);
    }
  });
});

describe("researchFeedbackSchema", () => {
  const FEEDBACK = {
    tentativa: 2,
    instrucoes: "refazer a busca de concorrentes",
    problemas: ["identidade da empresa não confere"],
    criterios_reprovados: ["identidade_empresa"],
    queries_sugeridas: [{ key: "concorrentes", query: "Corp concorrentes Recife" }],
    descartar_fontes: ["https://errada.com"],
  };

  it("aceita feedback válido", () => {
    expect(researchFeedbackSchema.safeParse(FEEDBACK).success).toBe(true);
  });

  it("rejeita tentativa 1, query vazia e chave extra", () => {
    expect(researchFeedbackSchema.safeParse({ ...FEEDBACK, tentativa: 1 }).success).toBe(false);
    expect(
      researchFeedbackSchema.safeParse({
        ...FEEDBACK,
        queries_sugeridas: [{ key: "concorrentes", query: "" }],
      }).success,
    ).toBe(false);
    expect(researchFeedbackSchema.safeParse({ ...FEEDBACK, extra: 1 }).success).toBe(false);
  });

  it("aceita queries sugeridas com as chaves sobre o mercado do cliente", () => {
    for (const key of ["uso_dados", "mercado", "indicadores"] as const) {
      expect(
        researchFeedbackSchema.safeParse({
          ...FEEDBACK,
          queries_sugeridas: [{ key, query: "q" }],
        }).success,
      ).toBe(true);
    }
  });
});

describe("researchReviewSchema", () => {
  const REVIEW = {
    versao_rubrica: "juiz-mercado@1",
    status: "aprovado",
    tentativas: 1,
    tentativa_escolhida: 1,
    score: 80,
    limiar: 70,
    notas: [{ criterio: "identidade_empresa", nota: 4, justificativa: "ok" }],
    problemas: [],
    historico: [{ tentativa: 1, score: 80, aprovado: true }],
    modelo: "modelo-forte",
    esforco: "high",
  };

  it("aceita os três status", () => {
    for (const status of ["aprovado", "baixa_confianca", "nao_avaliado"]) {
      expect(researchReviewSchema.safeParse({ ...REVIEW, status }).success).toBe(true);
    }
  });

  it("aceita score null com notas vazias", () => {
    expect(
      researchReviewSchema.safeParse({
        ...REVIEW,
        status: "nao_avaliado",
        score: null,
        notas: [],
        modelo: null,
        esforco: null,
      }).success,
    ).toBe(true);
  });

  it("rejeita status desconhecido", () => {
    expect(researchReviewSchema.safeParse({ ...REVIEW, status: "ok" }).success).toBe(false);
  });
});
