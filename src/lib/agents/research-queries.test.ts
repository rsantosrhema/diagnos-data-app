import { describe, it, expect } from "vitest";
import {
  buildMarketQueries,
  buildProfileCompetitorsQuery,
  identityConfirmed,
  profileForMarket,
  sanitizeQueryPart,
  siteContentRead,
  usableProfile,
} from "./research-queries";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { AgentBusinessProfile, BusinessProfile } from "@/lib/business-profile/schema";
import type { ResearchLocale } from "./research-locale";
import { QUERY_LANGUAGES, QUERY_TEMPLATES } from "./research-query-templates";

const LOCALE_BR: ResearchLocale = {
  pais: "BR",
  paisNome: "Brasil",
  paisNomeBusca: "Brasil",
  idioma: "pt-BR",
  idiomaNome: "português",
  idiomaBusca: "pt",
  isBrasil: true,
};

const LOCALE_AR: ResearchLocale = {
  pais: "AR",
  paisNome: "Argentina",
  paisNomeBusca: "Argentina",
  idioma: "es",
  idiomaNome: "espanhol",
  idiomaBusca: "es",
  isBrasil: false,
};

const LOCALE_JP: ResearchLocale = {
  pais: "JP",
  paisNome: "Japão",
  paisNomeBusca: "Japan",
  idioma: "ja",
  idiomaNome: "japonês",
  idiomaBusca: "en",
  isBrasil: false,
};

const PERFIL: BusinessProfile = {
  descricao_curta: "Distribuidora atacadista de alimentos e bebidas para o varejo.",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "distribuição atacadista de alimentos",
  o_que_vende: ["alimentos", "bebidas", "limpeza"],
  publico: "B2B",
  clientes_alvo: "supermercados e mercearias",
  canais: ["venda direta", "representantes"],
  palavras_chave_mercado: ["atacado alimentar", "food service"],
  tipos_concorrente: ["distribuidoras atacadistas"],
};

function perfilNegocio(
  overrides: Partial<AgentBusinessProfile> = {},
  perfil: Partial<BusinessProfile> = {},
): AgentBusinessProfile {
  return {
    perfil: { ...PERFIL, ...perfil },
    identidade: {
      status: "confirmada",
      confianca: 0.85,
      justificativa: "Site e CNPJ descrevem o mesmo negócio.",
      fontes_coerentes: ["site", "cnpj"],
      alertas: [],
    },
    cnpj: null,
    site: "https://www.empresa.com.br",
    editado_pelo_gerente: false,
    confirmado_em: "2026-12-08T12:00:00Z",
    ...overrides,
  };
}

function makePayload(overrides: Partial<AgentPayload> = {}): AgentPayload {
  return {
    versao: "1.0",
    solicitante: { nome: "Ana", cargo: "Diretora" },
    empresa: {
      nome: "Grupo Silva",
      porte: "51 a 200",
      segmento: "Varejo",
      funcionarios: "51 a 200",
      faturamento: "R$ 5 a 50 milhões",
      cidade: "São Paulo",
      estado: "SP",
      dominio_email: "gruposilva.com.br",
    },
    contexto: {},
    perfil_empresa: {},
    respostas: [
      {
        dimensao_id: "d01",
        dimensao: "Governança",
        pergunta: "Como a empresa governa dados?",
        nivel: 2,
        peso: 10,
        resposta: "Ad hoc",
      },
    ],
    resposta_comercial: { pergunta: "Qual a faixa de investimento?", resposta: "Até R$ 50 mil" },
    score: { valor: 2.1, faixa: "Emergente", descricao: "Início" },
    risco: { dimensao_id: "d01", nivel: 2 },
    desequilibrio: false,
    consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-23T12:00:00Z" },
    ...overrides,
  };
}

