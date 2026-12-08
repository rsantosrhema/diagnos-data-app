import { readFile, readdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

const {
  mockVerifyInternalApiKey,
  mockListMunicipios,
  mockListSubdivisions,
  mockListCities,
  mockCreateLocalidadesService,
} = vi.hoisted(() => ({
  mockVerifyInternalApiKey: vi.fn(),
  mockListMunicipios: vi.fn(),
  mockListSubdivisions: vi.fn(),
  mockListCities: vi.fn(),
  mockCreateLocalidadesService: vi.fn(),
}));

vi.mock("@/lib/auth/internal-key", () => ({
  verifyInternalApiKey: mockVerifyInternalApiKey,
}));

vi.mock("@/lib/service/localidades-service", () => {
  class LocalidadesServiceError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
      super(message);
      this.name = "LocalidadesServiceError";
      this.status = status;
    }
  }

  return {
    createLocalidadesService: mockCreateLocalidadesService,
    LocalidadesServiceError,
  };
});

beforeAll(() => {
  process.env.INTERNAL_API_KEY = "a".repeat(64) + "-test-key-for-localidades-route";
});

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset();
  mockListMunicipios.mockReset();
  mockListSubdivisions.mockReset();
  mockListCities.mockReset();
  mockCreateLocalidadesService.mockReset();
  mockVerifyInternalApiKey.mockReturnValue(true);
  mockListMunicipios.mockResolvedValue([]);
  mockListSubdivisions.mockResolvedValue([]);
  mockListCities.mockResolvedValue([]);
  mockCreateLocalidadesService.mockReturnValue({
    listMunicipios: mockListMunicipios,
    listSubdivisions: mockListSubdivisions,
    listCities: mockListCities,
  });
});

function makeRequest(query = "") {
  return new Request(`http://localhost/api/localidades${query}`, {
    method: "GET",
    headers: {
      "x-internal-api-key": process.env.INTERNAL_API_KEY ?? "",
    },
  });
}

async function importGet() {
  const { GET } = await import("./route");
  return GET;
}

async function serviceError(
  message = "Serviço de localidades indisponível",
  status = 502,
) {
  const { LocalidadesServiceError } = await import(
    "@/lib/service/localidades-service"
  );
  return new LocalidadesServiceError(message, status);
}

