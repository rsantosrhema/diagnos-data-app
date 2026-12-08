import { describe, expect, it, vi } from "vitest";

import { BRASILAPI_USER_AGENT, fetchCnpjData } from "./brasilapi";

const CNPJ = "11222333000181";
const CNPJ_ALFANUMERICO = "12ABC34501DE35";
const URL_ESPERADA = `https://brasilapi.com.br/api/cnpj/v1/${CNPJ}`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fetchComResposta(body: unknown, status = 200) {
  const mock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    jsonResponse(body, status),
  );
  return { mock, fetchImpl: mock as unknown as typeof fetch };
}

function empresa(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    razao_social: "RHEMA DATA LTDA",
    nome_fantasia: "Rhema",
    cnae_fiscal: 6201500,
    cnae_fiscal_descricao: "Desenvolvimento de programas de computador sob encomenda",
    cnaes_secundarios: [
      { codigo: 6202300, descricao: "Desenvolvimento e licenciamento de programas" },
    ],
    municipio: "SAO PAULO",
    uf: "SP",
    descricao_situacao_cadastral: "ATIVA",
    porte: "DEMAIS",
    descricao_porte: "Demais",
    data_inicio_atividade: "2020-01-15",
    qsa: [{ nome_socio: "FULANO DE TAL", qualificacao_socio: "Sócio-Administrador" }],
    ...overrides,
  };
}

