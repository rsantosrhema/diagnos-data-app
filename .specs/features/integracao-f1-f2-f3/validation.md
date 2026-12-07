# Integração F1 + F2 + F3 Validation

**Result**: PASS (reverificação 1 em HEAD `48af6f4`; a 1ª verificação, em `70c4964`/`72fa098`, deu PASS com ressalvas e 0 bloqueantes de código)

**Veredito da reverificação 1**: todos os itens A-1 a A-5, M-1 e M-2 estão corrigidos e cobertos por teste; M3 e M4 morrem; o gate completo (incluindo o build standalone) passa; o smoke real nos dois casos confirma o comportamento. Restam 3 observações não bloqueantes (R-1 a R-3).

**Date**: 2026-12-07
**Spec**: `.specs/features/{pais-idioma,deep-research,agente-juiz}/spec.md`
**Diff range**: `origin/dev...HEAD` (HEAD `70c4964`, 97 arquivos fora de `.specs/`, mescla `--no-ff` F1 → F2 → F3 + `98b6256`, T23 `7643602`, T24 `cfcce42`, `e4d8fbe`, T25 `751a058`, `70c4964`)
**Verifier**: sessão independente (autor ≠ verificador). Sem migrations, sem Supabase, sem LLM/Exa/Resend reais.

---

## Reverificação 1

**Diff range**: `72fa098..48af6f4` (7 commits: `1aaf44a`, `f00839b`, `1131da6`, `04e395d`, `cd33619`, `e532f58`, `48af6f4`). Código de produção: `analyst.ts`, `orchestrator.ts`, `research-skill.ts`, `researcher.ts`. Sem migrations, sem serviços reais; os dados do smoke vêm do coordenador.

### Gate (HEAD `48af6f4`)

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0 (3 warnings antigos de fonte) |
| `npm run test` | ✅ 88 arquivos passaram, 1 pulado; **1156 passed, 1 skipped** (antes 1150, delta +6) |
| `npm run build` | ✅ exit 0 |
| `NEXT_OUTPUT=standalone npm run build` | ✅ exit 0; `.next/standalone/docs/agents/skills/` contém `deep-research.md`, `juiz-mercado.md` e `segmentos/{financas,industria,saude,servicos,varejo}.md` (os mesmos 7 arquivos de `docs/agents/skills/`) |

### Itens corrigidos

| Item | Resultado | Evidência |
| --- | --- | --- |
| A-1 PAIS-20/21 e nomes de teste | ✅ | `pais-idioma/spec.md:104-105` descreve a query de concorrentes da F2 e a exceção de `nao_encontrada`; `researcher.test.ts:44-47` renomeia as constantes para `BR_MARKET_COMPETITORS_QUERY` e `BR_REGIONAL_MARKET_COMPETITORS_QUERY`; os títulos de `researcher.test.ts:1409` e `1427` dizem "usa a de mercado sem o nome quando a identidade não é confirmada" |
| A-2 orçamento do ciclo | ✅ | `orchestrator.ts:23` (`RESEARCH_REVIEW_BUDGET_MS = 300_000`) e `orchestrator.ts:246` (checa depois do teto de refações e antes de montar o feedback; devolve `baixa_confianca` com a melhor tentativa). Teste `orchestrator.test.ts:593` (relógio em 301 s: 1 pesquisa, 1 juízo, sem evento `retry`). Mutantes N1 (bloco removido) e N2 (300 s → 3000 s) mortos |
| A-3 `userLocation` no domínio e nas rodadas | ✅ | `researcher.test.ts:1525` roda o deep research completo com `dominio_email: "acme.ca"`, afirma 10 buscas, uma com `category: "company"`, uma com `includeDomains` e `userLocation === "CA"` em todas. **M3 e M4 agora morrem** |
| A-4 sugestão de concorrentes com o nome | ✅ | `researcher.ts:294-301` (`carriesCompanyName`, tokens sem sufixo societário), `researcher.ts:485-494` (descarta a sugestão só com identidade `nao_encontrada`). Testes `researcher.feedback.test.ts:101` (descarta) e `:116` (usa quando confirmada). Mutantes N4, N5 e N6 (volta ao nome inteiro com "Ltda") mortos |
| A-5 `dominio_email` fora do prompt do analista | ✅ | `analyst.ts:319-324` remove o campo antes do `JSON.stringify`; teste `analyst.test.ts:475` afirma que o prompt não contém `silvatech.com.br` nem `dominio_email` e que o payload original segue com o campo. Mutante N7 morto |
| M-1 `server-only` | ✅ | `research-skill.ts:1` `import "server-only"`; o `build` e o `test` passam |
| M-2 log de feedback inválido | ✅ | `researcher.ts:83-98` loga as issues do `safeParse` e devolve `null`; teste `researcher.feedback.test.ts:302`. Mutantes N8 (sem log) e N9 (feedback válido descartado) mortos |

