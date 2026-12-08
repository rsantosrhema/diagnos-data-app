import { describe, it, expect, vi } from "vitest";
import { ESTADOS } from "@/lib/localidades/estados";
import {
  createLocalidadesService,
  LocalidadesServiceError,
  type Subdivision,
} from "./localidades-service";

const MENSAGEM_INDISPONIVEL = "Serviço de localidades indisponível";
const TTL_24H_MS = 24 * 60 * 60 * 1000;

function jsonResponse(payload: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function mockFetch(payload: unknown, init: ResponseInit = {}) {
  return vi.fn<typeof fetch>(async () => jsonResponse(payload, init));
}

describe("localidadesService", () => {
  describe("listMunicipios", () => {
    it("retorna municípios em ordem alfabética preservando acentos e nomes compostos", async () => {
      const fetchImpl = mockFetch([
        { id: 3543402, nome: "São José do Rio Preto" },
        { id: 3502804, nome: "Americana" },
        { id: 3500501, nome: "Águas de Lindóia" },
      ]);
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      const municipios = await service.listMunicipios("SP");

      expect(municipios).toEqual([
        "Águas de Lindóia",
        "Americana",
        "São José do Rio Preto",
      ]);
      expect(municipios).toContain("São José do Rio Preto");
    });

    it("chama a URL exata do IBGE para a UF com sinal de aborto de 4 s", async () => {
      const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
      const fetchImpl = mockFetch([{ nome: "Rio de Janeiro" }]);
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await service.listMunicipios("RJ");

      expect(fetchImpl).toHaveBeenCalledTimes(1);
      const [url, init] = fetchImpl.mock.calls[0] ?? [];
      expect(url).toBe(
        "https://servicodados.ibge.gov.br/api/v1/localidades/estados/RJ/municipios?orderBy=nome",
      );
      expect(String(url)).toContain("/estados/RJ/municipios?orderBy=nome");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      expect(timeoutSpy).toHaveBeenCalledWith(4000);
      timeoutSpy.mockRestore();
    });

    it("cacheia por UF por 24 h e refaz a busca depois do vencimento", async () => {
      const fetchImpl = mockFetch([{ nome: "Belo Horizonte" }]);
      let clock = 1_000;
      const service = createLocalidadesService({
        fetchImpl,
        now: () => clock,
      });

      await expect(service.listMunicipios("MG")).resolves.toEqual([
        "Belo Horizonte",
      ]);
      await expect(service.listMunicipios("MG")).resolves.toEqual([
        "Belo Horizonte",
      ]);
      expect(fetchImpl).toHaveBeenCalledTimes(1);

      clock += TTL_24H_MS + 1;
      await expect(service.listMunicipios("MG")).resolves.toEqual([
        "Belo Horizonte",
      ]);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it("busca UFs diferentes separadamente", async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse([{ nome: "Belém" }]))
        .mockResolvedValueOnce(jsonResponse([{ nome: "Palmas" }]));
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await expect(service.listMunicipios("PA")).resolves.toEqual(["Belém"]);
      await expect(service.listMunicipios("TO")).resolves.toEqual(["Palmas"]);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(fetchImpl.mock.calls[0]?.[0]).toContain("/estados/PA/");
      expect(fetchImpl.mock.calls[1]?.[0]).toContain("/estados/TO/");
    });

    it("lança LocalidadesServiceError 502 em falha de rede e não cacheia o erro", async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new Error("network down"))
        .mockResolvedValueOnce(jsonResponse([{ nome: "Salvador" }]));
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      const erro = await service.listMunicipios("BA").catch((err: unknown) => err);

      expect(erro).toBeInstanceOf(LocalidadesServiceError);
      expect(erro).toMatchObject({
        name: "LocalidadesServiceError",
        status: 502,
        message: MENSAGEM_INDISPONIVEL,
      });

      await expect(service.listMunicipios("BA")).resolves.toEqual(["Salvador"]);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it("lança LocalidadesServiceError 502 quando o fetch excede o tempo limite", async () => {
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        throw new DOMException(
          "The operation was aborted due to timeout",
          "TimeoutError",
        );
      });
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await expect(service.listMunicipios("AL")).rejects.toMatchObject({
        name: "LocalidadesServiceError",
        status: 502,
        message: MENSAGEM_INDISPONIVEL,
      });
    });

    it("lança LocalidadesServiceError 502 em resposta HTTP não ok", async () => {
      const fetchImpl = mockFetch({ erro: "indisponível" }, { status: 500 });
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await expect(service.listMunicipios("SC")).rejects.toMatchObject({
        name: "LocalidadesServiceError",
        status: 502,
        message: MENSAGEM_INDISPONIVEL,
      });
    });

    it("lança LocalidadesServiceError 502 quando o payload não é um array", async () => {
      const fetchImpl = mockFetch({ municipios: [{ nome: "Recife" }] });
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await expect(service.listMunicipios("PE")).rejects.toMatchObject({
        status: 502,
      });
    });

    it("lança LocalidadesServiceError 502 quando falta nome no município", async () => {
      const fetchImpl = mockFetch([{ id: 2304400 }]);
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await expect(service.listMunicipios("CE")).rejects.toMatchObject({
        status: 502,
      });
    });

    it("lança LocalidadesServiceError 502 quando nome não é string", async () => {
      const fetchImpl = mockFetch([{ nome: 42 }]);
      const service = createLocalidadesService({ fetchImpl, now: () => 0 });

      await expect(service.listMunicipios("GO")).rejects.toMatchObject({
        status: 502,
      });
    });
  });
});

