import { describe, it, expect, vi, afterEach } from "vitest";
import {
  DEFAULT_RESEARCH_LIMITS,
  ResearchDeadlineError,
  createResearchBudget,
  withDeadline,
} from "./research-budget";

afterEach(() => {
  vi.useRealTimers();
});

describe("DEFAULT_RESEARCH_LIMITS", () => {
  it("fixa os limites do pesquisador", () => {
    expect(DEFAULT_RESEARCH_LIMITS).toEqual({
      maxSearches: 14,
      maxLlmCalls: 3,
      deadlineMs: 120_000,
      round1Queries: 5,
      round2Queries: 3,
      textMaxCharacters: 2500,
      identityTextMaxCharacters: 1500,
    });
  });
});

describe("createResearchBudget", () => {
  it("permite no máximo 14 buscas", () => {
    const budget = createResearchBudget({ ...DEFAULT_RESEARCH_LIMITS });

    for (let i = 0; i < 14; i++) expect(budget.takeSearch()).toBe(true);
    expect(budget.takeSearch()).toBe(false);
    expect(budget.stats().searches).toBe(14);
  });

  it("permite no máximo 3 chamadas de LLM", () => {
    const budget = createResearchBudget({ ...DEFAULT_RESEARCH_LIMITS });

    expect(budget.takeLlm()).toBe(true);
    expect(budget.takeLlm()).toBe(true);
    expect(budget.takeLlm()).toBe(true);
    expect(budget.takeLlm()).toBe(false);
    expect(budget.stats().llmCalls).toBe(3);
  });

  it("expira ao atingir o prazo e zera o tempo restante", () => {
    let current = 1_000;
    const budget = createResearchBudget({ ...DEFAULT_RESEARCH_LIMITS }, () => current);

    expect(budget.expired()).toBe(false);
    expect(budget.remainingMs()).toBe(120_000);

    current += 119_999;
    expect(budget.expired()).toBe(false);
    expect(budget.remainingMs()).toBe(1);

    current += 1;
    expect(budget.expired()).toBe(true);
    expect(budget.remainingMs()).toBe(0);
    expect(budget.stats().elapsedMs).toBe(120_000);
  });

  it("respeita limites customizados", () => {
    const budget = createResearchBudget({ ...DEFAULT_RESEARCH_LIMITS, maxSearches: 2 });

    expect(budget.takeSearch()).toBe(true);
    expect(budget.takeSearch()).toBe(true);
    expect(budget.takeSearch()).toBe(false);
  });
});

describe("withDeadline", () => {
  it("resolve a promessa antes do prazo", async () => {
    vi.useFakeTimers();
    const result = await withDeadline(Promise.resolve("ok"), 1_000);
    expect(result).toBe("ok");
  });

  it("rejeita com ResearchDeadlineError quando o prazo estoura", async () => {
    vi.useFakeTimers();
    const never = new Promise<string>(() => {});
    const wrapped = withDeadline(never, 100);

    const assertion = expect(wrapped).rejects.toBeInstanceOf(ResearchDeadlineError);
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
  });

  it("propaga o erro original da promessa", async () => {
    vi.useFakeTimers();
    const failing = Promise.reject(new Error("falha original"));
    await expect(withDeadline(failing, 100)).rejects.toThrow("falha original");
  });
});
