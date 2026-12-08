# Concorrentes por modelo de negócio — Verification Report

**Verdict**: PASS — 18/18 requisitos com teste automatizado; sem defeitos de código nesta spec. Qualidade real dos concorrentes: caso A bom; casos B/C degradados por identidade `insuficiente` (ver §4).
**Verifier**: independente · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

Gate: typecheck 0 · lint 0 · test 1874 passed / 5 skipped / 0 failed · build 0 (ver `formulario-perfil-negocio/verification.md` §1).

## 1. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 perfil `confirmada`/`provavel` → `buildProfileCompetitorsQuery` | CONC-01 | `agents/research-queries.test.ts:131,144,316`; `researcher.test.ts:688` | PASS |
| 2 ≤ 200 chars, sem aspas, 1 linha, idioma do país | CONC-02 | `research-queries.test.ts:339,380`; `research-query-templates.test.ts:210,216` | PASS |
| 3 `findSimilar(site, {numResults 8, excludeSourceDomain, category company, highlights})` + seção | CONC-03 | `researcher.test.ts:688` (assert `:711`) | PASS |
| 4 desconta do orçamento de 14 | CONC-04 | `researcher.test.ts:860,896,1051` | PASS |
| 5 sem `findSimilar` / lança / estoura → seção `erro` | CONC-05 | `researcher.test.ts:759,774` | PASS |
| 6 `excludeDomains` + descarta próprio host nas duas seções | CONC-06 | `researcher.test.ts:688,728` | PASS |
| 7 sem perfil → query atual, sem `findSimilar` | CONC-07 | `researcher.test.ts:793,808` | PASS |
| 8 analista recebe as duas seções + perfil; devolve diretos + referências | CONC-08 | `agents/analyst.test.ts:764` (prompt com `concorrentes_similares` e instruções) | PASS |
| 9 prompt prioriza mesma UF/estado e rotula outra região | CONC-09 | `analyst.test.ts:764` (5 instruções de separação) | PASS |
| 10 remove próprio lead por host ou nome normalizado | CONC-10 | `analyst.test.ts:785,798,990` (inclui sufixo "Ltda") | PASS |
| 11 duplicata fica só em diretos | CONC-11 | `analyst.test.ts:810,960,978` | PASS |
| 12 cada lista ≤ 4 depois do filtro | CONC-12 | `analyst.test.ts:824` | PASS |
| 13 writer e comercial recebem as duas listas rotuladas | CONC-13 | `agents/writer.test.ts:250`; `agents/commercial.test.ts:331` | PASS |
| 14 PDF: até 2 diretos + bloco "Referências de mercado" (≤ 2) | CONC-14 | `report/report-generator.test.ts:633` | PASS |
| 15 contagem de páginas mantida no teto do schema | CONC-15 | `report-generator.test.ts:681` | PASS |
| 16 portal: dois grupos com títulos; vazio não aparece | CONC-16 | `components/portal/CompetitorsGrid.test.tsx:34,47`; `DiagnosticPortal.test.tsx:110` | PASS |
| 17 análise antiga só com "Concorrentes diretos" | CONC-17 | `CompetitorsGrid.test.tsx:64`; `DiagnosticPortal.test.tsx:139`; `report-generator.test.ts:655` | PASS |
| Edges (`www`/`empresa.com.br/sobre`, só próprio domínio, orçamento esgotado, 1 item) | CONC-18 | `analyst.test.ts:960,978`; `researcher.test.ts:728,896`; `research-queries.test.ts:370` | PASS |

(Títulos conferidos em `analyst.test.ts` (describe em `:737`): "prompt traz a seção concorrentes_similares e as 5 instruções", "remove o próprio lead…", "remove item cujo nome normalizado…", "mantém só em diretos…", "limita cada lista a 4 itens…", "análise sem referencias_mercado devolve lista vazia", "deduplica por host + path…", "considera a mesma url quando só o host muda…", "remove 'Grupo Silva' quando o lead é 'Grupo Silva Ltda'".)

## 2. Sensor de discriminação

| Mutante | Resultado |
| --- | --- |
| `researcher.ts`: remove `excludeDomains` da busca de concorrentes (CONC-06) | **KILLED** — `busca concorrentes pelo perfil com excludeDomains e chama findSimilar` |
| `analyst.ts`: `MAX_COMPETIDORES_POR_LISTA` 4 → 5 (CONC-12) | **KILLED** — `limita cada lista a 4 itens depois do filtro` |

## 3. Smoke real

Ver `perfil-negocio/evidence/smoke-real.md`: seções `concorrentes` e `concorrentes_similares`, diretos e referências por caso.

## 4. Qualidade observada

- **Caso A (V4 Company, perfil `confirmada` 0,92)**: query por modelo ("Agências de marketing digital que vendem Assessoria de marketing com metas de receita … para Empresas …"), `findSimilar` do site, 8 resultados em cada seção; diretos = agências/assessorias de marketing e vendas (Animum, Seego, Revforce, RXi); referências = consultorias/agências de outro porte. Nenhum supermercado nem consultoria de dados; nenhum domínio do lead (`v4company.com`) nas listas.
- **Caso B (Grupo Silva, identidade `insuficiente`)**: seção `concorrentes` ausente do `research` persistido; `contexto_concorrentes` e `referencias_mercado` vazios (o critério "nenhum direto é consultoria de dados nem supermercado" passa por vacuidade). Achado B3/B4 em `perfil-negocio/evidence/smoke-real.md`.
- **Caso C2 (estudio contable real, AR, identidade `provavel`)**: `concorrentes` e `concorrentes_similares` com 8 resultados cada; diretos = estudios contables argentinos (Garcia, Bet.Contable, Asensio Martínez, Gómez & Asociados), referências = RK, Rosboch, Ledebur; o próprio domínio `estudiodelamo.com` não aparece; o analista rotulou a incerteza de localidade ("sede em Pehuajó").
- Nos casos A e C2 as queries de concorrentes finais vieram do perfil (A) e de sugestão do juiz (C2); não conferi `buildProfileCompetitorsQuery` isoladamente no smoke (só por teste).
