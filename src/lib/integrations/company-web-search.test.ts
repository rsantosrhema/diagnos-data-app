import { describe, it, expect, vi } from "vitest";
import type { Exa } from "exa-js";
import {
  buildCompanySearchQuery,
  fetchCompanyWebSearch,
  type CompanyWebSearchInput,
} from "./company-web-search";

const INPUT: CompanyWebSearchInput = {
  nome: "Acme",
  site: "https://www.acme.com.br/sobre",
  cidade: "Votorantim",
  estado: "SP",
  pais: "BR",
};

const EXPECTED_QUERY = '"Acme" acme.com.br Votorantim SP';

const EXPECTED_OPTIONS = {
  type: "auto",
  category: "company",
  numResults: 5,
  userLocation: "BR",
  contents: { text: { maxCharacters: 1200 } },
};

function makeExa(search: ReturnType<typeof vi.fn>): Pick<Exa, "search"> {
  return { search } as unknown as Pick<Exa, "search">;
}

describe("buildCompanySearchQuery", () => {
  it("monta nome entre aspas, host do site, cidade e estado", () => {
    expect(buildCompanySearchQuery(INPUT)).toBe(EXPECTED_QUERY);
  });

  it("remove aspas e caracteres de controle dos trechos", () => {
    expect(
      buildCompanySearchQuery({
        ...INPUT,
        nome: 'Acme "Ouro"\u0000 Ltda',
        cidade: "São\u202E Paulo",
      }),
    ).toBe('"Acme Ouro Ltda" acme.com.br São Paulo SP');
  });

  it("corta a query em 200 caracteres sem quebrar palavra", () => {
    const query = buildCompanySearchQuery({
      ...INPUT,
      nome: "a".repeat(150),
      cidade: "Cidade Muito Longa ".repeat(10),
    });
    expect(query).not.toBeNull();
    expect(query!.length).toBeLessThanOrEqual(200);
    expect(query!.endsWith(" ")).toBe(false);
  });

  it("retorna null sem nome e sem site válido", () => {
    expect(
      buildCompanySearchQuery({ nome: null, site: null, cidade: "SP", estado: "SP", pais: "BR" }),
    ).toBeNull();
    expect(
      buildCompanySearchQuery({ nome: "  ", site: "localhost", cidade: null, estado: null, pais: "BR" }),
    ).toBeNull();
  });

  it("usa só o host quando não há nome", () => {
    expect(
      buildCompanySearchQuery({ nome: null, site: "https://acme.com.br", cidade: null, estado: null, pais: "BR" }),
    ).toBe("acme.com.br");
  });
});

