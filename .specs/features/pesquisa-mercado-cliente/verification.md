# Pesquisa sobre o mercado do cliente — Verification Report

**Verdict**: PASS COM RESSALVAS — 17/17 requisitos com teste; 1 lacuna de teste (limite de 2 palavras-chave); critério de sucesso do juiz (≥ 70 em 2 de 3 execuções) **não verificado** (1 execução por caso, ver §4); observações de qualidade no smoke.
**Verifier**: independente · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

Gate: typecheck 0 · lint 0 · test 1874 passed / 5 skipped / 0 failed · build 0 (ver `formulario-perfil-negocio/verification.md` §1).

## 1. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 exatamente 3 baselines `mercado`/`uso_dados`/`indicadores` | MERC-01 | `agents/research-queries.test.ts:168`; `researcher.test.ts:961` | PASS |
| 2 nunca gera `faturamento`/`porte` | MERC-02 | `researcher.test.ts:961` (chaves das seções); `research-queries.test.ts:168` | PASS |
| 3 com perfil: `modelo_negocio_detalhe`, `clientes_alvo`, até 2 palavras-chave | MERC-03 | `research-queries.test.ts:168,264` | PASS (lacuna: §2) |
| 4 sem perfil: rótulo do segmento / "mercado" para `Outro` | MERC-04 | `research-queries.test.ts:194,234` | PASS |
| 5 moldes PT | MERC-05 | `research-queries.test.ts:168`; `research-query-templates.test.ts:159,171` | PASS |
| 6 ≤ 200, sem aspas, 1 linha, 7 idiomas | MERC-06 | `research-queries.test.ts:249,277,296,418`; `research-query-templates.test.ts:180` | PASS |
| 7 sugestão do juiz substitui a baseline | MERC-07 | `researcher.test.ts:1029` | PASS |
| 8 `identityFromProfile` | MERC-08 | `agents/profile-identity.test.ts:91,111,121` | PASS |
| 9 identidade do perfil: sem busca de identidade/e-mail, ignora `identidade_confere` | MERC-09 | `researcher.test.ts:996` | PASS |
| 10 `divergente`/`insuficiente`/sem perfil → identidade lexical `origem:"busca"` | MERC-10 | `profile-identity.test.ts:140`; `research-queries.test.ts:144,234`; `researcher.test.ts:961` | PASS |
| 11 planner/gap/synthesis com `<perfil_negocio>` + regra | MERC-11 | `agents/research-prompts.test.ts:348,363` | PASS |
| 12 analista com `<perfil_negocio>` e instrução | MERC-12 | `agents/analyst.test.ts:699,711` | PASS |
| 13 redator com perfil | MERC-13 | `agents/writer.test.ts:216` | PASS |
| 14 juiz troca Porte/Faturamento por Modelo/O que vende/Clientes/Site | MERC-14 | `agents/judge.test.ts:334` | PASS |
| 15 rubrica `juiz-mercado@2` + chaves aceitas | MERC-15 | `agents/judge-rubric.test.ts:133`; `judge-skill.test.ts:73` | PASS |
| 16 instrução no perfil só dentro de `<perfil_negocio>` | MERC-16 | `research-prompts.test.ts:373,386`; `analyst.test.ts:718` | PASS |
| Edges (200 chars, 1 palavra-chave, JP em inglês, ≤ 14 buscas) | MERC-17 | `research-queries.test.ts:249,264,277`; `researcher.test.ts:1051,1272` | PASS |

## 2. Sensor de discriminação

| Mutante | Resultado |
| --- | --- |
| `research-prompts.ts`: `buildGapPrompt` sem o bloco `<perfil_negocio>` (MERC-11) | **KILLED** — `inclui o bloco nos três prompts…`, `não permite que o texto do perfil feche a tag` |
| `profile-identity.ts`: `confirmada` sempre vira `provavel` (MERC-08) | **KILLED** — `mapeia o perfil confirmado…` + teste do pesquisador |
| `judge-rubric.ts`: `@2` → `@1` (MERC-15) | **KILLED** — `a versão é juiz-mercado@2`, `a versão do doc é idêntica…` |
| `research-queries.ts`: termos `.slice(0, 2)` → `.slice(0, 3)` (MERC-03) | **SURVIVED** (97 passed) |

**Lacuna**: nenhum teste passa 3 ou mais `palavras_chave_mercado` ao `uso_dados`; o limite "até 2" não é discriminado (só o caso de 1 item, `:264`). Severidade baixa. Sugestão: teste com 3 palavras-chave esperando 2 na query.

## 3. Smoke real

Ver `perfil-negocio/evidence/smoke-real.md`. Caso A (V4 Company, perfil `confirmada`): seções `mercado`, `uso_dados`, `indicadores`, `concorrentes`, `concorrentes_similares`; `research.identidade.origem = "perfil"`; as 3 queries citam o `modelo_negocio_detalhe`; `research_review.versao_rubrica` do juiz presente.

## 4. Observações (não são ACs)

- **Queries longas/pouco naturais**: com `modelo_negocio_detalhe` como assunto a query do caso A ficou "mercado de Assessoria/consultoria de marketing e vendas com método próprio, entregue por franquias e especialistas no Brasil: tamanho, crescimento e tendências 2026" (~170 caracteres). Cumpre a spec (≤ 200), mas é um assunto descritivo, não um termo de mercado; resultados do caso A mesclam artigos sobre franquias e sites do próprio grupo V4 (`v4marketing.com.br`, `lp.v4company.com`).
- **Critério "juiz aprova ≥ 70 em 2 de 3 execuções"**: não verificável no tempo do smoke (cada execução completa leva 6–13 min). Observado: caso A 71/100 na 1ª tentativa (aprovado); casos B e C reprovados por `identidade_empresa` (ver `smoke-real.md`).
- **Tempo do pesquisador**: em todas as execuções reais o log `[researcher]` terminou com `encerramento=tempo_esgotado ms≈120000` (teto de 120 s da AD-015), inclusive no caso A; o aprofundamento costuma fechar com 1–2 rodadas.
- **Perfil confirmado pelo gerente é ignorado quando a identidade é `insuficiente`/`divergente`** (regra da spec): no caso B o perfil estava correto, mas a pesquisa voltou às queries por segmento ("setor de serviços Votorantim SP …") e, no resultado final, ficou **sem concorrentes** (ver `smoke-real.md`). Decisão de produto a confirmar com o dono.