describe("sanitizeQueryPart", () => {
  it("remove aspas e quebra de linha, mantendo uma linha só", () => {
    expect(sanitizeQueryPart('distribuição "atacadista"\nde alimentos', 120)).toBe(
      "distribuição atacadista de alimentos",
    );
  });

  it("devolve null para vazio e para não-string", () => {
    expect(sanitizeQueryPart("   ", 10)).toBeNull();
    expect(sanitizeQueryPart(null)).toBeNull();
    expect(sanitizeQueryPart(undefined)).toBeNull();
  });

  it("corta no limite máximo recebido", () => {
    const saida = sanitizeQueryPart("a".repeat(200), 50);
    expect(saida?.length).toBeLessThanOrEqual(53);
  });

  it("corta em fronteira de palavra, sem reticências e sem partir a palavra (N2)", () => {
    const fonte = "representação comercial e assessoria de vendas para pequenas e médias empresas";
    const saida = sanitizeQueryPart(fonte, 40);

    expect(saida).not.toBeNull();
    expect(saida!.length).toBeLessThanOrEqual(40);
    expect(saida).not.toContain("...");
    expect(fonte.startsWith(saida!)).toBe(true);
    expect([" ", undefined]).toContain(fonte[saida!.length] as string | undefined);
    expect(saida!.endsWith(" ")).toBe(false);
  });

  it("corta sem reticências até quando não há espaço para quebrar", () => {
    const saida = sanitizeQueryPart("palavramuitolongasemespaco".repeat(10), 20);

    expect(saida).toBe("palavramuitolongasem");
  });
});

describe("profileForMarket e identityConfirmed (B4)", () => {
  it("profileForMarket sempre devolve o perfil confirmado, mesmo com identidade fraca", () => {
    for (const status of ["confirmada", "provavel", "divergente", "insuficiente"] as const) {
      const payload = makePayload({
        perfil_negocio: perfilNegocio({
          identidade: { ...perfilNegocio().identidade, status },
        }),
      });
      expect(profileForMarket(payload)?.identidade.status).toBe(status);
    }

    expect(profileForMarket(makePayload())).toBeNull();
  });

  it("identityConfirmed só vale para identidade confirmada ou provável", () => {
    for (const status of ["confirmada", "provavel"] as const) {
      expect(
        identityConfirmed(
          makePayload({
            perfil_negocio: perfilNegocio({
              identidade: { ...perfilNegocio().identidade, status },
            }),
          }),
        ),
      ).toBe(true);
    }

    for (const status of ["divergente", "insuficiente"] as const) {
      expect(
        identityConfirmed(
          makePayload({
            perfil_negocio: perfilNegocio({
              identidade: { ...perfilNegocio().identidade, status },
            }),
          }),
        ),
      ).toBe(false);
    }

    expect(identityConfirmed(makePayload())).toBe(false);
  });

  it("siteContentRead só aceita site com sinal de conteúdo lido", () => {
    expect(siteContentRead(perfilNegocio())).toBe(true);
    expect(
      siteContentRead(
        perfilNegocio({
          identidade: {
            ...perfilNegocio().identidade,
            status: "divergente",
            fontes_coerentes: ["cnpj", "frase"],
          },
        }),
      ),
    ).toBe(false);
    expect(
      siteContentRead(
        perfilNegocio({
          identidade: {
            ...perfilNegocio().identidade,
            status: "insuficiente",
            fontes_coerentes: ["frase"],
          },
        }),
      ),
    ).toBe(false);
    expect(
      siteContentRead(
        perfilNegocio({
          identidade: {
            ...perfilNegocio().identidade,
            status: "divergente",
            fontes_coerentes: ["site", "frase"],
          },
        }),
      ),
    ).toBe(true);
    expect(siteContentRead(perfilNegocio({ site: null }))).toBe(false);
    expect(siteContentRead(null)).toBe(false);
  });
});

