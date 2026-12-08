import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { dispatchWorker, getWorkerBaseUrl } from "./dispatch-worker";

const INTERNAL_KEY = "a".repeat(64);

function makeRequest(url = "http://localhost/api/admin/business-profile/confirm"): Request {
  return new Request(url, {
    method: "POST",
    headers: { host: "localhost" },
  });
}

beforeEach(() => {
  process.env.INTERNAL_API_KEY = INTERNAL_KEY;
  delete process.env.NEXT_PUBLIC_APP_URL;
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_APP_URL;
});

describe("getWorkerBaseUrl", () => {
  it("prefere NEXT_PUBLIC_APP_URL sem barra final", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://diagnosdata.rhemadata.com/";
    expect(getWorkerBaseUrl(makeRequest())).toBe("https://diagnosdata.rhemadata.com");
  });

  it("usa a origem da requisição quando não há env", () => {
    const req = new Request("https://rhemadata.vercel.app/api/x", {
      headers: { host: "rhemadata.vercel.app" },
    });
    expect(getWorkerBaseUrl(req)).toBe("https://rhemadata.vercel.app");
  });
});

describe("dispatchWorker", () => {
  it("faz POST no worker com a chave interna (REV-20)", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost";
    const fetchMock = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await dispatchWorker(makeRequest());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost/api/analysis-worker");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-internal-api-key"]).toBe(
      INTERNAL_KEY,
    );
  });

  it("não chama fetch sem INTERNAL_API_KEY (REV-20)", async () => {
    delete process.env.INTERNAL_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await dispatchWorker(makeRequest());

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("não loga erro quando o fetch estoura o timeout (REV-20)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const timeout = new Error("aborted");
    timeout.name = "TimeoutError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));

    await dispatchWorker(makeRequest());

    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("loga quando o worker responde com erro HTTP (REV-20)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("quebrou", { status: 500 })),
    );

    await dispatchWorker(makeRequest());

    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
