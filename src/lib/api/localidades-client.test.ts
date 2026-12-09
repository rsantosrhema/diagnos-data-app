import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "./client";
import { getCities, getSubdivisions } from "./localidades-client";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("esperava que a promise rejeitasse");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getSubdivisions", () => {
  it("busca as subdivisões do país pelo proxy", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        subdivisoes: [
          { codigo: "B", nome: "Buenos Aires" },
          { codigo: "C", nome: "Cidade Autônoma de Buenos Aires" },
        ],
      }),
    );

    const subdivisoes = await getSubdivisions("AR");

    expect(subdivisoes).toEqual([
      { codigo: "B", nome: "Buenos Aires" },
      { codigo: "C", nome: "Cidade Autônoma de Buenos Aires" },
    ]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/public-proxy/localidades?pais=AR");
    expect(init.method).toBe("GET");
  });

  it("descarta itens que não são subdivisões válidas", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        subdivisoes: [{ codigo: "B", nome: "Buenos Aires" }, null, { codigo: 1 }, { nome: "X" }],
      }),
    );

    await expect(getSubdivisions("AR")).resolves.toEqual([
      { codigo: "B", nome: "Buenos Aires" },
    ]);
  });

  it.each([[{}], [{ subdivisoes: null }], [{ subdivisoes: "AR" }], [null]])(
    "lança ApiError 502 quando a resposta não traz um array de subdivisões (%o)",
    async (body) => {
      fetchMock.mockResolvedValueOnce(jsonResponse(body));

      const error = await captureError(getSubdivisions("AR"));

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 502,
        message: "Resposta inválida do serviço de localidades",
      });
    },
  );
});

describe("getCities", () => {
  it("busca as cidades do Brasil pela UF (LOC-05)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ municipios: ["São Paulo", "Campinas"] }),
    );

    const cidades = await getCities("BR", "SP");

    expect(cidades).toEqual(["São Paulo", "Campinas"]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/public-proxy/localidades?uf=SP");
    expect(init.method).toBe("GET");
  });

  it("busca as cidades de outro país por país e estado (LOC-05)", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ cidades: ["La Plata", "Bahía Blanca"] }),
    );

    const cidades = await getCities("AR", "B");

    expect(cidades).toEqual(["La Plata", "Bahía Blanca"]);

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/public-proxy/localidades?pais=AR&estado=B");
  });

  it("lança ApiError 502 quando o Brasil responde sem municipios", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ cidades: ["São Paulo"] }));

    const error = await captureError(getCities("BR", "SP"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502 });
  });

  it.each([[{}], [{ cidades: null }], [{ cidades: "La Plata" }], [null]])(
    "lança ApiError 502 quando a resposta não traz um array de cidades (%o)",
    async (body) => {
      fetchMock.mockResolvedValueOnce(jsonResponse(body));

      const error = await captureError(getCities("AR", "B"));

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 502,
        message: "Resposta inválida do serviço de localidades",
      });
    },
  );
});
