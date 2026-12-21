// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { identifyLead, resetAnalyticsClientForTests, track } from "./client";

type TestWindow = Window & { umami?: unknown };

function setUmami(umami: unknown): void {
  (window as TestWindow).umami = umami;
}

function clearUmami(): void {
  delete (window as TestWindow).umami;
}

function leadUuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

const VALID_LEAD_ID = "550e8400-e29b-41d4-a716-446655440000";

beforeEach(() => {
  vi.useFakeTimers();
  resetAnalyticsClientForTests();
  clearUmami();
});

afterEach(() => {
  resetAnalyticsClientForTests();
  vi.unstubAllGlobals();
  if (typeof window !== "undefined") clearUmami();
  vi.useRealTimers();
});

describe("track com window.umami presente", () => {
  it("chama umami.track com o nome e os dados sanitizados", () => {
    const umamiTrack = vi.fn();
    const umamiIdentify = vi.fn();
    setUmami({ track: umamiTrack, identify: umamiIdentify });

    track("wizard_step_viewed", {
      step: "d01",
      index: 2,
      email: "ana@empresa.com",
      name: "Ana Souza",
    });

    expect(umamiTrack).toHaveBeenCalledTimes(1);
    expect(umamiTrack).toHaveBeenCalledWith("wizard_step_viewed", {
      step: "d01",
      index: 2,
    });
    expect(umamiIdentify).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("envia objeto vazio para evento sem dados e descarta PII", () => {
    const umamiTrack = vi.fn();
    setUmami({ track: umamiTrack, identify: vi.fn() });

    track("landing_cta_click", { phone: "+55 11 99999-0000", company: "X" });

    expect(umamiTrack).toHaveBeenCalledWith("landing_cta_click", {});
  });

  it("descarta evento com dados inválidos sem chamar umami", () => {
    const umamiTrack = vi.fn();
    setUmami({ track: umamiTrack, identify: vi.fn() });

    track("wizard_step_viewed", { step: "step_invalido", index: 0 });

    expect(umamiTrack).not.toHaveBeenCalled();
  });
});

describe("identifyLead", () => {
  it("chama umami.identify com leadId UUID válido", () => {
    const umamiIdentify = vi.fn();
    setUmami({ track: vi.fn(), identify: umamiIdentify });

    identifyLead(VALID_LEAD_ID);

    expect(umamiIdentify).toHaveBeenCalledTimes(1);
    expect(umamiIdentify).toHaveBeenCalledWith(VALID_LEAD_ID);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aceita UUID em maiúsculas", () => {
    const umamiIdentify = vi.fn();
    setUmami({ track: vi.fn(), identify: umamiIdentify });

    identifyLead(VALID_LEAD_ID.toUpperCase());

    expect(umamiIdentify).toHaveBeenCalledWith(VALID_LEAD_ID.toUpperCase());
  });

  it("ignora o que não é UUID v1-v8 e não enfileira", () => {
    const umamiIdentify = vi.fn();

    for (const invalid of [
      "",
      "lead-123",
      "550e8400-e29b-41d4-a716-44665544000",
      "550e8400-e29b-91d4-a716-446655440000",
      "550e8400-e29b-41d4-c716-446655440000",
      "550e8400-e29b-01d4-a716-446655440000",
      "nao-e-uuid",
    ]) {
      identifyLead(invalid);
    }

    expect(vi.getTimerCount()).toBe(0);
    setUmami({ track: vi.fn(), identify: umamiIdentify });
    vi.advanceTimersByTime(5000);
    expect(umamiIdentify).not.toHaveBeenCalled();
  });
});

describe("fila sem window.umami", () => {
  it("mantém track e identify em ordem e envia quando umami aparece", () => {
    const calls: unknown[][] = [];

    track("wizard_step_viewed", { step: "info", index: 0 });
    identifyLead(VALID_LEAD_ID);
    track("landing_cta_click");

    expect(vi.getTimerCount()).toBe(1);

    const umamiTrack = vi.fn(
      (name: string, data?: Record<string, string | number>) => {
        calls.push(["track", name, data]);
      },
    );
    const umamiIdentify = vi.fn((leadId: string) => {
      calls.push(["identify", leadId]);
    });
    setUmami({ track: umamiTrack, identify: umamiIdentify });

    vi.advanceTimersByTime(250);

    expect(calls).toEqual([
      ["track", "wizard_step_viewed", { step: "info", index: 0 }],
      ["identify", VALID_LEAD_ID],
      ["track", "landing_cta_click", {}],
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sondagem ocorre a cada 250 ms", () => {
    track("landing_cta_click");
    const umamiTrack = vi.fn();
    setUmami({ track: umamiTrack, identify: vi.fn() });

    vi.advanceTimersByTime(249);
    expect(umamiTrack).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(umamiTrack).toHaveBeenCalledTimes(1);
    expect(umamiTrack).toHaveBeenCalledWith("landing_cta_click", {});
  });

  it("limita a fila a 20 operações e ignora a 21ª sem lançar", () => {
    for (let i = 1; i <= 21; i += 1) {
      identifyLead(leadUuid(i));
    }

    const umamiIdentify = vi.fn();
    setUmami({ track: vi.fn(), identify: umamiIdentify });
    vi.advanceTimersByTime(250);

    expect(umamiIdentify.mock.calls.map(([id]) => id)).toEqual(
      Array.from({ length: 20 }, (_, index) => leadUuid(index + 1)),
    );
  });

  it("descarta a fila depois de 5000 ms sem umami, sem lançar", () => {
    track("wizard_step_viewed", { step: "info", index: 0 });
    identifyLead(VALID_LEAD_ID);

    expect(() => vi.advanceTimersByTime(5000)).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);

    const umamiTrack = vi.fn();
    const umamiIdentify = vi.fn();
    setUmami({ track: umamiTrack, identify: umamiIdentify });
    vi.advanceTimersByTime(5000);

    expect(umamiTrack).not.toHaveBeenCalled();
    expect(umamiIdentify).not.toHaveBeenCalled();
  });

  it("envia a fila se umami aparecer antes de 5000 ms", () => {
    track("wizard_draft_resumed", { index: 3 });

    vi.advanceTimersByTime(4750);
    const umamiTrack = vi.fn();
    setUmami({ track: umamiTrack, identify: vi.fn() });
    vi.advanceTimersByTime(250);

    expect(umamiTrack).toHaveBeenCalledWith("wizard_draft_resumed", { index: 3 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("não enfileira track inválido nem agenda timers", () => {
    track("wizard_step_viewed", { step: "d99", index: 0 });

    expect(vi.getTimerCount()).toBe(0);
    const umamiTrack = vi.fn();
    setUmami({ track: umamiTrack, identify: vi.fn() });
    vi.advanceTimersByTime(5000);

    expect(umamiTrack).not.toHaveBeenCalled();
  });
});

describe("sem window e reset", () => {
  it("sem window, track e identifyLead são no-op sem lançar", () => {
    vi.stubGlobal("window", undefined);

    expect(() => track("landing_cta_click")).not.toThrow();
    expect(() => identifyLead(VALID_LEAD_ID)).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);

    vi.unstubAllGlobals();
    const umamiTrack = vi.fn();
    const umamiIdentify = vi.fn();
    setUmami({ track: umamiTrack, identify: umamiIdentify });
    vi.advanceTimersByTime(5000);

    expect(umamiTrack).not.toHaveBeenCalled();
    expect(umamiIdentify).not.toHaveBeenCalled();
  });

  it("resetAnalyticsClientForTests zera a fila e os timers", () => {
    track("landing_cta_click");
    identifyLead(VALID_LEAD_ID);
    expect(vi.getTimerCount()).toBe(1);

    resetAnalyticsClientForTests();
    expect(vi.getTimerCount()).toBe(0);

    const umamiTrack = vi.fn();
    const umamiIdentify = vi.fn();
    setUmami({ track: umamiTrack, identify: umamiIdentify });
    vi.advanceTimersByTime(5000);
    expect(umamiTrack).not.toHaveBeenCalled();
    expect(umamiIdentify).not.toHaveBeenCalled();

    clearUmami();
    track("landing_cta_click");
    expect(vi.getTimerCount()).toBe(1);
    setUmami({ track: umamiTrack, identify: umamiIdentify });
    vi.advanceTimersByTime(250);
    expect(umamiTrack).toHaveBeenCalledWith("landing_cta_click", {});
  });
});
