# Modelos de LLM por etapa — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados

| Requirement | Teste |
| --- | --- |
| MOD-01..03, 10 | `src/lib/env.test.ts` |
| MOD-04, 05, 10 | `src/lib/agents/llm.test.ts` |
| MOD-06, 08 | `src/app/api/analysis-worker/route.test.ts` |
| MOD-07 | `src/app/api/admin/business-profile/generate/route.test.ts` (REV/T6) |
| MOD-09 | revisão do `.env.example` |

```bash
npx vitest run src/lib/env.test.ts src/lib/agents/llm.test.ts src/app/api/analysis-worker
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

- `llm.ts`: mapear `analyst` → `LLM_JUDGE_MODEL`; `commercial` → `LLM_WRITER_MODEL`.
- `env.ts`: remover o preprocess de vazio; tirar uma chave nova de `ENV_KEYS`.
- Worker: usar `getLlmModel()` no analista.

## 3. Smoke

1. Chamada de teste a cada ID pelo `LLM_BASE_URL` (`curl $LLM_BASE_URL/models` e uma completion curta por modelo) antes do smoke completo.
2. `.env.local` com os 6 valores recomendados → relatório completo; log do worker mostra os IDs.
3. Remover `LLM_ANALYST_MODEL` → log mostra `analyst=deepseek/deepseek-v4.1-flash`.
4. Dono mantém as variáveis no `.env.local` (smoke local); as mesmas chaves vão para o app de produção no Coolify só quando o dono pedir a promoção. Não existe mais app dev no Coolify.
