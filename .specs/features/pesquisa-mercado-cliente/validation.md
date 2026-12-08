# Pesquisa sobre o mercado do cliente — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados

| Requirement | Teste |
| --- | --- |
| MERC-01..07, 17 | `src/lib/agents/research-queries.test.ts`, `researcher.test.ts`, `researcher.feedback.test.ts` |
| MERC-08..10 | `src/lib/agents/profile-identity.test.ts`, `researcher.test.ts` |
| MERC-11, 16 | `src/lib/agents/research-prompts.test.ts` |
| MERC-12, 13 | `src/lib/agents/analyst.test.ts`, `writer.test.ts` |
| MERC-14, 15 | `src/lib/agents/judge.test.ts`, `judge-rubric.test.ts`, `judge-skill.test.ts` |

```bash
npx vitest run src/lib/agents
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

- `research-queries.ts`: usar `clientes_alvo` também sem perfil; `slice(0, 2)` → `slice(0, 3)` nos termos; corte 200 → 201.
- `researcher.ts`: voltar a rodar a busca de identidade com perfil; aplicar `applyLlmVerdict` com perfil; voltar a incluir a busca `faturamento`.
- `profile-identity.ts`: mapear `divergente` → `provavel`.
- `research-prompts.ts`: omitir o bloco no `buildGapPrompt` (um teste por prompt, L-005).
- `judge-rubric.ts`: manter `@1`.

## 3. Smoke real

1. Caso "Grupo Silva" com perfil confirmado: `jq '.sections[].key' research.json` → `mercado`, `uso_dados`, `indicadores`, `concorrentes`, `concorrentes_similares`.
2. As 3 queries de baseline citam o `modelo_negocio_detalhe` do perfil.
3. `research.identidade.origem = "perfil"`; log do pesquisador com `buscas ≤ 14`.
4. `research_review.versao_rubrica = "juiz-mercado@2"`; score registrado.
5. Rodar 3 vezes: juiz aprova em ≥ 2 (critério de sucesso).