describe("fetchCnpjData — chamada HTTP", () => {
  it("busca a URL exata da BrasilAPI com accept json, user-agent e signal", async () => {
    const { mock, fetchImpl } = fetchComResposta(empresa());

    await fetchCnpjData(CNPJ, { fetchImpl });

    expect(mock).toHaveBeenCalledTimes(1);
    const [url, init] = mock.mock.calls[0] ?? [];
    expect(url).toBe("https://brasilapi.com.br/api/cnpj/v1/11222333000181");
    expect(init?.headers).toEqual({
      accept: "application/json",
      "user-agent": "DiagnosDataApp/1.0 (+https://rhemadata.com.br)",
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("exporta o user-agent usado na chamada", () => {
    expect(BRASILAPI_USER_AGENT).toBe("DiagnosDataApp/1.0 (+https://rhemadata.com.br)");
  });

  it("codifica o CNPJ antes de montar a URL", async () => {
    const { mock, fetchImpl } = fetchComResposta(empresa());

    await fetchCnpjData("11222333/0001-81", { fetchImpl });

    expect(mock.mock.calls[0]?.[0]).toBe(
      "https://brasilapi.com.br/api/cnpj/v1/11222333%2F0001-81",
    );
  });
});

describe("fetchCnpjData — resposta 200", () => {
  it("mapeia o payload e descarta sócios e chaves desconhecidas", async () => {
    const { fetchImpl } = fetchComResposta(empresa());

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toEqual({
      status: "ok",
      dados: {
        razao_social: "RHEMA DATA LTDA",
        nome_fantasia: "Rhema",
        cnae_principal: {
          codigo: "6201500",
          descricao: "Desenvolvimento de programas de computador sob encomenda",
        },
        cnaes_secundarios: [
          { codigo: "6202300", descricao: "Desenvolvimento e licenciamento de programas" },
        ],
        municipio: "SAO PAULO",
        uf: "SP",
        situacao_cadastral: "ATIVA",
        porte: "DEMAIS",
        data_inicio_atividade: "2020-01-15",
      },
    });
    const serializado = JSON.stringify(result);
    expect(serializado).not.toContain("FULANO");
    expect(serializado).not.toContain("qsa");
    expect(serializado).not.toContain("nome_socio");
  });

  it("normaliza nome_fantasia vazio para null", async () => {
    const { fetchImpl } = fetchComResposta(empresa({ nome_fantasia: "" }));

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toMatchObject({ status: "ok", dados: { nome_fantasia: null } });
  });

  it("descarta CNAEs secundários com código 0 e vazio", async () => {
    const { fetchImpl } = fetchComResposta(
      empresa({
        cnaes_secundarios: [
          { codigo: 0, descricao: "" },
          { codigo: "0", descricao: "Zero" },
          { codigo: "", descricao: "Vazio" },
          { codigo: 4930202, descricao: "Transporte rodoviário de carga" },
        ],
      }),
    );

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toMatchObject({
      status: "ok",
      dados: { cnaes_secundarios: [{ codigo: "4930202", descricao: "Transporte rodoviário de carga" }] },
    });
  });

  it("mantém no máximo 20 CNAEs secundários", async () => {
    const trinta = Array.from({ length: 30 }, (_valor, index) => ({
      codigo: 1000000 + index,
      descricao: `CNAE ${index}`,
    }));
    const { fetchImpl } = fetchComResposta(empresa({ cnaes_secundarios: trinta }));

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.dados.cnaes_secundarios).toHaveLength(20);
    expect(result.dados.cnaes_secundarios[0]?.codigo).toBe("1000000");
    expect(result.dados.cnaes_secundarios[19]?.codigo).toBe("1000019");
  });

  it("trunca campos no limite do schema sem acrescentar reticências", async () => {
    const { fetchImpl } = fetchComResposta(
      empresa({
        razao_social: "R".repeat(260),
        nome_fantasia: "N".repeat(260),
        municipio: "M".repeat(150),
        uf: "SÃO PAULO",
        descricao_situacao_cadastral: "S".repeat(90),
        porte: "P".repeat(90),
        data_inicio_atividade: "2020-01-15T00:00:00",
      }),
    );

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") throw new Error("esperava ok");
    expect(result.dados.razao_social).toHaveLength(200);
    expect(result.dados.nome_fantasia).toHaveLength(200);
    expect(result.dados.municipio).toHaveLength(120);
    expect(result.dados.uf).toBe("SÃ");
    expect(result.dados.situacao_cadastral).toHaveLength(60);
    expect(result.dados.porte).toHaveLength(60);
    expect(result.dados.data_inicio_atividade).toBe("2020-01-15");
    expect(result.dados.razao_social.endsWith("...")).toBe(false);
  });

  it("remove caracteres de controle do texto", async () => {
    const { fetchImpl } = fetchComResposta(
      empresa({ razao_social: "RHEMA\u0000 DATA\u202E LTDA" }),
    );

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toMatchObject({ status: "ok", dados: { razao_social: "RHEMA  DATA  LTDA" } });
  });

  it("usa descricao_porte quando porte está ausente", async () => {
    const { fetchImpl } = fetchComResposta(empresa({ porte: null }));

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toMatchObject({ status: "ok", dados: { porte: "Demais" } });
  });

  it("zera cnae_principal quando o código está ausente", async () => {
    const { fetchImpl } = fetchComResposta(
      empresa({ cnae_fiscal: null, cnae_fiscal_descricao: null }),
    );

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toMatchObject({
      status: "ok",
      dados: {
        cnae_principal: null,
        situacao_cadastral: "ATIVA",
      },
    });
  });

  it("devolve indisponivel quando falta razao_social", async () => {
    const { fetchImpl } = fetchComResposta({ nome_fantasia: "Rhema" });

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toEqual({ status: "indisponivel" });
  });

  it("devolve indisponivel para JSON inválido", async () => {
    const mock = vi.fn(async () => new Response("nao e json", { status: 200 }));
    const fetchImpl = mock as unknown as typeof fetch;

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toEqual({ status: "indisponivel" });
  });
});

describe("fetchCnpjData — mapeamento de status HTTP", () => {
  it("404 vira nao_encontrado", async () => {
    const { fetchImpl } = fetchComResposta({ message: "CNPJ não encontrado" }, 404);

    await expect(fetchCnpjData(CNPJ, { fetchImpl })).resolves.toEqual({
      status: "nao_encontrado",
    });
  });

  it("400 vira invalido", async () => {
    const { fetchImpl } = fetchComResposta({ message: "CNPJ inválido" }, 400);

    await expect(fetchCnpjData(CNPJ, { fetchImpl })).resolves.toEqual({ status: "invalido" });
  });

  it("429 (rate limit) vira indisponivel", async () => {
    const { fetchImpl } = fetchComResposta({ message: "rate limit" }, 429);

    await expect(fetchCnpjData(CNPJ, { fetchImpl })).resolves.toEqual({
      status: "indisponivel",
    });
  });

  it.each([500, 503])("%i vira indisponivel", async (status) => {
    const { fetchImpl } = fetchComResposta({ message: "erro" }, status);

    await expect(fetchCnpjData(CNPJ, { fetchImpl })).resolves.toEqual({
      status: "indisponivel",
    });
  });

  it("exceção de rede vira indisponivel", async () => {
    const mock = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const fetchImpl = mock as unknown as typeof fetch;

    await expect(fetchCnpjData(CNPJ, { fetchImpl })).resolves.toEqual({
      status: "indisponivel",
    });
  });
});

describe("fetchCnpjData — CNPJ alfanumérico (PERF-29)", () => {
  it.each([400, 404, 429, 500])("status %i vira indisponivel", async (status) => {
    const { fetchImpl } = fetchComResposta({ message: "erro" }, status);

    await expect(fetchCnpjData(CNPJ_ALFANUMERICO, { fetchImpl })).resolves.toEqual({
      status: "indisponivel",
    });
  });

  it("200 com payload válido continua ok", async () => {
    const { mock, fetchImpl } = fetchComResposta(empresa({ razao_social: "EMPRESA ALFA LTDA" }));

    const result = await fetchCnpjData(CNPJ_ALFANUMERICO, { fetchImpl });

    expect(mock.mock.calls[0]?.[0]).toBe(
      "https://brasilapi.com.br/api/cnpj/v1/12ABC34501DE35",
    );
    expect(result).toMatchObject({ status: "ok", dados: { razao_social: "EMPRESA ALFA LTDA" } });
  });
});

describe("fetchCnpjData — timeout e aborto", () => {
  it("estoura em 6000 ms quando o fetch nunca resolve", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = (() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;
      let resolvido = false;
      const promessa = fetchCnpjData(CNPJ, { fetchImpl }).then((resultado) => {
        resolvido = true;
        return resultado;
      });

      await vi.advanceTimersByTimeAsync(5999);
      expect(resolvido).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      await expect(promessa).resolves.toEqual({ status: "indisponivel" });
      expect(resolvido).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("honra timeoutMs customizado", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = (() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;
      const promessa = fetchCnpjData(CNPJ, { fetchImpl, timeoutMs: 1000 });

      await vi.advanceTimersByTimeAsync(999);
      await vi.advanceTimersByTimeAsync(1);

      await expect(promessa).resolves.toEqual({ status: "indisponivel" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("o prazo também cobre um corpo que nunca resolve e aborta o controller", async () => {
    vi.useFakeTimers();
    try {
      const corpoInfinito = new ReadableStream<Uint8Array>({ start() {} });
      let sinal: AbortSignal | undefined;
      const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
        sinal = init?.signal ?? undefined;
        return new Response(corpoInfinito, { status: 200 });
      }) as unknown as typeof fetch;
      let resolvido = false;
      const promessa = fetchCnpjData(CNPJ, { fetchImpl }).then((resultado) => {
        resolvido = true;
        return resultado;
      });

      await vi.advanceTimersByTimeAsync(5999);
      expect(resolvido).toBe(false);
      expect(sinal?.aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      await expect(promessa).resolves.toEqual({ status: "indisponivel" });
      expect(resolvido).toBe(true);
      expect(sinal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("recusa corpo maior que o limite mesmo com JSON válido", async () => {
    const corpoGrande = `${JSON.stringify(empresa())}${" ".repeat(512 * 1024)}`;
    const fetchImpl = (async () =>
      new Response(corpoGrande, { status: 200 })) as unknown as typeof fetch;

    const result = await fetchCnpjData(CNPJ, { fetchImpl });

    expect(result).toEqual({ status: "indisponivel" });
  });

  it("aborta pelo signal externo", async () => {
    const controller = new AbortController();
    const fetchImpl = (() => new Promise<Response>(() => undefined)) as unknown as typeof fetch;

    const promessa = fetchCnpjData(CNPJ, { fetchImpl, signal: controller.signal });
    controller.abort();

    await expect(promessa).resolves.toEqual({ status: "indisponivel" });
  });

  it("não chama o fetch quando o signal já está abortado", async () => {
    const controller = new AbortController();
    controller.abort();
    const { mock, fetchImpl } = fetchComResposta(empresa());

    const result = await fetchCnpjData(CNPJ, { fetchImpl, signal: controller.signal });

    expect(result).toEqual({ status: "indisponivel" });
    expect(mock).not.toHaveBeenCalled();
  });
});
