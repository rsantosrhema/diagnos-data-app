import { describe, expect, it, vi } from "vitest";
import { BEFORE_SEND_SOURCE, createBeforeSend } from "./before-send";

function storageWith(value: string | null = null): Pick<Storage, "getItem"> {
  return { getItem: () => value };
}

describe("BEFORE_SEND_SOURCE", () => {
  it("atribui window.diagnosAnalyticsBeforeSend em JavaScript ES5", () => {
    expect(BEFORE_SEND_SOURCE).toContain(
      "window.diagnosAnalyticsBeforeSend = function (type, payload)",
    );
    expect(BEFORE_SEND_SOURCE).not.toMatch(/=>|\bconst\b|\blet\b|\bclass\b/);
    expect(BEFORE_SEND_SOURCE).not.toMatch(/import\b|require\(/);
  });

  it("compila isoladamente e instala a função no window falso", () => {
    const fakeWindow: Record<string, unknown> = {};
    const install = new Function(
      "window",
      "localStorage",
      BEFORE_SEND_SOURCE,
    ) as (
      win: Record<string, unknown>,
      storage: Pick<Storage, "getItem">,
    ) => void;

    install(fakeWindow, storageWith(null));

    expect(typeof fakeWindow.diagnosAnalyticsBeforeSend).toBe("function");
  });
});

describe("createBeforeSend", () => {
  it("mantém o payload em /, /diagnostico e /privacidade", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    for (const url of ["/", "/diagnostico", "/privacidade"]) {
      const payload = { url };
      expect(beforeSend("pageview", payload)).toBe(payload);
    }
  });

  it("cancela envio em /admin", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    expect(beforeSend("pageview", { url: "/admin" })).toBe(false);
    expect(beforeSend("pageview", { url: "/admin/leads/123" })).toBe(false);
  });

  it("cancela envio em /api", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    expect(beforeSend("event", { url: "/api/leads" })).toBe(false);
  });

  it("cancela envio em /r/", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    expect(beforeSend("pageview", { url: "/r/" })).toBe(false);
    expect(beforeSend("pageview", { url: "/r/token-secreto" })).toBe(false);
  });

  it("cancela envio em URLs absolutas das rotas internas", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    for (const url of [
      "http://localhost:3000/admin",
      "http://localhost:3000/admin/leads/123",
      "http://localhost:3000/api/leads",
      "https://diagnosdata.rhemadata.com/r/",
      "https://diagnosdata.rhemadata.com/r/token-secreto",
    ]) {
      expect(beforeSend("pageview", { url })).toBe(false);
    }
  });

  it("mantém o payload em URLs absolutas públicas", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    for (const url of [
      "http://localhost:3000/",
      "http://localhost:3000/diagnostico",
      "https://diagnosdata.rhemadata.com/privacidade",
    ]) {
      const payload = { url };
      expect(beforeSend("pageview", payload)).toBe(payload);
    }
  });

  it("cancela qualquer envio quando há opt-out não vazio", () => {
    const beforeSend = createBeforeSend(storageWith("1"));

    expect(beforeSend("pageview", { url: "/" })).toBe(false);
    expect(beforeSend("event", { url: "/diagnostico" })).toBe(false);
  });

  it("permite envio quando o opt-out existe mas está vazio", () => {
    const beforeSend = createBeforeSend(storageWith(""));
    const payload = { url: "/diagnostico" };

    expect(beforeSend("pageview", payload)).toBe(payload);
  });

  it("lê a chave diagnos.analytics.optout do storage", () => {
    const getItem = vi.fn(() => null);
    const beforeSend = createBeforeSend({ getItem });

    beforeSend("pageview", { url: "/" });

    expect(getItem).toHaveBeenCalledWith("diagnos.analytics.optout");
  });

  it("retorna false sem lançar quando getItem lança", () => {
    const beforeSend = createBeforeSend({
      getItem() {
        throw new Error("storage bloqueado");
      },
    });

    expect(beforeSend("pageview", { url: "/" })).toBe(false);
  });

  it("retorna false para payload sem url", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    expect(beforeSend("pageview", {})).toBe(false);
    expect(beforeSend("pageview", { url: "" })).toBe(false);
  });

  it("retorna false para payload que não é objeto", () => {
    const beforeSend = createBeforeSend(storageWith(null));

    expect(beforeSend("pageview", null as unknown as { url?: string })).toBe(
      false,
    );
    expect(
      beforeSend("pageview", undefined as unknown as { url?: string }),
    ).toBe(false);
    expect(beforeSend("pageview", "texto" as unknown as { url?: string })).toBe(
      false,
    );
    expect(beforeSend("pageview", 42 as unknown as { url?: string })).toBe(false);
  });
});
