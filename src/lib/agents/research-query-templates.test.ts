import { describe, it, expect } from "vitest";
import {
  QUERY_LANGUAGES,
  QUERY_TEMPLATES,
  isQueryLanguage,
  type QueryLanguage,
} from "./research-query-templates";

const COMPETITORS: Record<QueryLanguage, string> = {
  pt: "concorrentes",
  en: "competitors",
  es: "competidores",
  fr: "concurrents",
  de: "Wettbewerber",
  it: "concorrenti",
  nl: "concurrenten",
};

describe("QUERY_LANGUAGES", () => {
  it("lista exatamente pt, en, es, fr, de, it, nl", () => {
    expect(QUERY_LANGUAGES).toEqual(["pt", "en", "es", "fr", "de", "it", "nl"]);
  });

  it("isQueryLanguage reconhece só os idiomas com template", () => {
    expect(isQueryLanguage("es")).toBe(true);
    expect(isQueryLanguage("ja")).toBe(false);
    expect(isQueryLanguage("pt-BR")).toBe(false);
  });
});

describe("QUERY_TEMPLATES", () => {
  it("expõe só os templates usados pela pesquisa por perfil e mercado", () => {
    const keys = [
      "concorrentes",
      "empresasLideres",
      "concorrentesPerfil",
      "mercado",
      "usoDados",
      "indicadores",
    ];

    for (const idioma of QUERY_LANGUAGES) {
      expect(Object.keys(QUERY_TEMPLATES[idioma]).sort()).toEqual([...keys].sort());
    }

    expect(Object.keys(QUERY_TEMPLATES.pt)).not.toContain("segmento");
    expect(Object.keys(QUERY_TEMPLATES.pt)).not.toContain("faturamento");
    expect(Object.keys(QUERY_TEMPLATES.pt)).not.toContain("porte");
  });

  it("monta a query de concorrentes em inglês com e sem cidade", () => {
    expect(
      QUERY_TEMPLATES.en.concorrentes({ nome: "Acme", cidade: "Toronto", pais: "Canada" }),
    ).toBe("Acme competitors Toronto, Canada");
    expect(
      QUERY_TEMPLATES.en.concorrentes({ nome: "Acme", cidade: null, pais: "Canada" }),
    ).toBe("Acme competitors Canada");
  });

  it("monta a query de empresas líderes sem o nome da empresa", () => {
    expect(
      QUERY_TEMPLATES.en.empresasLideres({ segmento: "Retail", cidade: "Toronto", pais: "Canada" }),
    ).toBe("leading Retail companies Toronto, Canada");
    expect(
      QUERY_TEMPLATES.es.empresasLideres({ segmento: null, cidade: null, pais: "Mexico" }),
    ).toBe("principales empresas de mercado Mexico");
    for (const idioma of QUERY_LANGUAGES) {
      const query = QUERY_TEMPLATES[idioma].empresasLideres({
        segmento: "Retail",
        cidade: "Toronto",
        pais: "Canada",
      });
      expect(query).toContain("Retail");
      expect(query).toContain("Toronto, Canada");
    }
  });

  it("não usa termo de análise de dados nas queries de concorrentes", () => {
    for (const idioma of QUERY_LANGUAGES) {
      const query = QUERY_TEMPLATES[idioma].concorrentes({
        nome: "Acme",
        cidade: null,
        pais: "Canada",
      });
      expect(query.toLowerCase()).not.toMatch(/analytics|análise|análisis|analyse|analisi|datenanalyse|data-analyse/);
    }
  });

  it("usa o termo de concorrentes de cada idioma", () => {
    for (const idioma of QUERY_LANGUAGES) {
      const query = QUERY_TEMPLATES[idioma].concorrentes({
        nome: "Acme",
        cidade: "Toronto",
        pais: "Canada",
      });
      expect(query).toContain(COMPETITORS[idioma]);
      expect(query).toContain("Toronto, Canada");
    }
  });
});

describe("templates de mercado", () => {
  const MERCADO = {
    assunto: "distribuição atacadista de alimentos",
    pais: "Brasil",
    ano: 2026,
    termos: "atacado alimentar, food service",
    publico: "supermercados e mercearias",
  };

  it("monta as três queries PT do design", () => {
    expect(QUERY_TEMPLATES.pt.mercado(MERCADO.assunto, MERCADO.pais, MERCADO.ano)).toBe(
      "mercado de distribuição atacadista de alimentos no Brasil: tamanho, crescimento e tendências 2026",
    );
    expect(QUERY_TEMPLATES.pt.usoDados(MERCADO.assunto, MERCADO.termos)).toBe(
      "como empresas de distribuição atacadista de alimentos usam dados, BI e analytics (atacado alimentar, food service): casos e desafios",
    );
    expect(QUERY_TEMPLATES.pt.indicadores(MERCADO.assunto, MERCADO.publico)).toBe(
      "principais indicadores (KPIs) de desempenho em distribuição atacadista de alimentos para supermercados e mercearias",
    );
  });

  it("omite termos e público quando nulos", () => {
    expect(QUERY_TEMPLATES.pt.usoDados(MERCADO.assunto, null)).toBe(
      "como empresas de distribuição atacadista de alimentos usam dados, BI e analytics: casos e desafios",
    );
    expect(QUERY_TEMPLATES.pt.indicadores(MERCADO.assunto, null)).toBe(
      "principais indicadores (KPIs) de desempenho em distribuição atacadista de alimentos",
    );
  });

  it("escreve as três queries em todos os idiomas com assunto e país", () => {
    for (const idioma of QUERY_LANGUAGES) {
      const template = QUERY_TEMPLATES[idioma];
      const queries = [
        template.mercado(MERCADO.assunto, MERCADO.pais, MERCADO.ano),
        template.usoDados(MERCADO.assunto, MERCADO.termos),
        template.indicadores(MERCADO.assunto, MERCADO.publico),
      ];

      for (const query of queries) {
        expect(query).toContain(MERCADO.assunto);
        expect(query.length).toBeGreaterThan(0);
      }
      expect(queries[0]).toContain(MERCADO.pais);
      expect(queries[0]).toContain("2026");
      expect(queries[1]).toContain(MERCADO.termos);
      expect(queries[2]).toContain(MERCADO.publico);
    }
  });
});

describe("templates de concorrentes por perfil", () => {
  const INPUT = {
    tipo: "distribuidoras atacadistas",
    oferta: ["alimentos", "bebidas"],
    publico: "supermercados",
    regiao: "Buenos Aires",
    pais: "Argentina",
  };

  it("monta a query PT com região e país", () => {
    expect(QUERY_TEMPLATES.pt.concorrentesPerfil(INPUT)).toBe(
      "distribuidoras atacadistas que vendem alimentos e bebidas para supermercados em Buenos Aires, Argentina",
    );
  });

  it("monta nos 7 idiomas com a região e o país", () => {
    for (const idioma of QUERY_LANGUAGES) {
      const query = QUERY_TEMPLATES[idioma].concorrentesPerfil(INPUT);
      expect(query.startsWith(INPUT.tipo)).toBe(true);
      expect(query).toContain("Buenos Aires, Argentina");
    }
  });

  it("omite a região quando nula", () => {
    for (const idioma of QUERY_LANGUAGES) {
      const query = QUERY_TEMPLATES[idioma].concorrentesPerfil({ ...INPUT, regiao: null });
      expect(query).toContain("Argentina");
      expect(query).not.toContain("Buenos Aires");
    }
  });
});