describe("usableProfile", () => {
  it("aceita identidade confirmada e provável", () => {
    expect(usableProfile(makePayload({ perfil_negocio: perfilNegocio() }))).not.toBeNull();
    expect(
      usableProfile(
        makePayload({
          perfil_negocio: perfilNegocio({
            identidade: { ...perfilNegocio().identidade, status: "provavel" },
          }),
        }),
      ),
    ).not.toBeNull();
  });

  it("rejeita identidade divergente, insuficiente e ausência de perfil", () => {
    expect(
      usableProfile(
        makePayload({
          perfil_negocio: perfilNegocio({
            identidade: { ...perfilNegocio().identidade, status: "divergente" },
          }),
        }),
      ),
    ).toBeNull();
    expect(
      usableProfile(
        makePayload({
          perfil_negocio: perfilNegocio({
            identidade: { ...perfilNegocio().identidade, status: "insuficiente" },
          }),
        }),
      ),
    ).toBeNull();
    expect(usableProfile(makePayload())).toBeNull();
  });
});

describe("buildMarketQueries", () => {
  it("monta as 3 queries PT do design a partir do perfil", () => {
    const queries = buildMarketQueries(
      makePayload({ perfil_negocio: perfilNegocio() }),
      LOCALE_BR,
      2026,
    );

    expect(queries).toEqual([
      {
        key: "mercado",
        query:
          "mercado de distribuição atacadista de alimentos no Brasil: tamanho, crescimento e tendências 2026",
      },
      {
        key: "uso_dados",
        query:
          "como empresas de distribuição atacadista de alimentos usam dados, BI e analytics (atacado alimentar, food service): casos e desafios",
      },
      {
        key: "indicadores",
        query:
          "principais indicadores (KPIs) de desempenho em distribuição atacadista de alimentos para supermercados e mercearias",
      },
    ]);
  });

  it("usa o rótulo do segmento sem perfil e 'mercado' para Outro", () => {
    const varejo = buildMarketQueries(makePayload(), LOCALE_BR, 2026);
    expect(varejo.map((item) => item.key)).toEqual(["mercado", "uso_dados", "indicadores"]);
    expect(varejo[0].query).toBe(
      "mercado de Varejo no Brasil: tamanho, crescimento e tendências 2026",
    );
    expect(varejo[1].query).toBe(
      "como empresas de Varejo usam dados, BI e analytics: casos e desafios",
    );
    expect(varejo[2].query).toBe("principais indicadores (KPIs) de desempenho em Varejo");
    expect(varejo[1].query).not.toContain("(");
    expect(varejo[2].query).not.toContain(" para ");

    const outro = buildMarketQueries(
      makePayload({
        empresa: { ...makePayload().empresa, segmento: "Outro" },
      }),
      LOCALE_BR,
      2026,
    );
    expect(outro[0].query).toBe(
      "mercado de diversos setores no Brasil: tamanho, crescimento e tendências 2026",
    );
    expect(outro[1].query).toBe(
      "como empresas de diversos setores usam dados, BI e analytics: casos e desafios",
    );
    expect(outro[2].query).toBe(
      "principais indicadores (KPIs) de desempenho em diversos setores",
    );
    for (const { query } of outro) expect(query).not.toContain("mercado de mercado");

    const semSegmento = buildMarketQueries(
      makePayload({ empresa: { ...makePayload().empresa, segmento: null } }),
      LOCALE_BR,
      2026,
    );
    for (const { query } of semSegmento) expect(query).not.toContain("mercado de mercado");
    expect(semSegmento[0].query).toContain("mercado de diversos setores");
  });

  it("usa o perfil confirmado mesmo com identidade divergente ou insuficiente (B4)", () => {
    for (const status of ["divergente", "insuficiente"] as const) {
      const queries = buildMarketQueries(
        makePayload({
          perfil_negocio: perfilNegocio({
            identidade: { ...perfilNegocio().identidade, status },
          }),
        }),
        LOCALE_BR,
        2026,
      );

      expect(queries[0].query).toContain("distribuição atacadista");
      expect(queries[0].query).not.toContain("Varejo");
    }
  });

  it("mantém cada query com no máximo 200 caracteres terminando em palavra", () => {
    const detalhe = "distribuicao atacadista de alimentos e bebidas para o varejo ".repeat(4);
    const queries = buildMarketQueries(
      makePayload({ perfil_negocio: perfilNegocio({}, { modelo_negocio_detalhe: detalhe }) }),
      LOCALE_BR,
      2026,
    );

    for (const { query } of queries) {
      expect(query.length).toBeLessThanOrEqual(200);
      expect(query).not.toMatch(/\s$/);
      expect(query).toMatch(/[\p{L}\p{N})]$/u);
      expect(query).not.toContain("...");
    }
  });

  it("não corta o assunto no meio da palavra quando o perfil tem detalhe longo (N2)", () => {
    const detalhe =
      "holding comercial de vendas que atua com representação comercial e assessoria de vendas para pequenas e médias empresas da região de Sorocaba e Votorantim em São Paulo, Brasil";
    const queries = buildMarketQueries(
      makePayload({ perfil_negocio: perfilNegocio({}, { modelo_negocio_detalhe: detalhe }) }),
      LOCALE_BR,
      2026,
    );

    const mercado = queries[0].query;
    const assunto = mercado.slice("mercado de ".length, mercado.indexOf(" no Brasil:"));

    expect(mercado).not.toContain("...");
    expect(detalhe.startsWith(assunto)).toBe(true);
    expect([" ", undefined]).toContain(detalhe[assunto.length] as string | undefined);
    expect(assunto.endsWith(" ")).toBe(false);
  });

  it("usa só a palavra-chave existente no uso_dados", () => {
    const queries = buildMarketQueries(
      makePayload({
        perfil_negocio: perfilNegocio({}, { palavras_chave_mercado: ["atacado alimentar"] }),
      }),
      LOCALE_BR,
      2026,
    );

    expect(queries[1].query).toContain("(atacado alimentar)");
    expect(queries[1].query).not.toContain("atacado alimentar,");
  });

  it("escreve no idioma de busca do país e cai em inglês sem template", () => {
    const perfil = makePayload({ perfil_negocio: perfilNegocio() });

    const espanhol = buildMarketQueries(perfil, LOCALE_AR, 2026);
    expect(espanhol[0].query).toContain("en Argentina");
    expect(espanhol[1].query).toContain("cómo las empresas");
    expect(espanhol[2].query).toContain("desempeño");

    const japao = buildMarketQueries(perfil, LOCALE_JP, 2026);
    expect(japao[0].query).toContain("in Japan");
    expect(japao[1].query).toContain("how ");

    const pt = buildMarketQueries(perfil, LOCALE_BR, 2026);
    for (const { query } of [...espanhol, ...japao]) {
      expect(query).not.toBe(pt[0].query);
      expect(query.length).toBeGreaterThan(0);
    }
  });

  it("remove aspas e quebra de linha da entrada", () => {
    const queries = buildMarketQueries(
      makePayload({
        perfil_negocio: perfilNegocio(
          {},
          { modelo_negocio_detalhe: 'distribuição "atacadista"\nde alimentos' },
        ),
      }),
      LOCALE_BR,
      2026,
    );

    for (const { query } of queries) {
      expect(query).not.toContain('"');
      expect(query).not.toContain("\n");
    }
  });
});