function mockCsc() {
  return {
    getStatesOfCountry: vi.fn<(code: string) => Promise<{ iso2: string; name: string }[]>>(),
    getCitiesOfState: vi.fn<(code: string, state: string) => Promise<{ name: string }[]>>(),
  };
}

describe("listSubdivisions", () => {
  it("devolve as 27 subdivisões do IBGE para o Brasil sem chamar o pacote (LOC-13)", async () => {
    const csc = mockCsc();
    const service = createLocalidadesService({ csc, now: () => 10 });

    const subdivisions = await service.listSubdivisions("BR");

    expect(subdivisions).toHaveLength(27);
    expect(subdivisions.map((subdivision) => subdivision.codigo).sort()).toEqual(
      ESTADOS.map((estado) => estado.sigla).sort(),
    );
    expect(subdivisions).toContainEqual({ codigo: "SP", nome: "São Paulo" });
    expect(subdivisions[0]).toEqual({ codigo: "AC", nome: "Acre" });
    expect(csc.getStatesOfCountry).not.toHaveBeenCalled();
  });

  it("normaliza o código, descarta inválidos, deduplica e ordena por nome (LOC-13)", async () => {
    const csc = mockCsc();
    csc.getStatesOfCountry.mockResolvedValue([
      { iso2: "ca", name: "California" },
      { iso2: "CA", name: "California" },
      { iso2: "??", name: "X" },
      { iso2: "nc", name: "North Carolina" },
      { iso2: "al", name: "Alabama" },
    ]);
    const service = createLocalidadesService({ csc, now: () => 20 });

    const subdivisions: Subdivision[] = await service.listSubdivisions("US");

    expect(subdivisions).toEqual([
      { codigo: "AL", nome: "Alabama" },
      { codigo: "CA", nome: "California" },
      { codigo: "NC", nome: "North Carolina" },
    ]);
    for (const subdivision of subdivisions) {
      expect(subdivision.codigo).toMatch(/^[A-Z0-9]{1,10}$/);
    }
    expect(csc.getStatesOfCountry).toHaveBeenCalledWith("US");
  });
});

