export const DEFAULT_RESEARCH_LIMITS = {
  maxSearches: 14,
  maxLlmCalls: 3,
  deadlineMs: 120_000,
  round1Queries: 5,
  round2Queries: 3,
  textMaxCharacters: 2500,
  identityTextMaxCharacters: 1500,
} as const;

export type ResearchLimits = {
  -readonly [K in keyof typeof DEFAULT_RESEARCH_LIMITS]: number;
};

export type ResearchBudgetStats = {
  searches: number;
  llmCalls: number;
  elapsedMs: number;
};

export type ResearchBudget = {
  takeSearch(): boolean;
  takeLlm(): boolean;
  remainingMs(): number;
  expired(): boolean;
  stats(): ResearchBudgetStats;
};

export class ResearchDeadlineError extends Error {
  constructor(message = "Prazo da pesquisa esgotado") {
    super(message);
    this.name = "ResearchDeadlineError";
  }
}

export function createResearchBudget(
  limits: ResearchLimits,
  now: () => number = Date.now,
): ResearchBudget {
  const startedAt = now();
  let searches = 0;
  let llmCalls = 0;

  const elapsedMs = () => Math.max(0, now() - startedAt);

  return {
    takeSearch() {
      if (searches >= limits.maxSearches) return false;
      searches += 1;
      return true;
    },
    takeLlm() {
      if (llmCalls >= limits.maxLlmCalls) return false;
      llmCalls += 1;
      return true;
    },
    remainingMs() {
      return Math.max(0, limits.deadlineMs - elapsedMs());
    },
    expired() {
      return elapsedMs() >= limits.deadlineMs;
    },
    stats() {
      return { searches, llmCalls, elapsedMs: elapsedMs() };
    },
  };
}

export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new ResearchDeadlineError());
    }, ms);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