describe("buildProfileCompetitorsQuery", () => {
  it("monta a query PT pelo modelo de negócio com o código do estado", () => {
    expect(
      buildProfileCompetitorsQuery(
        makePayload({ perfil_negocio: perfilNegocio() }),
        LOCALE_BR,
      ),
    ).toBe(
      "distribuidoras atacadistas que vendem alimentos e bebidas para supermercados e mercearias em SP, Brasil",
    );
  });

  it("usa o nome do estado quando existe", () => {
    const query = buildProfileCompetitorsQuery(
      makePayload({
        empresa: { ...makePayload().empresa, estado_nome: "São Paulo" },
        perfil_negocio: perfilNegocio(),
      }),
      LOCALE_BR,
    );

    expect(query).toMatch(/em São Paulo, Brasil$/);
  });

  it("escreve em espanhol fora do Brasil com o nome da subdivisão", () => {
    const query = buildProfileCompetitorsQuery(
      makePayload({
        empresa: {
          ...makePayload().empresa,
          estado: "B",
          estado_nome: "Buenos Aires",
        },
        perfil_negocio: perfilNegocio(),
      }),
      LOCALE_AR,
    );

    expect(query).toContain("Buenos Aires, Argentina");
    expect(query).toContain("que venden alimentos y bebidas");
  });

  it("devolve null apenas sem perfil confirmado", () => {
    expect(buildProfileCompetitorsQuery(makePayload(), LOCALE_BR)).toBeNull();
  });

  it("monta a query de concorrentes pelo modelo de negócio com identidade fraca (B4, Grupo Silva)", () => {
    const payload = makePayload({
      empresa: {
        ...makePayload().empresa,
        nome: "Grupo Silva",
        segmento: "Serviços",
        cidade: "Votorantim",
        estado: "SP",
      },
      perfil_negocio: perfilNegocio(
        {
          identidade: {
            ...perfilNegocio().identidade,
            status: "insuficiente",
            fontes_coerentes: ["frase"],
          },
        },
        {
          modelo_negocio_detalhe: "representação comercial e assessoria de vendas",
          o_que_vende: ["representação comercial", "assessoria de vendas"],
          clientes_alvo: "pequenas e médias empresas",
          palavras_chave_mercado: ["representação comercial"],
          tipos_concorrente: ["empresas de representação comercial"],
        },
      ),
    });

    const query = buildProfileCompetitorsQuery(payload, LOCALE_BR);

    expect(query).not.toBeNull();
    expect(query).toContain("representação comercial");
    expect(query).toContain("assessoria de vendas");
    expect(query).not.toContain("Grupo Silva");
    expect(query).not.toContain("Serviços");
  });

  it("usa só um item quando o_que_vende tem um item", () => {
    const query = buildProfileCompetitorsQuery(
      makePayload({ perfil_negocio: perfilNegocio({}, { o_que_vende: ["alimentos"] }) }),
      LOCALE_BR,
    );

    expect(query).toContain("vendem alimentos para");
    expect(query).not.toContain(" e bebidas");
  });

  it("remove aspas e quebra de linha e corta em 200 caracteres", () => {
    const query = buildProfileCompetitorsQuery(
      makePayload({
        perfil_negocio: perfilNegocio(
          {},
          {
            tipos_concorrente: ['distribuidoras "atacadistas"'],
            clientes_alvo: "supermercados\nde bairro",
            modelo_negocio_detalhe: "x",
          },
        ),
      }),
      LOCALE_BR,
    );

    expect(query).not.toBeNull();
    expect(query).not.toContain('"');
    expect(query).not.toContain("\n");
    expect(query!.length).toBeLessThanOrEqual(200);
    expect(query).toMatch(/[\p{L}\p{N})]$/u);

    const longo = buildProfileCompetitorsQuery(
      makePayload({
        perfil_negocio: perfilNegocio(
          {},
          {
            tipos_concorrente: ["distribuidoras atacadistas de alimentos secos e bebidas"],
            clientes_alvo: "supermercados e mercearias independentes de bairro",
            o_que_vende: ["alimentos secos", "bebidas"],
          },
        ),
      }),
      LOCALE_BR,
    );
    expect(longo!.length).toBeLessThanOrEqual(200);
    expect(longo).not.toMatch(/\s$/);
  });

  it("produz string não vazia e diferente do PT nos 7 idiomas", () => {
    const input = {
      tipo: "distribuidoras atacadistas",
      oferta: ["alimentos", "bebidas"],
      publico: "supermercados",
      regiao: "SP",
      pais: "Brasil",
    };
    const pt = QUERY_TEMPLATES.pt.concorrentesPerfil(input);

    for (const idioma of QUERY_LANGUAGES) {
      const query = QUERY_TEMPLATES[idioma].concorrentesPerfil(input);
      expect(query.length).toBeGreaterThan(0);
      if (idioma !== "pt") expect(query).not.toBe(pt);
    }
  });
});
