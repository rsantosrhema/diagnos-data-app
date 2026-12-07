# Integração F1 + F2 + F3 Validation

**Result**: PASS (com ressalvas; 0 bloqueantes de código, 2 ajustes de documentação obrigatórios e 1 risco de tempo a fechar no smoke)

**Date**: 2026-12-07
**Spec**: `.specs/features/{pais-idioma,deep-research,agente-juiz}/spec.md`
**Diff range**: `origin/dev...HEAD` (HEAD `70c4964`, 97 arquivos fora de `.specs/`, mescla `--no-ff` F1 → F2 → F3 + `98b6256`, T23 `7643602`, T24 `cfcce42`, `e4d8fbe`, T25 `751a058`, `70c4964`)
**Verifier**: sessão independente (autor ≠ verificador). Sem migrations, sem Supabase, sem LLM/Exa/Resend reais.

## Gate

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0 (3 warnings antigos de fonte em `layout.tsx`) |
| `npm run test` | ✅ 88 arquivos passaram, 1 pulado; **1150 passed, 1 skipped** |
| `npm run build` | ✅ exit 0 |
| `validate_state.py` das 3 features | ✅ 0 erros em cada |

`NEXT_OUTPUT=standalone npm run build` não foi rerodado (o coordenador sobe a imagem Docker desta worktree).

## Revisão da mescla (pontos pedidos)

| Ponto | Veredito | Evidência |
| --- | --- | --- |
| Ramo BR, 3 queries base idênticas às de `origin/dev` | ✅ | `researcher.ts:146-163` iguais a `git show origin/dev:src/lib/agents/researcher.ts` (segmento, faturamento, porte); teste `researcher.test.ts:1409-1425`; mutante M5 morto |
| Ramo BR, query de **concorrentes** idêntica à de `origin/dev` | ❌ difere, por decisão da F2 (DR-10) | `researcher.ts:209-213` (`principais concorrentes de {nome}, empresa de ...`) contra `origin/dev` `"{nome} concorrentes em {cidade} {estado} análise de dados — ..."`. Contradiz a letra de PAIS-20 (`pais-idioma/spec.md:104`). Ver A-1 |
| Templates por idioma fora do BR | ✅ | `researcher.ts:136-144`, `192-203`; `researcher.test.ts:1431-1450` (PAIS-21) |
| `userLocation` em toda `exa.search` | ✅ no código, ⚠️ teste incompleto | `researcher.ts:383,394,401,408` (4 objetos de opções cobrem as 5 chamadas); testes só cobrem identidade, bases e concorrentes (`researcher.test.ts:1507-1522`). M3 e M4 sobrevivem. Ver A-3 |
| `locale` no retorno | ✅ | `researcher.ts:501-505`; M8 morto |
| Grupo Silva / "Ltda" | ✅ | `researcher.ts:291-297` usa `companyNameTokens`; M9 morto; `researcher.test.ts:455-480` |
| `options.feedback` do juiz com as rodadas da F2 | ✅ | `researcher.ts:341-343` (parse), `360` (descartar), `417` e `469` (query por key), `521` (`formatFeedback` no prompt); `researcher.feedback.test.ts:60-110`; M6, M7, M24 mortos |
| Limites 14 buscas / 120 s | ✅ | `researcher.ts:349`, `353-356`; `researcher.test.ts:798-818` (≤ 14), `1075-1098` (prazo na busca); M10 e M15b mortos |
| Query sugerida pelo juiz com identidade `nao_encontrada` | ⚠️ contorna a proteção | `researcher.ts:468-470` usa `sugeridas.get("concorrentes")` sem o filtro de `dropCompanyQuestions`. Ver A-4 |

## Decisões do integrador (a, b, c, d)

