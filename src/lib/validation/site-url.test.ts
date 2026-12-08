import { describe, expect, it } from "vitest";

import { normalizeCompanySite, siteHost } from "./site-url";

describe("normalizeCompanySite — normalização", () => {
  it("aceita domínio sem esquema", () => {
    expect(normalizeCompanySite("empresa.com.br")).toEqual({
      ok: true,
      url: "https://empresa.com.br",
      host: "empresa.com.br",
    });
  });

  it("normaliza espaços, maiúsculas e barra final para https", () => {
    const result = normalizeCompanySite("  HTTPS://WWW.Empresa.com.br/  ");
    expect(result).toEqual({ ok: true, url: "https://www.empresa.com.br", host: "www.empresa.com.br" });
  });

  it("preserva o caminho e descarta query e fragmento", () => {
    const result = normalizeCompanySite("http://empresa.com/produtos/?a=1#x");
    expect(result).toEqual({ ok: true, url: "https://empresa.com/produtos", host: "empresa.com" });
  });

  it("aceita URL normalizada com exatamente 300 caracteres", () => {
    const url = `https://a.com/${"a".repeat(286)}`;
    expect(url).toHaveLength(300);
    const result = normalizeCompanySite(url);
    expect(result).toEqual({ ok: true, url, host: "a.com" });
  });
});

describe("normalizeCompanySite — motivos de recusa", () => {
  it("recusa string vazia", () => {
    expect(normalizeCompanySite("")).toEqual({ ok: false, reason: "vazio" });
    expect(normalizeCompanySite("   ")).toEqual({ ok: false, reason: "vazio" });
  });

  it("recusa protocolo não http(s)", () => {
    expect(normalizeCompanySite("ftp://empresa.com")).toEqual({ ok: false, reason: "protocolo" });
  });

  it("recusa hosts internos, IP e credenciais", () => {
    expect(normalizeCompanySite("http://192.168.0.1")).toEqual({ ok: false, reason: "host" });
    expect(normalizeCompanySite("localhost:3000")).toEqual({ ok: false, reason: "host" });
    expect(normalizeCompanySite("intranet")).toEqual({ ok: false, reason: "host" });
    expect(normalizeCompanySite("app.local")).toEqual({ ok: false, reason: "host" });
    expect(normalizeCompanySite("https://user:pw@empresa.com")).toEqual({ ok: false, reason: "host" });
    expect(normalizeCompanySite("empresa.c0m")).toEqual({ ok: false, reason: "host" });
  });

  it("recusa URL normalizada com 301 caracteres", () => {
    const url = `https://a.com/${"a".repeat(287)}`;
    expect(url).toHaveLength(301);
    expect(normalizeCompanySite(url)).toEqual({ ok: false, reason: "tamanho" });
  });
});

describe("siteHost", () => {
  it("devolve o host sem www", () => {
    expect(siteHost("https://www.empresa.com.br/x")).toBe("empresa.com.br");
    expect(siteHost("https://empresa.com.br")).toBe("empresa.com.br");
  });

  it("devolve null para URL inválida", () => {
    expect(siteHost("lixo")).toBeNull();
  });
});
