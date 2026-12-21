import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { AnalyticsConfig } from "./config";
import { analyticsEmitter, createAnalyticsEmitter } from "./server";

const WEBSITE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const LEAD_ID = "11111111-2222-4333-8444-555555555555";

const SERVER_CONFIG: AnalyticsConfig = {
  tracker: null,
  server: {
    endpoint: "https://analytics.rhemadata.com/api/send",
    websiteId: WEBSITE_ID,
    hostname: "diagnosdata.rhemadata.com",
  },
  dashboardUrl: null,
};

const DISABLED_CONFIG: AnalyticsConfig = {
  tracker: null,
  server: null,
  dashboardUrl: null,
};

type FetchImpl = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

function makeFetch(impl?: FetchImpl) {
  return vi.fn(
    impl ??
      (async (_input: RequestInfo | URL, _init?: RequestInit) =>
        ({ ok: true }) as Response),
  );
}

function createEmitter(fetchMock: ReturnType<typeof makeFetch>, warn = vi.fn()) {
  const emitter = createAnalyticsEmitter({
    fetch: fetchMock as unknown as typeof fetch,
    config: () => SERVER_CONFIG,
    warn,
  });
  return { emitter, warn };
}

describe("createAnalyticsEmitter", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("não chama fetch nem warn quando o server está desligado na config", async () => {
    const fetchMock = makeFetch();
    const warn = vi.fn();
    const emitter = createAnalyticsEmitter({
      fetch: fetchMock as unknown as typeof fetch,
      config: () => DISABLED_CONFIG,
      warn,
    });

    await expect(
      emitter.emit("lead_created", { leadId: LEAD_ID, data: { pais: "BR" } }),
    ).resolves.toBeUndefined();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("faz POST no endpoint com headers e corpo exatos para lead_created", async () => {
    const fetchMock = makeFetch();
    const { emitter, warn } = createEmitter(fetchMock);

    await emitter.emit("lead_created", { leadId: LEAD_ID, data: { pais: "BR" } });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://analytics.rhemadata.com/api/send");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      "User-Agent": "DiagnosServer/1.0",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      type: "event",
      payload: {
        website: WEBSITE_ID,
        hostname: "diagnosdata.rhemadata.com",
        url: "/_server/lead_created",
        name: "lead_created",
        id: LEAD_ID,
        data: { pais: "BR" },
      },
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(warn).not.toHaveBeenCalled();
  });

  it("envia data como objeto vazio e URL /_server/<evento> em evento sem dados", async () => {
    const fetchMock = makeFetch();
    const { emitter } = createEmitter(fetchMock);

    await emitter.emit("report_generated", { leadId: LEAD_ID });

    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.payload).toEqual({
      website: WEBSITE_ID,
      hostname: "diagnosdata.rhemadata.com",
      url: "/_server/report_generated",
      name: "report_generated",
      id: LEAD_ID,
      data: {},
    });
  });

  it("descarta chaves fora da allowlist antes de montar o corpo", async () => {
    const fetchMock = makeFetch();
    const { emitter } = createEmitter(fetchMock);

    await emitter.emit("lead_created", {
      leadId: LEAD_ID,
      data: {
        pais: "BR",
        name: "Ana Souza",
        email: "ana@empresa.com",
        phone: "+55 11 99999-0000",
        company: "Empresa SA",
        site: "https://empresa.com",
        cnpj: "12.345.678/0001-99",
        businessDescription: "Vendemos software",
        answers: ["d01=4"],
      },
    });

    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.payload.data).toEqual({ pais: "BR" });
    expect(JSON.stringify(body)).not.toContain("ana@empresa.com");
    expect(JSON.stringify(body)).not.toContain("Ana Souza");
  });

  it("não envia quando os dados não passam na validação do evento", async () => {
    const fetchMock = makeFetch();
    const { emitter, warn } = createEmitter(fetchMock);

    await expect(
      emitter.emit("lead_created", { leadId: LEAD_ID, data: { email: "ana@x.com" } }),
    ).resolves.toBeUndefined();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("resolve sem lançar e avisa com mensagem genérica quando a resposta é fora de 2xx", async () => {
    const fetchMock = makeFetch(
      async () => ({ ok: false, status: 500 }) as Response,
    );
    const { emitter, warn } = createEmitter(fetchMock);

    await expect(
      emitter.emit("screener_submitted", {
        leadId: LEAD_ID,
        data: { faixa: "Emergente" },
      }),
    ).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls).toEqual([["[analytics] envio falhou"]]);
    expect(String(warn.mock.calls[0][0])).not.toContain(LEAD_ID);
  });

  it("resolve sem lançar e avisa com mensagem genérica quando fetch rejeita", async () => {
    const fetchMock = makeFetch(async () => {
      throw new Error(`falha de rede ${LEAD_ID}`);
    });
    const { emitter, warn } = createEmitter(fetchMock);

    await expect(
      emitter.emit("report_opened", { leadId: LEAD_ID }),
    ).resolves.toBeUndefined();

    expect(warn.mock.calls).toEqual([["[analytics] envio falhou"]]);
    expect(String(warn.mock.calls[0][0])).not.toContain(LEAD_ID);
    expect(String(warn.mock.calls[0][0])).not.toContain("report_opened");
  });

  it("resolve sem lançar quando fetch lança de forma síncrona", async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => {
      throw new Error("throw síncrono");
    });
    const { emitter, warn } = createEmitter(
      fetchMock as unknown as ReturnType<typeof makeFetch>,
    );

    await expect(
      emitter.emit("report_email_sent", { leadId: LEAD_ID }),
    ).resolves.toBeUndefined();

    expect(warn.mock.calls).toEqual([["[analytics] envio falhou"]]);
  });

  it("aborta por timeout de 2000 ms e resolve com aviso genérico", async () => {
    vi.useFakeTimers();
    const fetchMock = makeFetch(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("abortado"));
          });
        }),
    );
    const { emitter, warn } = createEmitter(fetchMock);

    const pending = emitter.emit("report_opened", { leadId: LEAD_ID });
    const signal = fetchMock.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1999);
    expect(signal?.aborted).toBe(false);
    expect(warn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBeUndefined();
    expect(signal?.aborted).toBe(true);
    expect(warn.mock.calls).toEqual([["[analytics] envio falhou"]]);
  });

  it("limpa o timer de timeout após sucesso", async () => {
    vi.useFakeTimers();
    const fetchMock = makeFetch();
    const { emitter, warn } = createEmitter(fetchMock);

    await emitter.emit("report_generated", { leadId: LEAD_ID });
    const signal = fetchMock.mock.calls[0][1]?.signal;

    await vi.advanceTimersByTimeAsync(3000);

    expect(signal?.aborted).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("singleton analyticsEmitter não chama rede com as variáveis ausentes", async () => {
    for (const key of [
      "NEXT_PUBLIC_UMAMI_SCRIPT_URL",
      "NEXT_PUBLIC_UMAMI_WEBSITE_ID",
      "NEXT_PUBLIC_APP_URL",
      "UMAMI_HOST_URL",
      "UMAMI_WEBSITE_ID",
      "UMAMI_DASHBOARD_URL",
      "ANALYTICS_SERVER_ENABLED",
    ]) {
      vi.stubEnv(key, "");
    }
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      analyticsEmitter.emit("report_generated", { leadId: LEAD_ID }),
    ).resolves.toBeUndefined();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("singleton analyticsEmitter usa a config das variáveis de ambiente quando ligado", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://diagnosdata.rhemadata.com");
    vi.stubEnv("UMAMI_HOST_URL", "https://analytics.rhemadata.com");
    vi.stubEnv("UMAMI_WEBSITE_ID", WEBSITE_ID);
    vi.stubEnv("ANALYTICS_SERVER_ENABLED", "true");
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        ({ ok: true }) as Response,
    );
    vi.stubGlobal("fetch", fetchMock);

    await analyticsEmitter.emit("report_email_sent", { leadId: LEAD_ID });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.payload.website).toBe(WEBSITE_ID);
    expect(body.payload.hostname).toBe("diagnosdata.rhemadata.com");
    expect(body.payload.name).toBe("report_email_sent");
  });
});