describe("listCities", () => {
  it("deduplica, apara e ordena as cidades do pacote (LOC-14)", async () => {
    const csc = mockCsc();
    csc.getStatesOfCountry.mockResolvedValue([{ iso2: "B", name: "Buenos Aires" }]);
    csc.getCitiesOfState.mockResolvedValue([
      { name: " La Plata " },
      { name: "Buenos Aires" },
      { name: "La Plata" },
      { name: "  " },
    ]);
    const service = createLocalidadesService({ csc, now: () => 30 });

    await expect(service.listCities("AR", "B")).resolves.toEqual([
      "Buenos Aires",
      "La Plata",
    ]);
    expect(csc.getCitiesOfState).toHaveBeenCalledWith("AR", "B");
  });

  it("rejeita estado que não existe no país antes de buscar cidades (LOC-16)", async () => {
    const csc = mockCsc();
    csc.getStatesOfCountry.mockResolvedValue([{ iso2: "B", name: "Buenos Aires" }]);
    const service = createLocalidadesService({ csc, now: () => 31 });

    await expect(service.listCities("AR", "Z")).rejects.toMatchObject({
      name: "LocalidadesServiceError",
      status: 400,
      message: "Estado inválido para o país",
    });
    expect(csc.getCitiesOfState).not.toHaveBeenCalled();
  });

  it("rejeita UF que não existe no Brasil antes de consultar o IBGE (LOC-16)", async () => {
    const csc = mockCsc();
    const fetchImpl = mockFetch([{ nome: "Aracaju" }]);
    const service = createLocalidadesService({ csc, fetchImpl, now: () => 32 });

    await expect(service.listCities("BR", "XX")).rejects.toMatchObject({
      status: 400,
      message: "Estado inválido para o país",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(csc.getCitiesOfState).not.toHaveBeenCalled();
  });

  it("usa o IBGE para o Brasil (LOC-14)", async () => {
    const csc = mockCsc();
    const fetchImpl = mockFetch([{ nome: "Aracaju" }, { nome: "Estância" }]);
    const service = createLocalidadesService({ csc, fetchImpl, now: () => 40 });

    await expect(service.listCities("BR", "SE")).resolves.toEqual([
      "Aracaju",
      "Estância",
    ]);
    expect(csc.getCitiesOfState).not.toHaveBeenCalled();
  });

  it("cai no pacote quando o IBGE falha no Brasil (LOC-14)", async () => {
    const csc = mockCsc();
    csc.getCitiesOfState.mockResolvedValue([{ name: "Macapá" }]);
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new Error("network down");
    });
    const service = createLocalidadesService({ csc, fetchImpl, now: () => 50 });

    await expect(service.listCities("BR", "AP")).resolves.toEqual(["Macapá"]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(csc.getCitiesOfState).toHaveBeenCalledWith("BR", "AP");
  });

  it("lança LocalidadesServiceError 502 quando o pacote falha (LOC-16)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const csc = mockCsc();
    csc.getStatesOfCountry.mockResolvedValue([{ iso2: "LIM", name: "Lima" }]);
    csc.getCitiesOfState.mockRejectedValue(new Error("dataset corrompido"));
    const service = createLocalidadesService({ csc, now: () => 60 });

    try {
      await expect(service.listCities("PE", "LIM")).rejects.toMatchObject({
        name: "LocalidadesServiceError",
        status: 502,
        message: MENSAGEM_INDISPONIVEL,
      });
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("não cacheia lista vazia de cidades (LOC-17)", async () => {
    const csc = mockCsc();
    csc.getStatesOfCountry.mockResolvedValue([{ iso2: "P", name: "Pichincha" }]);
    csc.getCitiesOfState.mockResolvedValue([]);
    const service = createLocalidadesService({ csc, now: () => 61 });

    await expect(service.listCities("EC", "P")).resolves.toEqual([]);
    await expect(service.listCities("EC", "P")).resolves.toEqual([]);

    expect(csc.getCitiesOfState).toHaveBeenCalledTimes(2);
  });

  it("não cacheia lista vazia de municípios do IBGE (LOC-17)", async () => {
    const csc = mockCsc();
    const fetchImpl = mockFetch([]);
    const service = createLocalidadesService({ csc, fetchImpl, now: () => 62 });

    await expect(service.listCities("BR", "RR")).resolves.toEqual([]);
    await expect(service.listCities("BR", "RR")).resolves.toEqual([]);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("cache 24 h / 300 chaves (LOC-17)", () => {
  it("reaproveita a lista e vence em exatamente 24 h + 1 ms", async () => {
    const csc = mockCsc();
    csc.getStatesOfCountry.mockResolvedValue([
      { iso2: "RM", name: "Región Metropolitana" },
    ]);
    let clock = 1_000;
    const service = createLocalidadesService({ csc, now: () => clock });

    await service.listSubdivisions("CL");
    clock += TTL_24H_MS;
    await expect(service.listSubdivisions("CL")).resolves.toEqual([
      { codigo: "RM", nome: "Región Metropolitana" },
    ]);
    expect(csc.getStatesOfCountry).toHaveBeenCalledTimes(1);

    clock += 1;
    await service.listSubdivisions("CL");
    expect(csc.getStatesOfCountry).toHaveBeenCalledTimes(2);
  });

  it("remove a chave mais antiga ao passar de 300 chaves", async () => {
    const csc = mockCsc();
    const subdivisoes = Array.from({ length: 301 }, (_, index) => ({
      iso2: `S${index + 1}`,
      name: `Subdivisão ${index + 1}`,
    }));
    csc.getStatesOfCountry.mockResolvedValue(subdivisoes);
    csc.getCitiesOfState.mockImplementation(async () => [{ name: "Cidade" }]);
    const service = createLocalidadesService({ csc, now: () => 70 });

    for (let index = 1; index <= 301; index += 1) {
      await service.listCities("CO", `S${index}`);
    }

    const chamadasAntes = csc.getCitiesOfState.mock.calls.length;
    expect(chamadasAntes).toBe(301);

    await service.listCities("CO", "S301");
    expect(csc.getCitiesOfState.mock.calls.length).toBe(chamadasAntes);

    await service.listCities("CO", "S1");
    expect(csc.getCitiesOfState.mock.calls.length).toBe(chamadasAntes + 1);
  });
});