- **(a) Templates de concorrentes sem "data analytics" e `empresasLideres` sem nome em `nao_encontrada`: aprovado.** É a aplicação direta de DR-10 e do achado DR-05 fora do BR; cobre o caso Grupo Silva em CA/MX. Pendência: o texto de PAIS-21 (`pais-idioma/spec.md:105`, "a de concorrentes SHALL conter o nome da empresa") e PAIS-20 precisam registrar a exceção. Teste que prende: `research-query-templates.test.ts:103`, `researcher.test.ts:1431`.
- **(b) `paisNomeBusca` em inglês ("Canada") nas queries de identidade e concorrentes: aprovado.** `research-locale.ts:41` já usava o nome em inglês para todo idioma ≠ pt nos templates da F1 (`— Canada`); manter o mesmo nome na identidade evita dois nomes do mesmo país na mesma execução e os buscadores reconhecem o nome em inglês em qualquer idioma. Limite conhecido: o segmento continua em pt-BR dentro de queries em outros idiomas (`researcher.test.ts:1440`, "Indústria"), herdado da F1.
- **(c) Teste de contrato da F3 ignorando a busca de identidade na contagem: aprovado.** `researcher.feedback.test.ts:93-98` filtra `category: "company"`, e a busca de identidade não é seção nem aceita sugestão; o teste ainda exige 4 buscas restantes e exatamente 1 com "Indústria". Mutantes M7 e M24 mortos.
- **(d) `feedback?: unknown` na F2: aprovado com ressalva.** `researcher.ts:81-86` valida com `researchFeedbackSchema.safeParse` e cai para `null` sem erro; a parte estruturada (queries, descartar) some silenciosamente se o contrato do juiz mudar, mas `formatFeedback` (`research-prompts.ts:95-111`) ainda leva o feedback bruto ao prompt. Chamadores tipados (`orchestrator.ts:36`, `route.ts:68`) continuam com `ResearchFeedback`. Ver M-2.

## T23 (juiz recebe país e idioma)

| Camada | Evidência | Resultado |
| --- | --- | --- |
| Orquestrador, toda tentativa | `orchestrator.ts:112` calcula, `orchestrator.ts:154` passa `locale`; `orchestrator.test.ts:593-630` (`{ paisNome: "Canadá", idiomaNome: "inglês" }`) | ✅ M16 morto |
| Serviço | `analysis-service.ts:55` tipa `locale?`, `analysis-service.ts:445` repassa `orchestrator.judge` sem reescrever a entrada; M22 morto | ✅ |
| Rota | `route.ts:82-92` repassa `input` inteiro a `createJudgeAgent().run(input)` | ✅ código; ⚠️ nenhum teste afirma que `locale` chega (M21 sobrevive, mutante praticamente equivalente porque `judge.ts:79` recalcula pelo payload) |
| Prompt do juiz | `judge.test.ts:193-231` ("Canadá", "inglês", `- País: Canadá`) | ✅ |

## Rastreabilidade

86 requisitos (PAIS 31, DR 19, JUIZ 36). Cada feature já tem relatório próprio com PASS e evidência por requisito (`pais-idioma/validation.md`, `deep-research/validation.md`, `agente-juiz/validation.md`). Nesta rodada: suíte completa verde (1150) sobre o código mesclado e 28 mutantes nos pontos de conflito.

**Placar: 84/86 com evidência literal na mescla.** PAIS-20 e PAIS-21 não valem mais ao pé da letra para a query de concorrentes (BR e `nao_encontrada`); o comportamento novo é o de DR-10 e está coberto por teste, mas o spec da F1 não foi atualizado (A-1).

## Sensor de discriminação (28 mutantes em scratch; árvore real intacta, `git status --porcelain` igual ao baseline)

