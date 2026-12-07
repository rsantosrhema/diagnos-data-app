import { describe, it, expect } from "vitest";
import {
  COUNTRIES,
  DEFAULT_PAIS,
  IDIOMA_NOMES,
  PAIS_CODES,
  getCountry,
  idiomaNome,
  isPaisCode,
  normalizeSearch,
  searchCountries,
} from "./countries";

const AMERICAS = [
  "BR", "AR", "BO", "CA", "CL", "CO", "CR", "CU", "DO", "EC", "SV", "US",
  "GT", "HN", "MX", "NI", "PA", "PY", "PE", "PR", "UY", "VE",
];
const EUROPA = [
  "DE", "AT", "BE", "BG", "HR", "DK", "SK", "ES", "FI", "FR", "GR", "HU",
  "IE", "IT", "LU", "NO", "NL", "PL", "PT", "GB", "CZ", "RO", "RU", "SE",
  "CH", "TR", "UA",
];
const ASIA = [
  "SA", "BD", "QA", "CN", "KR", "AE", "PH", "HK", "IN", "ID", "IL", "JP",
  "MY", "PK", "SG", "TH", "TW", "VN",
];

function codes(): string[] {
  return COUNTRIES.map((country) => country.code);
}

describe("COUNTRIES", () => {
  it("tem pelo menos 60 países", () => {
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(60);
  });

  it("usa códigos ISO alfa-2 únicos em maiúsculas", () => {
    const all = codes();
    expect(new Set(all).size).toBe(all.length);
    for (const code of all) {
      expect(code).toMatch(/^[A-Z]{2}$/);
    }
  });

  it("começa no Brasil e ordena os demais pelo nome pt-BR", () => {
    expect(COUNTRIES[0].code).toBe("BR");
    const restantes = COUNTRIES.slice(1).map((country) => country.nome);
    const ordenados = [...restantes].sort((a, b) => a.localeCompare(b, "pt-BR"));
    expect(restantes).toEqual(ordenados);
  });

  it("cobre ao menos 15 países das Américas, 15 da Europa e 10 da Ásia", () => {
    const all = codes();
    expect(AMERICAS.filter((code) => all.includes(code)).length).toBeGreaterThanOrEqual(15);
    expect(EUROPA.filter((code) => all.includes(code)).length).toBeGreaterThanOrEqual(15);
    expect(ASIA.filter((code) => all.includes(code)).length).toBeGreaterThanOrEqual(10);
  });

  it("tem nome, nome em inglês e idioma em todo país", () => {
    for (const country of COUNTRIES) {
      expect(country.nome.length).toBeGreaterThan(0);
      expect(country.nomeEn.length).toBeGreaterThan(0);
      expect(country.idioma.length).toBeGreaterThan(0);
    }
  });

  it("expõe PAIS_CODES na mesma ordem de COUNTRIES", () => {
    expect(PAIS_CODES).toEqual(codes());
    expect(DEFAULT_PAIS).toBe("BR");
  });
});

describe("getCountry", () => {
  it("devolve o país pelo código", () => {
    expect(getCountry("BR")?.idioma).toBe("pt-BR");
    expect(getCountry("CA")?.idioma).toBe("en");
  });

  it("resolve a predominância em países bilíngues", () => {
    expect(getCountry("CH")?.idioma).toBe("de");
    expect(getCountry("BE")?.idioma).toBe("nl");
    expect(getCountry("CA")?.nome).toBe("Canadá");
    expect(getCountry("CA")?.nomeEn).toBe("Canada");
  });

  it("devolve undefined para código desconhecido ou ausente", () => {
    expect(getCountry("XX")).toBeUndefined();
    expect(getCountry(null)).toBeUndefined();
    expect(getCountry(undefined)).toBeUndefined();
  });
});

describe("IDIOMA_NOMES", () => {
  it("tem nome pt-BR para todo idioma da lista", () => {
    for (const country of COUNTRIES) {
      expect(IDIOMA_NOMES[country.idioma]).toBeTruthy();
    }
  });

  it("idiomaNome devolve o nome pt-BR e o código cru quando desconhecido", () => {
    expect(idiomaNome("pt-BR")).toBe("português do Brasil");
    expect(idiomaNome("en")).toBe("inglês");
    expect(idiomaNome("xx")).toBe("xx");
  });
});

describe("searchCountries", () => {
  it("encontra pelo nome pt-BR sem acento e sem caixa", () => {
    expect(searchCountries("canada").map((c) => c.code)).toContain("CA");
    expect(searchCountries("CANADÁ").map((c) => c.code)).toContain("CA");
  });

  it("encontra os Estados Unidos por apelido, código e prefixo do nome", () => {
    for (const query of ["EUA", "us", "Estados", "usa", "United"]) {
      expect(searchCountries(query).map((c) => c.code)).toContain("US");
    }
  });

  it("devolve a lista inteira para query vazia", () => {
    expect(searchCountries("")).toEqual(COUNTRIES);
    expect(searchCountries("   ")).toEqual(COUNTRIES);
  });

  it("devolve lista vazia quando nada corresponde", () => {
    expect(searchCountries("zzz")).toEqual([]);
  });

  it("preserva a ordem de COUNTRIES", () => {
    const encontrados = searchCountries("a");
    const esperados = COUNTRIES.filter((country) => encontrados.includes(country));
    expect(encontrados).toEqual(esperados);
  });

  it("normaliza acentos e caixa", () => {
    expect(normalizeSearch("  São Paulo ")).toBe("sao paulo");
    expect(normalizeSearch("ÍNDIA")).toBe("india");
  });
});

describe("isPaisCode", () => {
  it("aceita só códigos exatos em maiúsculas", () => {
    expect(isPaisCode("BR")).toBe(true);
    expect(isPaisCode("br")).toBe(false);
    expect(isPaisCode(1)).toBe(false);
    expect(isPaisCode(null)).toBe(false);
  });
});
