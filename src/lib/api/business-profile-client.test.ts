import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  confirmBusinessProfile,
  generateBusinessProfile,
  getBusinessProfile,
  saveBusinessProfile,
  updateBusinessProfileInputs,
} from "./business-profile-client";
import type { BusinessProfile } from "@/lib/business-profile/schema";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const PERFIL: BusinessProfile = {
  descricao_curta: "Distribuidora de alimentos secos para o varejo do interior",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B",
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getBusinessProfile", () => {
  it("GET no proxy do perfil com o leadId", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: null }));

    const result = await getBusinessProfile("lead-1");

    expect(result).toEqual({ profile: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/admin-proxy/business-profile/lead-1");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
  });
});

describe("generateBusinessProfile", () => {
  it("POST sem regenerate envia apenas o leadId", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: { leadId: "lead-1" } }));

    await generateBusinessProfile("lead-1");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/admin-proxy/business-profile/generate");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ leadId: "lead-1" });
  });

  it("POST com regenerate envia a flag", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: { leadId: "lead-1" } }));

    await generateBusinessProfile("lead-1", true);

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ leadId: "lead-1", regenerate: true });
  });
});

describe("saveBusinessProfile", () => {
  it("PUT no proxy com o perfil no corpo", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: { leadId: "lead-1" } }));

    await saveBusinessProfile("lead-1", PERFIL);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/admin-proxy/business-profile/lead-1");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ perfil: PERFIL });
  });
});

describe("updateBusinessProfileInputs", () => {
  it("PUT em /inputs com site e CNPJ", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: { leadId: "lead-1" } }));

    await updateBusinessProfileInputs("lead-1", {
      companySite: "https://empresa.com.br",
      cnpj: "11222333000181",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/admin-proxy/business-profile/lead-1/inputs");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({
      companySite: "https://empresa.com.br",
      cnpj: "11222333000181",
    });
  });

  it("OMITE o cnpj quando ele não é informado e envia null quando limpo", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: { leadId: "lead-1" } }));
    await updateBusinessProfileInputs("lead-1", { companySite: "https://empresa.com.br" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      companySite: "https://empresa.com.br",
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ profile: { leadId: "lead-1" } }));
    await updateBusinessProfileInputs("lead-1", { companySite: "https://empresa.com.br", cnpj: null });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      companySite: "https://empresa.com.br",
      cnpj: null,
    });
  });
});

describe("confirmBusinessProfile", () => {
  it("POST no proxy de confirmação com leadId e perfil", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, queued: true }));

    await confirmBusinessProfile({ leadId: "lead-1", perfil: PERFIL });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/admin-proxy/business-profile/confirm");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ leadId: "lead-1", perfil: PERFIL });
  });

  it("POST com semPerfil quando o gerente gera sem perfil", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, queued: true }));

    await confirmBusinessProfile({ leadId: "lead-1", semPerfil: true });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      leadId: "lead-1",
      semPerfil: true,
    });
  });
});