| # | Alvo | Mutação | Resultado |
| --- | --- | --- | --- |
| M1 | `researcher.ts:401` | remove `userLocation` das buscas base | ✅ morto |
| M2 | `researcher.ts:383` | remove `userLocation` da identidade | ✅ morto |
| M3 | `researcher.ts:394` | remove `userLocation` da busca por domínio | ❌ **sobrevive** |
| M4 | `researcher.ts:408` | remove `userLocation` das rodadas 1 e 2 | ❌ **sobrevive** |
| M5 | `researcher.ts:149` | altera a string BR de segmento | ✅ morto |
| M6 | `researcher.ts:360` | desliga o filtro de `descartar_fontes` | ✅ morto |
| M7 | `researcher.ts:469` | ignora query sugerida de concorrentes | ✅ morto |
| M8 | `researcher.ts:501` | remove `locale` do retorno | ✅ morto |
| M9 | `researcher.ts:292` | filtro de nome com "Ltda" (`normalizeForMatch(nome)`) | ✅ morto |
| M10 | `researcher.ts:349` | orçamento de buscas ilimitado | ✅ morto |
| M11 | `researcher.ts:196` | fora do BR, `nao_encontrada` ainda usa o nome | ✅ morto |
| M12 | `researcher.ts:461` | `revealIdentityUrls` sem a guarda de `nao_encontrada` | ✅ morto |
| M13 | `research-query-templates.ts:65` | `pt` volta com "análise de dados" | ✅ morto |
| M14 | `researcher.ts:210` | BR `nao_encontrada` com o nome | ✅ morto |
| M15b | `researcher.ts:353` | busca Exa sem `withDeadline` | ✅ morto (M15 original, com `1e12`, era inválido: o Node limita o timer a 1 ms) |
| M16 | `orchestrator.ts:154` | juiz sem `locale` | ✅ morto |
| M17 | `orchestrator.ts:252` | refação sem `feedback` | ✅ morto |
| M18 | `orchestrator.ts:227` | `tentativa - 1 > maxRetries` | ✅ morto |
| M19 | `route.ts:107` | `judgeMaxRetries: 0` | ✅ morto |
| M20 | `route.ts:78` | rota não repassa `options` ao pesquisador | ✅ morto |
| M21 | `route.ts:92` | rota descarta `locale` ao chamar o juiz | ❌ sobrevive (quase equivalente) |
| M22 | `analysis-service.ts:445` | serviço não repassa `judge` | ✅ morto |
| M23 | `researcher.ts:576` | remove a reserva de 1 busca para concorrentes na rodada 1 | ❌ sobrevive (só atua com `limits` baixos) |
| M24 | `researcher.ts:85` | `juizFeedback` sempre `null` | ✅ morto |
| M26 | `researcher.ts:569` | veredito do LLM não rebaixa a identidade | ✅ morto |
| M27 | `researcher.ts:175` | remove aspas do nome na query de identidade | ✅ morto |
| M28 | `researcher.ts:383` | `userLocation` fixo `"BR"` na identidade | ✅ morto |

Resultado: 23 de 28 mortos (M15 original descartado por ser inválido; M3, M4, M21, M23 sobrevivem). A lição L-003 da F2 ("assertar toda opção fixa pelo spec na chamada exata") reaparece em M3 e M4.

## Achados

Veja a lista ordenada no relatório final (worker_done) e, resumidamente:

**Bloqueantes de código: nenhum.**

**Ajustes obrigatórios de documentação**
- A-1 `pais-idioma/spec.md:104-105` (PAIS-20, PAIS-21) e os nomes dos testes `researcher.test.ts:1409`, `1427` e a constante `LEGACY_COMPETITORS_QUERY` (`researcher.test.ts:44`) não refletem a query de concorrentes da F2.
- A-2 Risco de tempo: pior caso do pipeline ≈ 3 × (120 s pesquisa + 120 s juiz) + analista + escritor > 600 s do visibility timeout (`0012_report_queue_retry_lock.sql:73`); `agente-juiz/design.md:61` estimou a pesquisa em ~15 s, valor anterior à F2.

**Melhorias**
- A-3 testes de `userLocation` (M3, M4).
- A-4 query sugerida pelo juiz contorna a proteção de homônima.
- A-5 `analyst.ts:322` serializa `dominio_email` no prompt do analista.
- M-1 `research-skill.ts:1` lê arquivo com `node:fs` sem `import "server-only"`.
- M-2 `juizFeedback` descarta feedback inválido sem log.
- M-3 `0020_agent_judge.sql` passa a listar `arsenal`/`arsenal_failed` de uma feature ainda não mesclada.
