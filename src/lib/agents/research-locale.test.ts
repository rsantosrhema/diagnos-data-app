import { describe, it, expect } from "vitest";
import { buildResearchLanguageInstruction, resolveResearchLocale } from "./research-locale";
import type { AgentPayload } from "@/lib/schemas/agent-payload";

function payload(empresa: Partial<AgentPayload["empresa"]> = {}): Pick<AgentPayload, "empresa"> {
  return {
    empresa: {
      nome: "Acme",
      porte: null,
      segmento: null,
      funcionarios: null,
      faturamento: null,
      ...empresa,
    },
  };
}

describe("resolveResearchLocale", () => {
  it("cai para Brasil/pt-BR quando o payload não tem país nem idioma", () => {
    expect(resolveResearchLocale(payload())).toEqual({
      pais: "BR",
      paisNome: "Brasil",
      paisNomeBusca: "Brasil",
      idioma: "pt-BR",
      idiomaNome: "português do Brasil",
      idiomaBusca: "pt",
      isBrasil: true,
    });
  });

  it("ignora país fora da lista e cai para Brasil", () => {
    const locale = resolveResearchLocale(payload({ pais: "ZZ" }));
    expect(locale.pais).toBe("BR");
    expect(locale.idioma).toBe("pt-BR");
    expect(locale.isBrasil).toBe(true);
  });

  it("deriva o idioma do Canadá a partir da lista", () => {
    const locale = resolveResearchLocale(payload({ pais: "CA" }));
    expect(locale).toMatchObject({
      pais: "CA",
      paisNome: "Canadá",
      paisNomeBusca: "Canada",
      idioma: "en",
      idiomaNome: "inglês",
      idiomaBusca: "en",
      isBrasil: false,
    });
  });

  it("usa inglês como idioma de busca quando não há template", () => {
    const locale = resolveResearchLocale(payload({ pais: "JP" }));
    expect(locale.idioma).toBe("ja");
    expect(locale.idiomaBusca).toBe("en");
    expect(locale.paisNomeBusca).toBe("Japan");
  });

  it("mantém pt-PT e busca em português no nome local do país", () => {
    const locale = resolveResearchLocale(payload({ pais: "PT" }));
    expect(locale.idioma).toBe("pt-PT");
    expect(locale.idiomaBusca).toBe("pt");
    expect(locale.paisNomeBusca).toBe("Portugal");
  });

  it("respeita o idioma do payload quando é BCP-47 válido", () => {
    const locale = resolveResearchLocale(payload({ pais: "CA", idioma: "fr" }));
    expect(locale.idioma).toBe("fr");
    expect(locale.idiomaBusca).toBe("fr");
    expect(locale.idiomaNome).toBe("francês");
  });

  it("ignora idioma inválido do payload e usa o da lista", () => {
    const locale = resolveResearchLocale(payload({ pais: "CA", idioma: "invalido!!" }));
    expect(locale.idioma).toBe("en");
    expect(locale.idiomaBusca).toBe("en");
  });
});

describe("buildResearchLanguageInstruction", () => {
  it("devolve o texto exato do Brasil", () => {
    expect(buildResearchLanguageInstruction(resolveResearchLocale(payload()))).toBe(
      "Pesquise em português do Brasil (pt-BR), priorizando fontes do Brasil. O relatório final é escrito em português do Brasil.",
    );
  });

  it("cita idioma, país e o pt-BR na instrução de país estrangeiro", () => {
    const instrucao = buildResearchLanguageInstruction(
      resolveResearchLocale(payload({ pais: "CA" })),
    );

    expect(instrucao).toContain("inglês (en)");
    expect(instrucao).toContain("Canadá");
    expect(instrucao).toContain("português do Brasil");
    expect(instrucao).toBe(
      "Pesquise em inglês (en), o idioma predominante do país da empresa (Canadá), priorizando fontes locais desse país. Escreva as consultas de busca em inglês. O relatório final é escrito em português do Brasil.",
    );
  });
});
