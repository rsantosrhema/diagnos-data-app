# Modelos de LLM por etapa — Specification

## Problem Statement

Todo o pipeline usa um único modelo (`LLM_MODEL`, hoje `deepseek/deepseek-v4-flash`), exceto o juiz. Etapas com exigências diferentes (perfil e pesquisa rápidos; análise com mais raciocínio) não podem ser ajustadas sem trocar o modelo de tudo. O dono escolheu um modelo por etapa, todos pela Command Code (mesmo `LLM_BASE_URL`/`LLM_API_KEY`), com IDs já verificados.

## Goals

- [ ] Cada etapa lê seu modelo de uma variável própria, com fallback para `LLM_MODEL`.
- [ ] Default de `LLM_MODEL` passa a `deepseek/deepseek-v4.1-flash`.
- [ ] Nenhuma variável nova é obrigatória (deploy sem elas continua funcionando).

## Out of Scope

| Feature | Reason |
| --- | --- |
| Provedores diferentes por etapa (outra base URL/chave) | Todos via Command Code. |
| Esforço de raciocínio por etapa (além do juiz) | Não pedido. |
| Fallback automático para outro modelo em erro | Não pedido; falhas seguem as regras atuais de cada etapa. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Variáveis | `LLM_PROFILE_MODEL`, `LLM_RESEARCH_MODEL`, `LLM_ANALYST_MODEL`, `LLM_WRITER_MODEL` (novas); `LLM_JUDGE_MODEL` (existe); Arsenal usa `LLM_MODEL` | Decisão 6 do dono. | y (AD-023) |
| String vazia numa variável | Tratada como ausente (cai em `LLM_MODEL`) | Coolify costuma salvar variável vazia. | y |
| Observabilidade | O worker loga uma linha com o ID de modelo de cada etapa no início de cada execução; o log do perfil já grava `modelo` na tabela | Saber qual modelo produziu o relatório sem expor segredos. | y |
| Env nas apps Coolify | Documentadas em `.env.example`; o dono cadastra no dev e no prod | Regra do AGENTS.md §13.1. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Modelo por etapa configurável ⭐ MVP

**User Story**: As a dono do produto, I want escolher o modelo de cada etapa por variável de ambiente so that eu ajuste custo e qualidade sem redeploy de código.

**Why P1**: Decisão 6 do dono.

**Acceptance Criteria**:

1. The `EnvSchema` SHALL aceitar `LLM_PROFILE_MODEL`, `LLM_RESEARCH_MODEL`, `LLM_ANALYST_MODEL` e `LLM_WRITER_MODEL` como strings opcionais não vazias, e SHALL continuar `.strict()`.
2. IF uma dessas variáveis é string vazia THEN `getEnv()` SHALL tratá-la como ausente.
3. WHEN `LLM_MODEL` está ausente THEN `getEnv().LLM_MODEL` SHALL ser `deepseek/deepseek-v4.1-flash`.
4. The function `getStageModelId(stage)` SHALL devolver a variável da etapa (`profile` → `LLM_PROFILE_MODEL`, `research` → `LLM_RESEARCH_MODEL`, `analyst` → `LLM_ANALYST_MODEL`, `writer` → `LLM_WRITER_MODEL`, `judge` → `LLM_JUDGE_MODEL`, `commercial` → `LLM_MODEL`) ou `LLM_MODEL` quando ausente.
5. The function `getStageLlmModel(stage)` SHALL criar o modelo com o provider OpenAI-compatível atual (`LLM_BASE_URL`, `LLM_API_KEY`) e o ID de `getStageModelId(stage)`.
6. The worker SHALL usar `getStageLlmModel("research")` no pesquisador, `("analyst")` no analista, `("writer")` no redator, `getLlmModel()` no comercial e manter `getJudgeLlmModel()` no juiz.
7. The profile generation route SHALL usar `getStageLlmModel("profile")` (spec `admin-revisao-perfil`, REV/T6).
8. WHEN o worker começa uma execução THEN the system SHALL logar `[analysis-worker] modelos: research=<id> analyst=<id> writer=<id> commercial=<id> judge=<id|desligado>` sem chave nem URL.
9. The `.env.example` SHALL documentar as 6 variáveis de modelo com os valores recomendados pelo dono.

**Independent Test**: Testes de `env.ts`, `llm.ts` e da rota do worker com `process.env` controlado.

---

## Edge Cases

- IF `LLM_JUDGE_MODEL` existe e `LLM_ANALYST_MODEL` não THEN o analista SHALL usar `LLM_MODEL` (sem herdar do juiz).
- WHEN `resetEnvCacheForTests()` é chamado THEN novas leituras SHALL refletir o `process.env` atual.
- IF `LLM_ANALYST_MODEL` tem só espaços THEN SHALL ser tratada como ausente.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| MOD-01 | P1 (AC1) | Tasks | Pending |
| MOD-02 | P1 (AC2) | Tasks | Pending |
| MOD-03 | P1 (AC3) | Tasks | Pending |
| MOD-04 | P1 (AC4) | Tasks | Pending |
| MOD-05 | P1 (AC5) | Tasks | Pending |
| MOD-06 | P1 (AC6) | Tasks | Pending |
| MOD-07 | P1 (AC7) | Tasks | Pending |
| MOD-08 | P1 (AC8) | Tasks | Pending |
| MOD-09 | P1 (AC9) | Tasks | Pending |
| MOD-10 | Edge cases | Tasks | Pending |

**Coverage:** 10 total, 10 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] No smoke, o log do worker mostra `analyst=minimax/minimax-m4` com a env configurada e `analyst=deepseek/deepseek-v4.1-flash` sem ela.

## Revisão pós-smoke (2026-12-08)

AD-031 (`LLM_JUDGE_MAX_RETRIES` default 1, refação 60 s, ciclo 200 s), AD-032 (`LLM_FALLBACK_MODEL`) e AD-033 (`LLM_<ETAPA>_REASONING_EFFORT`, analista default `low`, teto de 120 s na tentativa primária). IDs verificados na Command Code: `deepseek/deepseek-v4.1-flash`, `minimax/minimax-m4`, `meta/muse-ember`.
