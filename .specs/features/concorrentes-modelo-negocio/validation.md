# Concorrentes por modelo de negócio — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados

| Requirement | Teste |
| --- | --- |
| CONC-01, 02, 18 | `src/lib/agents/research-queries.test.ts`, `research-query-templates.test.ts` |
| CONC-03..07, 18 | `src/lib/agents/researcher.test.ts` |
| CONC-08..12 | `src/lib/agents/analyst.test.ts` |
| CONC-13 | `src/lib/agents/writer.test.ts`, `commercial.test.ts` |
| CONC-14, 15, 17 | `src/lib/report/report-generator.test.ts` |
| CONC-16, 17 | `src/components/portal/CompetitorsGrid.test.tsx`, `DiagnosticPortal.test.tsx` |

```bash
npx vitest run src/lib/agents src/lib/report src/components/portal
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

- `researcher.ts`: remover `excludeDomains`; remover o filtro do próprio domínio só na seção `concorrentes_similares` (L-005: um teste por ponto de chamada); `numResults: 8` → `5`; não descontar `findSimilar` do orçamento.
- `research-queries.ts`: incluir a cidade na query; corte em 201.
- `analyst.ts`: manter duplicata nas duas listas; `slice(0, 4)` → `slice(0, 5)`; filtro só por URL (não por nome).
- `report-generator.ts`: mostrar 3 referências.

## 3. Smoke real

1. Caso "Grupo Silva" com perfil confirmado: `market_insights.research.sections` tem `concorrentes` e `concorrentes_similares`; nenhuma URL com o host do lead (`jq` sobre o JSON).
2. `market_insights.analysis.contexto_concorrentes` sem consultorias de dados nem supermercados; `referencias_mercado` presente.
3. PDF: blocos "Concorrentes" e "Referências de mercado"; mesma quantidade de páginas de um relatório anterior.
4. Portal do gerente e link `/r`: dois grupos.
5. Lead legado ("gerar sem perfil"): seção `concorrentes_similares` ausente; relatório sai.