describe("GET /api/localidades", () => {
  describe("modo legado ?uf", () => {
    it("retorna 200 com { municipios } e chama o service com a UF (LOC-06)", async () => {
      mockListMunicipios.mockResolvedValue(["Americana", "Campinas", "São Paulo"]);
      const GET = await importGet();

      const res = await GET(makeRequest("?uf=SP"));

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ municipios: ["Americana", "Campinas", "São Paulo"] });
      expect(mockListMunicipios).toHaveBeenCalledWith("SP");
    });

    it("retorna 400 quando nenhum parâmetro é enviado (LOC-15)", async () => {
      const GET = await importGet();

      const res = await GET(makeRequest());

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("UF inválida");
      expect(mockListMunicipios).not.toHaveBeenCalled();
    });

    it("retorna 400 para UF fora das 27 siglas (LOC-08)", async () => {
      const GET = await importGet();

      const res = await GET(makeRequest("?uf=XX"));

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("UF inválida");
      expect(mockListMunicipios).not.toHaveBeenCalled();
    });

    it("retorna 400 para sigla em minúscula (LOC-08)", async () => {
      const GET = await importGet();

      const res = await GET(makeRequest("?uf=sp"));

      expect(res.status).toBe(400);
      expect(mockListMunicipios).not.toHaveBeenCalled();
    });
  });

  describe("modo ?pais", () => {
    it("retorna 200 com { subdivisoes } do país (LOC-13)", async () => {
      mockListSubdivisions.mockResolvedValue([
        { codigo: "B", nome: "Buenos Aires" },
        { codigo: "C", nome: "Ciudad Autónoma de Buenos Aires" },
      ]);
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=AR"));

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({
        subdivisoes: [
          { codigo: "B", nome: "Buenos Aires" },
          { codigo: "C", nome: "Ciudad Autónoma de Buenos Aires" },
        ],
      });
      expect(mockListSubdivisions).toHaveBeenCalledWith("AR");
    });

    it("retorna 400 para país desconhecido (LOC-16)", async () => {
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=ZZ"));

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("País inválido");
      expect(mockListSubdivisions).not.toHaveBeenCalled();
    });

    it("retorna 400 para país em minúscula (LOC-16)", async () => {
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=ar"));

      expect(res.status).toBe(400);
      expect(mockListSubdivisions).not.toHaveBeenCalled();
    });

    it("retorna 502 quando o service falha (LOC-16)", async () => {
      mockListSubdivisions.mockRejectedValue(await serviceError());
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=US"));

      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error).toBe("Serviço de localidades indisponível");
    });
  });

  describe("modo ?pais&estado", () => {
    it("normaliza o estado para maiúsculas e responde { cidades } (LOC-14)", async () => {
      mockListCities.mockResolvedValue(["La Plata", "Buenos Aires"]);
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=AR&estado=b"));

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({
        cidades: ["La Plata", "Buenos Aires"],
      });
      expect(mockListCities).toHaveBeenCalledWith("AR", "B");
    });

    it("retorna 400 para estado fora do padrão (LOC-16)", async () => {
      const GET = await importGet();

      for (const estado of ["../x", "b?x", "A/B", "São Paulo"]) {
        const res = await GET(
          makeRequest(`?pais=AR&estado=${encodeURIComponent(estado)}`),
        );
        expect(res.status, estado).toBe(400);
        const body = await res.json();
        expect(body.error).toBe("Estado inválido");
      }
      expect(mockListCities).not.toHaveBeenCalled();
    });

    it("retorna 400 quando o estado não existe no país (LOC-16)", async () => {
      mockListCities.mockRejectedValue(
        await serviceError("Estado inválido para o país", 400),
      );
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=AR&estado=Z"));

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Estado inválido para o país");
      expect(mockListCities).toHaveBeenCalledWith("AR", "Z");
    });

    it("retorna 502 quando o service falha (LOC-16)", async () => {
      mockListCities.mockRejectedValue(await serviceError());
      const GET = await importGet();

      const res = await GET(makeRequest("?pais=AR&estado=B"));

      expect(res.status).toBe(502);
    });
  });

  it("responde 200 com cache-control public, max-age=86400 (LOC-13)", async () => {
    const GET = await importGet();

    const res = await GET(makeRequest("?pais=AR"));

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
  });

  it("retorna 401 sem internal key válida e não cria o service (LOC-08)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const GET = await importGet();

    const res = await GET(makeRequest("?uf=SP"));

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Chave interna inválida");
    expect(mockCreateLocalidadesService).not.toHaveBeenCalled();
    expect(mockListMunicipios).not.toHaveBeenCalled();
  });

  it("retorna 500 genérico em erro inesperado sem vazar a mensagem interna", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockListMunicipios.mockRejectedValue(
      new Error("falha interna do ibge: token=segredo"),
    );
    const GET = await importGet();

    try {
      const res = await GET(makeRequest("?uf=SP"));

      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body).toEqual({ error: "Erro interno" });
      expect(JSON.stringify(body)).not.toContain("token=segredo");
      expect(errorSpy).toHaveBeenCalledWith(
        "[localidades] falha inesperada ao listar localidades:",
        expect.objectContaining({ message: "falha interna do ibge: token=segredo" }),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});

const CLIENT_ROOTS = ["src/app", "src/components"];
const SERVER_ONLY_SPECIFIER = "@countrystatecity/countries";

async function listSourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listSourceFiles(path)));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(path);
    }
  }

  return files;
}

describe("dataset de localidades fora do bundle do cliente (LOC-18)", () => {
  it("nenhum arquivo de src/app (fora de src/app/api) ou src/components importa o pacote", async () => {
    const root = process.cwd();
    const offenders: string[] = [];

    for (const directory of CLIENT_ROOTS) {
      const absolute = resolve(root, directory);
      for (const file of await listSourceFiles(absolute)) {
        const relativePath = relative(root, file);
        if (relativePath.startsWith(join("src", "app", "api"))) continue;
        const contents = await readFile(file, "utf8");
        if (contents.includes(SERVER_ONLY_SPECIFIER)) {
          offenders.push(relativePath);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
