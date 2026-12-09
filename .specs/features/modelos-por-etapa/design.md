# Modelos de LLM por etapa — Design

**Spec**: `.specs/features/modelos-por-etapa/spec.md`
**Contrato**: `execution-plan.md` §1.7.

## `src/lib/env.ts` (lane B)

```ts
const optionalModel = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().trim().min(1).optional(),
);

LLM_MODEL: z.string().min(1).default("deepseek/deepseek-v4.1-flash"),
LLM_PROFILE_MODEL: optionalModel,
LLM_RESEARCH_MODEL: optionalModel,
LLM_ANALYST_MODEL: optionalModel,
LLM_WRITER_MODEL: optionalModel,
LLM_JUDGE_MODEL: optionalModel,     // passa a usar o mesmo preprocess
```

`ENV_KEYS` ganha as 4 chaves novas (sem isso o subset não as lê).

## `src/lib/agents/llm.ts` (lane B)

```ts
export type LlmStage = "profile" | "research" | "analyst" | "writer" | "commercial" | "judge";

const STAGE_ENV: Record<LlmStage, keyof Env | null> = {
  profile: "LLM_PROFILE_MODEL",
  research: "LLM_RESEARCH_MODEL",
  analyst: "LLM_ANALYST_MODEL",
  writer: "LLM_WRITER_MODEL",
  judge: "LLM_JUDGE_MODEL",
  commercial: null,
};

export function getStageModelId(stage: LlmStage): string {
  const env = getEnv();
  const key = STAGE_ENV[stage];
  const value = key ? env[key] : undefined;
  return typeof value === "string" && value.length > 0 ? value : env.LLM_MODEL;
}

export function getStageLlmModel(stage: LlmStage): LanguageModel {
  return createProvider(getEnv())(getStageModelId(stage));
}
```

`getJudgeLlmModel()` passa a delegar para `getStageLlmModel("judge")`; `getJudgeSettings().modelo` usa `getStageModelId("judge")`. Comportamento igual ao atual.

## `src/app/api/analysis-worker/route.ts` (lane L) — `MOD/T4`

- `research`: `llm: getStageLlmModel("research")`.
- `analyst`: `getStageLlmModel("analyst")`; `writer`: `getStageLlmModel("writer")`; `commercial`: `getLlmModel()` (inalterado).
- Logo após montar o service: `console.info("[analysis-worker] modelos: " + ...)` no formato do MOD-08; erro de env → loga `modelos: env inválida` e segue (o erro real aparece na primeira chamada, como hoje).
- Pesquisador recebe `exa: new Exa(env.EXA_API_KEY)` inteiro (já tem `findSimilar`), sem `Pick` que esconda o método.

## `.env.example` (lane B)

```
# Modelos por etapa (Command Code; mesmo LLM_BASE_URL/LLM_API_KEY). Vazias caem em LLM_MODEL.
LLM_MODEL=deepseek/deepseek-v4.1-flash
LLM_PROFILE_MODEL=deepseek/deepseek-v4.1-flash
LLM_RESEARCH_MODEL=deepseek/deepseek-v4.1-flash
LLM_ANALYST_MODEL=minimax/minimax-m4
LLM_WRITER_MODEL=deepseek/deepseek-v4.1-flash
LLM_JUDGE_MODEL=meta/muse-ember
```
