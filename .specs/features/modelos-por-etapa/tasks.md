# Modelos de LLM por etapa — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras para quem executa: `.specs/features/perfil-negocio/execution-plan.md` §0. Cada task diz a **Lane** dona.

---

**Design**: `.specs/features/modelos-por-etapa/design.md`
**Status**: Draft

---

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Env | unit | Defaults, vazio → ausente, strict | `src/lib/env.test.ts` | `npx vitest run src/lib/env.test.ts` |
| LLM helpers | unit | Cada etapa, fallback, provider | `src/lib/agents/llm.test.ts` | `npx vitest run src/lib/agents/llm.test.ts` |
| Route (worker) | unit | Modelo por etapa injetado; linha de log | `src/app/api/analysis-worker/route.test.ts` | `npx vitest run src/app/api/analysis-worker` |
| `.env.example` | none | build gate | - | build gate |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <test file da task> && npm run typecheck` |
| Full | Fim de cada lane | `npm run typecheck && npm run lint && npm run test` |
| Build | Fim da onda | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Configuração (onda 1, lane B)

```
T1 → T2
T3
```

### Phase 2: Worker (onda 4, lane L)

```
T4
```

---

## Task Breakdown

### T1: Variáveis de modelo no `EnvSchema`

**Lane**: B
**What**: Variáveis novas, preprocess de vazio e default novo de `LLM_MODEL`.
**Where**: `src/lib/env.ts`
**Test file**: `src/lib/env.test.ts`
**Depends on**: None
**Requirement**: MOD-01, MOD-02, MOD-03, MOD-10

**Test cases**:
- Sem `LLM_MODEL` → `"deepseek/deepseek-v4.1-flash"`.
- `LLM_ANALYST_MODEL=""` e `"   "` → `undefined`; `"minimax/minimax-m4"` → valor.
- As 4 novas lidas de `process.env` (asserir cada uma).
- Chaves desconhecidas continuam fora (subset por `ENV_KEYS`).

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(env): modelos de LLM por etapa`

---

### T2: `getStageModelId` e `getStageLlmModel`

**Lane**: B
**What**: Funções do design; `getJudgeLlmModel`/`getJudgeSettings` delegam.
**Where**: `src/lib/agents/llm.ts`
**Test file**: `src/lib/agents/llm.test.ts`
**Depends on**: T1
**Requirement**: MOD-04, MOD-05, MOD-10

**Test cases**:
- Cada uma das 6 etapas com sua variável definida → o ID da variável.
- Cada etapa sem variável → `LLM_MODEL`; `commercial` ignora qualquer variável de etapa.
- `LLM_JUDGE_MODEL` definido e `LLM_ANALYST_MODEL` ausente → analista = `LLM_MODEL`.
- `getJudgeSettings().modelo` igual a `getStageModelId("judge")`.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): seleção de modelo por etapa`

---

### T3: Documentar em `.env.example`

**Lane**: B
**What**: Bloco do design.
**Where**: `.env.example`
**Depends on**: None
**Requirement**: MOD-09

**Done when**:
- [ ] Bloco presente; nenhum segredo real

**Tests**: none
**Gate**: build
**Commit**: `docs(env): variáveis de modelo por etapa`

---

### T4: Worker usa o modelo de cada etapa

**Lane**: L
**What**: Injeções e linha de log do design.
**Where**: `src/app/api/analysis-worker/route.ts`
**Test file**: `src/app/api/analysis-worker/route.test.ts`
**Depends on**: None
**Requirement**: MOD-06, MOD-08

**Test cases**:
- Mock de `@/lib/agents/llm`: pesquisador construído com `getStageLlmModel("research")`, analista com `("analyst")`, redator com `("writer")`, comercial com `getLlmModel()`.
- `console.info` chamado com a linha do MOD-08 contendo os IDs mockados e sem `LLM_API_KEY`.
- Juiz desligado → `judge=desligado`.
- O `exa` passado ao pesquisador tem `findSimilar`.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(worker): modelo de LLM por etapa do pipeline`

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T2 | T1 | T1 → T2 | ✅ |
| T3, T4 | None | sem aresta | ✅ |

## Test Co-location Validation

| Task | Code Layer | Matrix Requires | Task Says | Status |
| ---- | ---------- | --------------- | --------- | ------ |
| T1 | Env | unit | unit | ✅ |
| T2 | LLM helpers | unit | unit | ✅ |
| T3 | `.env.example` | none | none | ✅ |
| T4 | Route | unit | unit | ✅ |
