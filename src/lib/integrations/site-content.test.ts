import { describe, it, expect, vi } from "vitest";
import type { Exa } from "exa-js";
import { fetchSiteContent } from "./site-content";

const EXPECTED_OPTIONS = {
  text: { maxCharacters: 6000 },
  livecrawl: "fallback",
  livecrawlTimeout: 10000,
  subpages: 2,
  subpageTarget: ["sobre", "about", "produtos", "servicos"],
} as const;

function makeExa(getContents: ReturnType<typeof vi.fn>): Pick<Exa, "getContents"> {
  return { getContents } as unknown as Pick<Exa, "getContents">;
}

describe("fetchSiteContent", () => {
  it("consulta o Exa com a URL normalizada e as opções exatas", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [{ url: "https://x.com.br", title: "X", text: "conteúdo" }],
    });

    const result = await fetchSiteContent("x.com.br", { exa: makeExa(getContents) });

    expect(getContents).toHaveBeenCalledTimes(1);
    expect(getContents).toHaveBeenCalledWith(["https://x.com.br"], EXPECTED_OPTIONS);
    expect(result).toMatchObject({
      status: "ok",
      url: "https://x.com.br",
      titulo: "X",
      texto: "conteúdo",
      caracteres: "conteúdo".length,
    });
  });

  it("concatena página e subpáginas na ordem, separadas por \\n---\\n", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [
        {
          url: "https://x.com.br",
          title: "X",
          text: "pagina-principal",
          subpages: [
            { title: "Sobre", text: "sobre-a-empresa" },
            { title: "Produtos", text: "produtos" },
          ],
        },
      ],
    });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    expect(result).toMatchObject({ status: "ok" });
    if (result.status !== "ok") throw new Error("esperava status ok");
    expect(result.texto).toBe("pagina-principal\n---\nsobre-a-empresa\n---\nprodutos");
    expect(result.caracteres).toBe(result.texto.length);
  });

  it("trunca o texto total em 8000 caracteres", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [
        {
          url: "https://x.com.br",
          title: "X",
          text: "a".repeat(3000),
          subpages: [
            { title: "Sobre", text: "b".repeat(3000) },
            { title: "Produtos", text: "c".repeat(3000) },
          ],
        },
      ],
    });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    if (result.status !== "ok") throw new Error("esperava status ok");
    expect(result.texto.length).toBe(8000);
    expect(result.caracteres).toBe(8000);
  });

  it("retorna vazio quando results está vazio", async () => {
    const getContents = vi.fn().mockResolvedValue({ results: [] });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    expect(result).toEqual({ status: "vazio", url: "https://x.com.br" });
  });

  it("retorna vazio quando o texto é apenas espaço em branco", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [{ url: "https://x.com.br", title: "X", text: "   \n\t  " }],
    });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    expect(result).toEqual({ status: "vazio", url: "https://x.com.br" });
  });

  it("retorna indisponivel quando o Exa rejeita", async () => {
    const getContents = vi.fn().mockRejectedValue(new Error("falha da rede"));

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    expect(result).toEqual({ status: "indisponivel", url: "https://x.com.br" });
  });

  it("retorna indisponivel quando o prazo de 15000 ms estoura", async () => {
    vi.useFakeTimers();
    try {
      const getContents = vi.fn().mockImplementation(() => new Promise(() => {}));

      const pending = fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });
      await vi.advanceTimersByTimeAsync(15000);
      const result = await pending;

      expect(result).toEqual({ status: "indisponivel", url: "https://x.com.br" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("remove caracteres de controle do texto", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [
        {
          url: "https://x.com.br",
          title: "X",
          text: `inicio\u0000meio\u202Efim\u200B`,
        },
      ],
    });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    if (result.status !== "ok") throw new Error("esperava status ok");
    expect(result.texto).not.toContain("\u0000");
    expect(result.texto).not.toContain("\u202E");
    expect(result.texto).not.toContain("\u200B");
  });

  it("trunca o título em 200 caracteres", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [{ url: "https://x.com.br", title: "t".repeat(250), text: "conteúdo" }],
    });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    if (result.status !== "ok") throw new Error("esperava status ok");
    expect(result.titulo).toHaveLength(200);
  });

  it("usa titulo null quando o título está ausente", async () => {
    const getContents = vi.fn().mockResolvedValue({
      results: [{ url: "https://x.com.br", text: "conteúdo" }],
    });

    const result = await fetchSiteContent("https://x.com.br", { exa: makeExa(getContents) });

    if (result.status !== "ok") throw new Error("esperava status ok");
    expect(result.titulo).toBeNull();
  });

  it("retorna indisponivel para URL inválida sem chamar o Exa", async () => {
    const getContents = vi.fn();

    const localhost = await fetchSiteContent("https://localhost", {
      exa: makeExa(getContents),
    });
    const loopback = await fetchSiteContent("https://127.0.0.1", {
      exa: makeExa(getContents),
    });

    expect(localhost).toEqual({ status: "indisponivel", url: "https://localhost" });
    expect(loopback).toEqual({ status: "indisponivel", url: "https://127.0.0.1" });
    expect(getContents).not.toHaveBeenCalled();
  });

  it("retorna indisponivel para host interno sem chamar o Exa (SSRF)", async () => {
    const getContents = vi.fn();

    for (const url of [
      "https://sistema.lan",
      "https://intranet.corp",
      "https://wiki.home",
      "https://servidor.local",
      "https://api.internal",
    ]) {
      const result = await fetchSiteContent(url, { exa: makeExa(getContents) });
      expect(result).toEqual({ status: "indisponivel", url });
    }

    expect(getContents).not.toHaveBeenCalled();
  });

  it("retorna indisponivel para porta não padrão sem chamar o Exa (SSRF)", async () => {
    const getContents = vi
      .fn()
      .mockResolvedValue({ results: [{ url: "https://x.com.br", title: "X", text: "conteudo" }] });

    const custom = await fetchSiteContent("https://x.com.br:8080", {
      exa: makeExa(getContents),
    });
    const https = await fetchSiteContent("https://x.com.br:443", {
      exa: makeExa(getContents),
    });

    expect(custom).toEqual({ status: "indisponivel", url: "https://x.com.br:8080" });
    expect(https.status).toBe("ok");
    expect(getContents).toHaveBeenCalledTimes(1);
  });

  it("retorna indisponivel quando o signal já está abortado", async () => {
    const getContents = vi.fn();
    const controller = new AbortController();
    controller.abort();

    const result = await fetchSiteContent("https://x.com.br", {
      exa: makeExa(getContents),
      signal: controller.signal,
    });

    expect(result).toEqual({ status: "indisponivel", url: "https://x.com.br" });
    expect(getContents).not.toHaveBeenCalled();
  });
});
