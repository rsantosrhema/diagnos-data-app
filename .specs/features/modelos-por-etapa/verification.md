# Modelos de LLM por etapa — Verification Report

**Verdict**: PASS — 10/10 requisitos com teste; smoke real confirma o log `[analysis-worker] modelos:` nos dois cenários (env padrão do `.env.local` e os 6 valores do `.env.example`); 0 defeitos.
**Verifier**: independente · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

Gate: typecheck 0 · lint 0 · test 1874 passed / 5 skipped / 0 failed · build 0 (ver `formulario-perfil-negocio/verification.md` §1).

## 1. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 `EnvSchema` com 4 chaves novas opcionais, `.strict()` | MOD-01 | `src/lib/env.test.ts:112,128` | PASS |
| 2 string vazia = ausente | MOD-02 | `env.test.ts:96,107` | PASS |
| 3 default `deepseek/deepseek-v4.1-flash` | MOD-03 | `env.test.ts:82,87` | PASS |
| 4 `getStageModelId` por etapa com fallback | MOD-04 | `agents/llm.test.ts:95,112,120` | PASS |
| 5 `getStageLlmModel` usa provider atual + ID da etapa | MOD-05 | `llm.test.ts:146,155` | PASS |
| 6 worker: research/analyst/writer por etapa, comercial `getLlmModel`, juiz `getJudgeLlmModel` | MOD-06 | `api/analysis-worker/route.test.ts:421` (`getStageLlmModel("research")`…) e "usa o modelo de cada etapa no analista, redator e comercial" | PASS |
| 7 geração do perfil usa `getStageLlmModel("profile")` | MOD-07 | `api/admin/business-profile/generate/route.test.ts:135-136` | PASS |
| 8 log `[analysis-worker] modelos: …` sem chave/URL | MOD-08 | `analysis-worker/route.test.ts:486-490` (+ `judge=desligado` `:512`, `env inválida` `:529`) | PASS |
| 9 `.env.example` documenta as 6 variáveis | MOD-09 | revisão: `.env.example:29-35` (`LLM_MODEL`, `LLM_PROFILE_MODEL`, `LLM_RESEARCH_MODEL`, `LLM_ANALYST_MODEL`, `LLM_WRITER_MODEL`, `LLM_JUDGE_MODEL`) | PASS |
| Edges (juiz não vaza para o analista, `resetEnvCacheForTests`, só espaços) | MOD-10 | `llm.test.ts:133`; `env.test.ts:96` | PASS |

## 2. Sensor de discriminação

| Mutante | Resultado |
| --- | --- |
| `llm.ts`: `analyst` → `LLM_JUDGE_MODEL` (MOD-04) | **KILLED** — 3 falhas (`usa a variável de cada etapa…`, `juiz definido não vaza para o analista`, `cria o modelo com o provider atual…`) |
| `env.ts`: remove o preprocess de string vazia em `optionalModel` (MOD-02) | **KILLED** — 2 falhas (`trata string vazia e só espaços…`, `trata LLM_JUDGE_MODEL vazio…`) |
| `analysis-worker/route.ts`: analista usa `getLlmModel()` (MOD-06) | **KILLED** — `usa o modelo de cada etapa no analista, redator e comercial` |

## 3. Smoke real (log do dev server)

- IDs verificados em `GET $LLM_BASE_URL/models`: `deepseek/deepseek-v4.1-flash`, `minimax/minimax-m4`, `meta/muse-ember` e `deepseek/deepseek-v4-flash` constam (`True`).
- `.env.local` padrão (sem variáveis de etapa; `LLM_MODEL=deepseek/deepseek-v4-flash`): `[analysis-worker] modelos: research=deepseek/deepseek-v4-flash analyst=deepseek/deepseek-v4-flash writer=deepseek/deepseek-v4-flash commercial=deepseek/deepseek-v4-flash judge=deepseek/deepseek-v4-flash`.
- Variáveis do `.env.example` (injetadas só no processo do `npm run dev`): `[analysis-worker] modelos: research=deepseek/deepseek-v4.1-flash analyst=minimax/minimax-m4 writer=deepseek/deepseek-v4.1-flash commercial=deepseek/deepseek-v4.1-flash judge=meta/muse-ember`.
- O caso "sem `LLM_ANALYST_MODEL` ⇒ `analyst=deepseek/deepseek-v4.1-flash`" com `LLM_MODEL` ausente só é provado por `env.test.ts:82` + `llm.test.ts:112` (o `.env.local` tem `LLM_MODEL` explícito).

## 4. Observações

- **Instabilidade do provedor**: no caso C (analista `minimax/minimax-m4`) a chamada falhou com `AI_APICallError: Upstream model provider is temporarily unavailable` após 3 tentativas do SDK; a fila marcou o job `failed` (`attempts=2`) e voltou a `processando` para nova tentativa. Não há fallback para outro modelo (fora de escopo da spec), então uma queda de um provedor derruba o relatório até o retry da fila.
- O analista com `minimax/minimax-m4` levou 114 s no caso B (`analyst` 114461 ms), contra 62 s com `deepseek/deepseek-v4-flash` no caso A.