### Sensor (12 mutantes em scratch; `git status --porcelain` da árvore real igual ao baseline)

| # | Alvo | Mutação | Resultado |
| --- | --- | --- | --- |
| M3 | `researcher.ts:394` | remove `userLocation` da busca por domínio | ✅ morto |
| M4 | `researcher.ts:408` | remove `userLocation` das rodadas 1 e 2 | ✅ morto |
| M21 | `route.ts:92` | rota descarta `locale` ao chamar o juiz | ❌ sobrevive; **equivalente**: `judge.ts:79` recalcula o locale pelo payload, então o resultado observável é o mesmo |
| N1 | `orchestrator.ts:246` | remove o bloco do orçamento | ✅ morto |
| N2 | `orchestrator.ts:23` | orçamento 300 s → 3000 s | ✅ morto |
| N3 | `orchestrator.ts:249` | orçamento devolve a pesquisa mais recente em vez da melhor | ❌ sobrevive (R-1) |
| N4 | `researcher.ts:488` | filtro da sugestão ignora o status da identidade | ✅ morto |
| N5 | `researcher.ts:490` | sugestão sempre descartada em `nao_encontrada` | ✅ morto |
| N6 | `researcher.ts:297` | filtro da sugestão com nome inteiro (inclui "Ltda") | ✅ morto |
| N7 | `analyst.ts:322` | analista volta a serializar `payload.empresa` | ✅ morto |
| N8 | `researcher.ts:90-94` | feedback inválido sem log | ✅ morto |
| N9 | `researcher.ts:89` | feedback válido descartado | ✅ morto |

Resultado: 10 de 12 mortos; os 2 sobreviventes são M21 (equivalente) e N3 (R-1).

### Smoke real (dados informados pelo coordenador; não reproduzi, não chamei serviços)

| Caso | Observado | Leitura |
| --- | --- | --- |
| Lead CA, Loblaw Companies | terminou em cerca de 2 min 45 s; `locale` `en`; `userLocation` CA; juiz aprovou na tentativa 1 com score 83; PDF e e-mail enviados | confirma PAIS-21, PAIS-23, PAIS-24 e T23 em produção-like; `category: "company"` junto de `userLocation` foi aceito pelo Exa (a incerteza da 1ª verificação fica fechada) |
| Lead BR, Grupo Silva Ltda (Varejo, Ribeirão Preto) | juiz reprovou 3 vezes (49, 26, 18); identidade `nao_encontrada`; veredito `baixa_confianca` com a tentativa 1 escolhida; nenhuma URL nem menção à empresa de tecnologia homônima; concorrentes reais da cidade; ciclo pesquisa+juiz de cerca de 340 s; PDF e e-mail enviados | confirma o caso que motivou F2 e F3 (DR-04, DR-10, JUIZ de baixa confiança) e a proteção de "Ltda" |

O ciclo de 340 s do caso BR excede o orçamento de 300 s do A-2 sem estourar o visibility timeout de 600 s (o teto de refações encerrou o loop antes da checagem do orçamento, como no desenho: `orchestrator.ts:227` vem antes de `:246`).

### Observações novas (não bloqueantes)

- **R-1 (baixa, teste)** N3 sobrevive: `orchestrator.test.ts:593` julga uma única tentativa, então "melhor" e "mais recente" coincidem. Sugestão: acrescentar teste com `now` que só passa de 300 s depois da 2ª tentativa, com a 1ª tentativa de score maior que a 2ª, afirmando `tentativa_escolhida === 1` e `result.research` igual à pesquisa da 1ª.
- **R-2 (baixa, margem)** O orçamento é checado depois do juiz, então uma tentativa iniciada aos ~299 s ainda pode gastar até 120 s de pesquisa + 120 s de juiz (≈ 540 s), mais analista e escritor. O smoke mostra 340 s para 3 tentativas, longe disso; acompanhar a duração total no log quando houver mais smokes com leads de pesquisa lenta.
- **R-3 (baixa, redação)** `pais-idioma/spec.md:104` chama a query de `nao_encontrada` no BR de "string atual de empresas líderes"; "atual" lembra `origin/dev`, que não tinha essa string. Trocar por "a string de empresas líderes do segmento".

### Rastreabilidade atualizada

**86/86 requisitos com evidência**: PAIS-20 e PAIS-21 voltam a valer pelo texto novo do spec (`pais-idioma/spec.md:104-105`) e pelos testes `researcher.test.ts:1409-1450`. Nenhum achado bloqueante aberto.

---

## Primeira verificação (HEAD `70c4964`)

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