describe("fetchCompanyWebSearch", () => {
  it("chama o Exa com a query e as opções exatas", async () => {
    const search = vi.fn().mockResolvedValue({
      results: [{ title: "Acme", url: "https://acme.com.br", text: "Fabricante de embalagens" }],
    });

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(EXPECTED_QUERY, EXPECTED_OPTIONS);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.resultados).toBe(1);
    expect(result.texto).toContain("Título: Acme");
    expect(result.texto).toContain("URL: https://acme.com.br");
    expect(result.texto).toContain("Texto: Fabricante de embalagens");
    expect(result.caracteres).toBe(result.texto.length);
  });

  it("omite userLocation quando o país não tem 2 letras", async () => {
    const search = vi.fn().mockResolvedValue({ results: [] });

    await fetchCompanyWebSearch({ ...INPUT, pais: "Brasil" }, { exa: makeExa(search) });

    expect(search).toHaveBeenCalledWith(EXPECTED_QUERY, {
      type: "auto",
      category: "company",
      numResults: 5,
      contents: { text: { maxCharacters: 1200 } },
    });
  });

  it("retorna vazio sem chamar o Exa quando não há query", async () => {
    const search = vi.fn();

    const result = await fetchCompanyWebSearch(
      { nome: null, site: null, cidade: null, estado: null, pais: "BR" },
      { exa: makeExa(search) },
    );

    expect(result).toEqual({ status: "vazio", resultados: 0, texto: "", caracteres: 0 });
    expect(search).not.toHaveBeenCalled();
  });

  it("descarta resultados sem URL e remove caracteres de controle", async () => {
    const search = vi.fn().mockResolvedValue({
      results: [
        { title: "Sem URL", text: "ignorado" },
        { title: "Acme\u0000", url: "https://acme.com.br", text: "texto\u202Elimpo" },
      ],
    });

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.resultados).toBe(1);
    expect(result.texto).not.toContain("\u0000");
    expect(result.texto).not.toContain("\u202E");
    expect(result.texto).toContain("texto limpo");
    expect(result.texto).not.toContain("ignorado");
  });

  it("trunca o texto de cada resultado em 1200 caracteres", async () => {
    const search = vi.fn().mockResolvedValue({
      results: [{ title: "Acme", url: "https://acme.com.br", text: "a".repeat(5000) }],
    });

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.texto).toContain(`Texto: ${"a".repeat(1200)}`);
    expect(result.texto).not.toContain("a".repeat(1201));
  });

  it("trunca o texto total em 6000 caracteres", async () => {
    const results = Array.from({ length: 5 }, (_, index) => ({
      title: `R${index}`,
      url: `https://acme${index}.com.br`,
      text: "b".repeat(1200),
    }));
    const search = vi.fn().mockResolvedValue({ results });

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.caracteres).toBe(6000);
    expect(result.texto.length).toBe(6000);
    expect(result.resultados).toBe(5);
  });

  it("retorna indisponivel para resposta malformada do Exa", async () => {
    const naoArray = vi.fn().mockResolvedValue({ results: "lixo" });
    expect(await fetchCompanyWebSearch(INPUT, { exa: makeExa(naoArray) })).toEqual({
      status: "indisponivel",
      resultados: 0,
      texto: "",
      caracteres: 0,
    });

    const comNulo = vi.fn().mockResolvedValue({ results: [null] });
    expect(await fetchCompanyWebSearch(INPUT, { exa: makeExa(comNulo) })).toEqual({
      status: "indisponivel",
      resultados: 0,
      texto: "",
      caracteres: 0,
    });

    const textoNaoString = vi.fn().mockResolvedValue({
      results: [{ url: "https://acme.com.br", text: 123 }],
    });
    expect(
      await fetchCompanyWebSearch(INPUT, { exa: makeExa(textoNaoString) }),
    ).toEqual({
      status: "indisponivel",
      resultados: 0,
      texto: "",
      caracteres: 0,
    });

    const urlNaoString = vi.fn().mockResolvedValue({ results: [{ url: 123 }] });
    expect(await fetchCompanyWebSearch(INPUT, { exa: makeExa(urlNaoString) })).toEqual({
      status: "indisponivel",
      resultados: 0,
      texto: "",
      caracteres: 0,
    });
  });

  it("processa no máximo 5 resultados mesmo se o Exa devolver mais", async () => {
    const results = Array.from({ length: 7 }, (_, index) => ({
      title: `R${index}`,
      url: `https://acme${index}.com.br`,
      text: `texto-${index}`,
    }));
    const search = vi.fn().mockResolvedValue({ results });

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.resultados).toBe(5);
    expect(result.texto).not.toContain("texto-5");
    expect(result.texto).not.toContain("texto-6");
  });

  it("retorna vazio quando a lista de resultados é vazia", async () => {
    const search = vi.fn().mockResolvedValue({ results: [] });

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    expect(result).toEqual({ status: "vazio", resultados: 0, texto: "", caracteres: 0 });
  });

  it("retorna indisponivel quando o Exa rejeita", async () => {
    const search = vi.fn().mockRejectedValue(new Error("falha de rede"));

    const result = await fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });

    expect(result).toEqual({ status: "indisponivel", resultados: 0, texto: "", caracteres: 0 });
  });

  it("retorna indisponivel quando o prazo de 10000 ms estoura", async () => {
    vi.useFakeTimers();
    try {
      const search = vi.fn().mockImplementation(() => new Promise(() => {}));

      const pending = fetchCompanyWebSearch(INPUT, { exa: makeExa(search) });
      await vi.advanceTimersByTimeAsync(9999);
      let settled = false;
      void pending.then(() => {
        settled = true;
      });
      await Promise.resolve();
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      const result = await pending;

      expect(result).toEqual({ status: "indisponivel", resultados: 0, texto: "", caracteres: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("retorna indisponivel sem chamar o Exa quando o sinal já está abortado", async () => {
    const search = vi.fn();
    const controller = new AbortController();
    controller.abort();

    const result = await fetchCompanyWebSearch(INPUT, {
      exa: makeExa(search),
      signal: controller.signal,
    });

    expect(result).toEqual({ status: "indisponivel", resultados: 0, texto: "", caracteres: 0 });
    expect(search).not.toHaveBeenCalled();
  });
});
