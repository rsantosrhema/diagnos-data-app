# Arsenal Comercial Validation

## Validation: Arsenal Comercial sobre a nova `dev` - PASS ✅ (iteração 5, pós-merge, após os fixes)

**Date**: 2026-12-07
**Spec**: `.specs/features/arsenal-comercial/spec.md`
**Diff range**: fixes `cdd87a8..e21c524` (`f66c46a`, `df57c60`, `ae0e480`, `e21c524`), HEAD `e21c524`; total `origin/dev...HEAD`.
**Verifier**: independent agent (author ≠ verifier)
**Verdict**: ✅ **PASS**. O mutante M9 da iteração 4 morre, os 4 fixes fazem o que dizem, o gate fica verde e nenhuma asserção do Arsenal foi enfraquecida. Restam 3 itens de melhoria, nenhum bloqueante.

### Gate (rodado por mim, HEAD `e21c524`)

| Comando | Resultado |
| ------- | --------- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 (3 warnings `no-page-custom-font` em `src/app/layout.tsx`, pré-existentes) |
| `npm run test` | exit 0: 97 arquivos passam, 3 pulados (smokes `RUN_*`); **1282 passaram**, 0 falharam, 5 pulados (+3 sobre a iteração 4: 1 do worker, 2 do orçamento de tempo) |
| `npm run build` | exit 0 |

### Banco local (informado, não verificado por mim)

O coordenador informou que a `0021_market_insights_arsenal.sql` foi executada no Supabase local depois da `0019` e da `0020`, sem erro, e que o CHECK final de `analysis_job_logs.step` contém os 16 steps (`enqueued`, `started`, `researcher`, `analyst`, `writer`, `pdf`, `email`, `completed`, `failed`, `pdf_failed`, `email_failed`, `requeue`, `judge`, `research_retry`, `arsenal`, `arsenal_failed`). Não toquei em banco nem container nesta rodada; a leitura estática do arquivo (iteração 4) bate com esse resultado: `0021_market_insights_arsenal.sql:7-18`. ARS-24 e ARS-43 ficam com essa execução como evidência de banco.

### Reverificação dos fixes

| Fix | Resultado | Evidência |
| --- | --------- | --------- |
| `f66c46a` teste M9 do worker | ✅ | `route.test.ts` "injeta o agente comercial no orquestrador do worker com o LLM": afirma `typeof deps.orchestrator.commercial === "function"`, `createCommercialAgent` chamado com `objectContaining({ llm: modelo })` onde `modelo` vem de `getLlmModel.mock.results[0]`, `commercialRun` chamado com o input e retorno repassado. **M9 morto** (remover o bloco `commercial`), M9b (`llm: undefined`) morto, M9c (`run({})` em vez de `run(input)`) morto. Cada um falha 1 teste |
| `f66c46a` ARS-42 ignora `*.test.ts(x)` | ✅ aceitável | `no-public-arsenal.test.ts:10-12,28`: a regex `/\.test\.tsx?$/` só exclui arquivos de teste, que o Next não serve (rota é `route.ts`, página é `page.tsx`). O motivo é real: o novo `route.test.ts` do worker menciona "arsenal" dentro de `src/app/api`. A varredura continua discriminando: acrescentar um comentário `// arsenal` em `src/app/r/[token]/page.tsx` faz o teste "não menciona arsenal em nenhum arquivo de src/app/r" falhar, e em `src/app/api/leads/route.ts` faz o teste "só permite menção ao arsenal no worker" falhar. O teste de caminho (`/arsenal/i` no nome de qualquer arquivo, inclusive de teste) não foi afrouxado. Risco residual pequeno: um vazamento escrito só dentro de um arquivo `*.test.ts` nunca chegaria ao cliente |
| `df57c60` `ARSENAL_SKIP_AFTER_MS = 420_000` | ✅ funcional, ⚠️ constante sem trava | `analysis-service.ts:41` e `:163-169`: se `now() - pipelineStart > 420_000`, loga `arsenal_failed` com `"pulado: orçamento de tempo do job"` (sem duração), não chama o agente, grava `arsenal: null` e o relatório segue (PDF, e-mail, ack `analisado`). Testes `analysis-service.test.ts` "pula o Arsenal quando o job já passou de 420 s" (afirma `commercial` com 0 chamadas, mensagem exata do log, `upsert` com `arsenal: null`, e-mail 1x, ack `analisado`) e "roda o Arsenal quando o job ainda está dentro do orçamento" (exatamente 420 s roda). Mortos: S1 (`>` → `>=`), S3 (`pipelineStart` trocado por `Date.now()`), S4 (remove o log), S5 (devolve objeto em vez de `null`), S6 (zera `pipelineStart`). **S2 sobrevive** (ver melhoria 1) |
| `ae0e480` `server-only` em `commercial-skill.ts` | ✅ | `commercial-skill.ts:1`; gate e build verdes, nenhum import cliente quebrou. Remover a linha (K1) não derruba teste algum, o que é esperado para esse tipo de guarda (efeito só no bundle) |
| `e21c524` `arsenal` na lista azul da fila | ✅ | `fila/page.tsx:80`. F1 (tirar `"arsenal"`) sobrevive: a página não tem teste de cor do ponto, cosmético |

### Sensor desta iteração (scratch worktree em `scratchpad/wt2`, removido; `git status --porcelain` igual ao baseline)

11 mutantes: 8 mortos (M9, M9b, M9c, S1, S3, S4, S5, S6), 3 sobreviventes (S2, F1, K1). Os dois últimos são guardas sem comportamento testável no gate (cor de ponto, `server-only`); S2 é a melhoria 1.

### Melhorias (não bloqueantes)

1. **S2: o valor 420 s não está travado por teste.** Os dois testes do orçamento somam `ARSENAL_SKIP_AFTER_MS` importado (`analysis-service.test.ts` import na linha 2), então mudar a constante para `4_200_000` mantém 34/34 verdes e o guarda deixa de proteger o VT de 600 s sem ninguém notar (lesson L-014). Não é bloqueante porque nenhuma AC do spec fixa 420 s. Fix: em `analysis-service.test.ts`, nos dois testes novos, trocar `ARSENAL_SKIP_AFTER_MS + 1_000` por `421_000` e `ARSENAL_SKIP_AFTER_MS` por `420_000` (literais), e acrescentar `expect(ARSENAL_SKIP_AFTER_MS).toBeLessThan(600_000)`; reaplicar S2 e confirmar que falha. Opcional: AC no `spec.md` ("WHEN o job passou de 420 s antes do Arsenal THEN SHALL pular com `arsenal_failed`").
2. **A etapa do Arsenal ainda pode estourar depois de começar.** O guarda só decide na entrada: um Arsenal iniciado aos 419 s roda até 3 tentativas de LLM sem `abortSignal` (`commercial.ts` → `llm-json.ts:62`) e pode passar de 600 s. O caso típico (~430-500 s no total) fica dentro; o pior caso melhora mas não some. Fix: passar `abortSignal: AbortSignal.timeout(90_000)` no `generateValidatedJson` de `commercial.ts` (linha ~374) e testar que o agente repassa o sinal ao `generate`.
3. **Relógio misto em `processNext`.** `pipelineStart` agora vem de `now()` (`analysis-service.ts:295`), mas `totalMs` em `:335` e `:357` e o `ackMs` em `:300` ainda usam `Date.now() - pipelineStart`. Em produção é o mesmo relógio; com relógio injetado nos testes a duração gravada sai absurda. Fix: trocar esses três `Date.now()` por `now()`.

**Informativo**: smoke real com Exa + LLM e relatório com as 3 páginas do Arsenal seguem pendentes (próximo passo do Handoff); `STATE.md` tem AD-009 duplicado desde a `dev`.

### Summary (iteração 5)

**Overall**: ✅ Ready (3 melhorias, nenhuma bloqueante)

**Spec-anchored check**: 46/46 ACs com teste passando; o gap de precisão da ligação do worker está fechado por teste (sem AC nova no spec)
**Sensor**: 8/11 mortos; 3 sobreviventes explicados (1 melhoria, 2 guardas sem teste possível)
**Gate**: typecheck 0, lint 0, 1282 passed / 0 failed / 5 skipped (gated), build 0

---

## Iteração 4, pós-merge, antes dos fixes: Arsenal Comercial sobre a nova `dev` - FAIL ❌

**Date**: 2026-12-07
**Spec**: `.specs/features/arsenal-comercial/spec.md`
**Diff range**: `origin/dev...HEAD` (HEAD `ad0abef` = `feat/arsenal-comercial` validada PASS na iteração 3 + merge `f17bfbf` de `origin/dev` 7b13389 + `88404c8` migration 0021 + `ad0abef` teste juiz+Arsenal); mudanças do integrador em arquivos do Arsenal: `git diff 9eb2fbf HEAD`.
**Verifier**: independent agent (author ≠ verifier)
**Verdict**: ❌ **FAIL** pela regra do sensor (1 mutante sobrevivente na costura do merge). Nenhum defeito de código de produção encontrado: a ligação do agente comercial em `route.ts:106` existe e funciona, mas nenhum teste a exige. Um teste de ~15 linhas fecha o gap.

### Gate (rodado por mim, HEAD `ad0abef`)

| Comando | Resultado |
| ------- | --------- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 (3 warnings `no-page-custom-font` em `src/app/layout.tsx`, pré-existentes) |
| `npm run test` | exit 0: 97 arquivos passam, 3 pulados (smokes com `RUN_*`); 1279 testes passam, 5 pulados |
| `npm run build` | exit 0 |

Os 3 arquivos pulados são `arsenal-sample.smoke.test.ts`, `smoke-e2e-flow.test.ts` e `arsenal-smoke-flow.test.ts`, todos gated por env (sem chamada real).

### O que a mescla poderia ter quebrado

| Ponto | Resultado | Evidência |
| ----- | --------- | --------- |
| Loop pesquisador→juiz seguido do Arsenal no mesmo job | ✅ | `analysis-service.ts:291` (`runPipelineWithLogs`) e `:299` (`runCommercialStep`) em sequência; teste `analysis-service.test.ts` "juiz e Arsenal no mesmo job" afirma a lista exata `researcher, judge, research_retry, researcher, judge, analyst, writer, arsenal, pdf, email` e `upsert` com `arsenal` e `researchReview.status = "aprovado"` e `generatePdf` com `arsenal`. Mutantes M1, M2, M5, M14 mortos |
| `baixa_confianca` repassa o review ao analista | ✅ | `analysis-service.ts:478`; teste "baixa confiança: analista recebe o review". M4 (`===` → `!==`) morto |
| `research_review` validado antes de gravar | ✅ | `analysis-service.ts:292-298` e `:308`; M5 (remove o spread) morto por 8 testes |
| Falha do Arsenal não derruba o relatório | ✅ | `analysis-service.ts:161-170`; M3 (`throw err`) morto |
| `arsenal` sempre gravado, inclusive `null` | ✅ | `market-insights-repo.ts:62`; M7 (omitir a chave quando `undefined`) morto |
| Logs de todos os steps | ✅ | `components.tsx:75-96` rótulos `arsenal`/`arsenal_failed`/`judge`/`research_retry`; `market-insights-repo.ts:41-55` tipo com os 16 steps; M8 (tira `arsenal_failed` de `LOG_ERROR_STEPS`) morto; M10 (duração `arsenal` fixa em 0) morto |
| Localização com país no PDF + páginas do Arsenal | ✅ | `report-generator.ts:131` (`formatLocationLabel`) e `:600` (`buildArsenalPages`); M11 (`locationLabel` → `null`) morto; `admin-service.ts:167-182` repassa `arsenal` e `location`; M6 morto |
| Migration `0021` | ✅ (estático) | `0021_market_insights_arsenal.sql:7-18`: `add column if not exists`, `drop constraint if exists`, CHECK com os 16 steps = os 12 da `0011` + `judge`, `research_retry` da `0020` + `arsenal`, `arsenal_failed`. Re-executável por construção. **Não executei no banco** (proibido na tarefa); a execução depois de 0019/0020 fica para o smoke da integração |
| Os 3 testes antigos do Arsenal ajustados pelo integrador | ✅ legítimo | `analysis-service.test.ts:254, 822, 869`: só ganharam `researchReview: expect.objectContaining({ status: "nao_avaliado" })` no objeto exato do `upsert` (o `upsert` agora grava `research_review`) e o log `researcher` ganhou a mensagem `"tentativa 1"` (`:256`). Mantêm `arsenal`/`arsenal: null`, `status: "analisado"`, PDF com/sem `arsenal`. Nenhuma asserção do Arsenal foi enfraquecida, nenhum teste removido (`git diff 9eb2fbf HEAD` só acrescenta). Os outros ajustes (`pais: "BR"` em `location`, `mockOrchestrator({ commercial })`) são mecânicos |
| Lessons e STATE | ✅ | `lessons.json`: L-002..L-015 sem IDs duplicados, `next_id` 16; L-010..L-015 são as L-002..L-007 do Arsenal renumeradas, todas `candidate` (nenhuma promoção indevida). `STATE.md`: AD-016/AD-017 presentes e coerentes com `spec.md`/ADR-012; nenhuma referência sobrando a AD-013/AD-014 nem a L-002..L-007 nos artefatos do Arsenal. AD-009 aparece duas vezes em `STATE.md:15,17`, mas já era assim em `origin/dev` |
| Deploy standalone lê a skill SPIN | ✅ | `next.config.mjs:36` inclui `./docs/agents/**/*` para `/api/analysis-worker`, que cobre `docs/agents/skills/comercial/spin-selling.md`; o catálogo (`docs/comercial/*.json`) entra por import estático |

### Spec-anchored

46/46 ACs (ARS-01..ARS-46) seguem com teste passando no HEAD, sem teste removido ou enfraquecido. ARS-24 e ARS-43 (migration no banco) só por leitura estática nesta iteração; a evidência de banco da iteração 3 vale para o arquivo antes da renumeração (conteúdo idêntico exceto o cabeçalho e os steps `judge`/`research_retry`). **1 gap de precisão de spec**: nenhuma AC exige que o worker ligue o agente comercial (`route.ts:106`); a ligação existe só por convenção.

### Discrimination Sensor (scratch worktree em `scratchpad/wt`, removido; `git status --porcelain` igual ao baseline)

Sensor leve ampliado (14 mutantes) nos pontos de conflito do merge.

| # | Arquivo | Mutação | Resultado |
| - | ------- | ------- | --------- |
| M1 | `analysis-service.ts:306` | remove `arsenal` do `upsert` | ✅ morto (7 falhas) |
| M2 | `analysis-service.ts:314` | PDF recebe `output` sem `arsenal` | ✅ morto |
| M3 | `analysis-service.ts:169` | falha do Arsenal relança o erro | ✅ morto |
| M4 | `analysis-service.ts:478` | `=== "baixa_confianca"` → `!==` | ✅ morto |
| M5 | `analysis-service.ts:308` | `researchReview` deixa de ser gravado | ✅ morto (8 falhas) |
| M6 | `admin-service.ts:181` | download ignora `arsenal` persistido | ✅ morto |
| M7 | `market-insights-repo.ts:62` | `arsenal` omitido quando `undefined` | ✅ morto |
| M8 | `components.tsx:95` | `arsenal_failed` fora de `LOG_ERROR_STEPS` | ✅ morto |
| **M9** | **`route.ts:106-111`** | **remove a injeção `commercial` do orquestrador do worker** | ❌ **SOBREVIVEU** (12/12 testes de `route.test.ts` passam) |
| M10 | `analysis-service.ts:159` | duração do log `arsenal` fixa em 0 | ✅ morto |
| M11 | `report-generator.ts:131` | `locationLabel` devolve `null` | ✅ morto |
| M12 | `analysis-service.ts:151` | etapa do Arsenal nunca roda | ✅ morto |
| M13 | `analysis-service.ts:192` | `buildPdfInput` sem `arsenal` | ✅ morto |
| M14 | `analysis-service.ts:299` | `arsenal` fixo em `null` | ✅ morto |

**Resultado**: 13/14 mortos. M9 em produção: o worker nunca chamaria o agente comercial, `arsenal` ficaria `null` em todo relatório, sem log `arsenal` nem `arsenal_failed` (o `if (!orchestrator.commercial) return null` em `analysis-service.ts:151` sai calado), e o PDF sairia sem as 3 páginas. O gate inteiro ficaria verde. Só o smoke real pegaria.

### Ranked gaps

**Bloqueante (fix task, regra do sensor)**

1. `src/app/api/analysis-worker/route.test.ts` não testa a injeção de `commercial` (M9). Fix: acrescentar, dentro do `describe("POST /api/analysis-worker")` (junto de "injeta o LLM no pesquisador do worker"), um teste que (a) faz `vi.mock("@/lib/agents/commercial", () => ({ createCommercialAgent: agentMocks.createCommercialAgent }))` com `createCommercialAgent = vi.fn(() => ({ run: agentMocks.commercialRun }))` e `commercialRun = vi.fn().mockResolvedValue({ marcador: "arsenal" })` no `vi.hoisted` existente; (b) chama `POST(makeRequest())`, lê `capturedDeps.value as { orchestrator: { commercial?: (input: unknown) => Promise<unknown> } }`; (c) afirma `typeof deps.orchestrator.commercial === "function"`; (d) executa `await deps.orchestrator.commercial!({ payload: {}, analysis: {}, insights: {} })` e afirma `agentMocks.createCommercialAgent` chamado com `expect.objectContaining({ llm: modelo })` onde `modelo = agentMocks.getLlmModel.mock.results[0]?.value`, e `agentMocks.commercialRun` chamado com `{ payload: {}, analysis: {}, insights: {} }`. Reaplicar M9 e confirmar que o teste falha. Opcional: acrescentar uma AC curta em `spec.md` (P2 do pipeline) dizendo "WHEN o worker monta o orquestrador THEN SHALL injetar `commercial` criado com `getLlmModel()`" para fechar o gap de precisão.

**Melhoria (não bloqueante)**

2. Tempo do job contra o VT de 600 s (`0012_report_queue_retry_lock.sql:73`). `RESEARCH_REVIEW_BUDGET_MS = 300_000` (`orchestrator.ts:23`) é checado depois do juiz (`orchestrator.ts:246`); uma tentativa iniciada perto dos 299 s ainda gasta até 120 s de pesquisa + 120 s de juiz (`JUDGE_TIMEOUT_MS`, `judge.ts:24`) = ~540 s, e depois vêm analista, escritor e agora o Arsenal (`analysis-service.ts:299`), cada um com até 3 tentativas internas de `generateValidatedJson` e **sem `abortSignal`**. Caso típico medido na integração (340 s com 3 tentativas BR) + analista/escritor (~60-100 s) + Arsenal (~30-60 s) = ~430-500 s: cabe com ~100-170 s de margem. Pior caso passa de 600 s: a mensagem volta à fila e outro worker reprocessa o mesmo lead em paralelo (e-mail duplicado). Fix executável: em `analysis-service.ts`, `runCommercialStep` recebe `pipelineStart` e, no início, `if (Date.now() - pipelineStart > ARSENAL_DEADLINE_MS) { await logEventSafe(leadId, "arsenal_failed", "Arsenal pulado: tempo do job esgotado"); return null; }` com `const ARSENAL_DEADLINE_MS = 420_000;` no topo do arquivo; chamada em `:299` passa `pipelineStart`. Teste: relógio falso em 421 s antes do Arsenal, `commercial` com 0 chamadas, `logEvent` com `arsenal_failed`, `upsert` com `arsenal: null`, ack `analisado`. Esta correção cobre só o Arsenal; o teto de analista/escritor é anterior ao merge e fica fora.
3. `src/lib/agents/commercial-skill.ts:1` não tem `import "server-only";` (Definition of Done, seção 12), ao contrário de `judge-skill.ts:1` e `research-skill.ts`. O módulo usa `node:fs` e `process.cwd()`. Fix: adicionar `import "server-only";` como primeira linha (com linha em branco depois) e rodar `npm run test`; se o Vitest reclamar do pacote, copiar o alias/mock que `judge-skill.test.ts` já usa.
4. `src/app/admin/fila/page.tsx:80`: `statusDot("arsenal")` cai no verde "concluído" (`:82`) no meio do pipeline; o `judge` entrou na lista azul de "em andamento" mas o `arsenal` não. Fix: acrescentar `"arsenal"` ao array da linha 80. Cosmético.

**Informativo**: smoke real com Exa + LLM ainda pendente (já registrado no Handoff); migration 0021 ainda não executada no banco depois de 0019/0020; `STATE.md` tem AD-009 duplicado desde a `dev`.

### Summary (iteração 4)

**Overall**: ❌ Not Ready (1 fix task bloqueante, pequeno e só de teste)

**Spec-anchored check**: 46/46 ACs com teste passando; 1 gap de precisão (ligação do worker)
**Sensor**: 13/14 mutantes mortos, 1 sobrevivente (M9)
**Gate**: typecheck 0, lint 0, 1279 passed / 0 failed / 5 skipped (gated), build 0

**What works**: a mescla manteve as duas features íntegras: loop do juiz e etapa do Arsenal no mesmo job com ordem de logs exata, `research_review` e `arsenal` gravados juntos, falha do Arsenal isolada, localização com país e páginas do Arsenal no mesmo PDF, CHECK da migration 0021 com os 16 steps, ADs e lessons renumeradas sem colisão.

**Next steps**: aplicar o fix 1 (e, se o dono quiser, 2 a 4), re-verificar com M9 (nova rodada de até 3 iterações, a contar desta), depois smoke real e execução da 0021 no banco.

---

## Iteração 3, anterior ao merge com a `dev`: Arsenal Comercial - PASS ✅

**Date**: 2026-11-24
**Spec**: `.specs/features/arsenal-comercial/spec.md`
**Iteração**: 3 de no máximo 3 (as iterações 2 e 1 seguem preservadas abaixo)
**Diff range**: total `origin/dev..HEAD`; fixes da iteração (F7, F8) `c5e71ea..HEAD`; HEAD `0f6aa33` ao iniciar. `git diff --name-only c5e71ea..HEAD` = `src/lib/agents/commercial-types.test.ts` e `.specs/features/arsenal-comercial/tasks.md`: F7 e F8 só mudaram testes e docs, nenhum arquivo de produção.
**Verifier**: independent sub-agent (author ≠ verifier)
**Verdict**: ✅ **PASS** (iteração 3). Os 7 mutantes sobreviventes da iteração 2 (N4a, N4b, N4c, N4f, N4h, N4i, N5) morrem; o teto do schema mede 3 páginas de Arsenal; M15 e M20 mortos; sensor 28/28 mortos. 46/46 ACs com evidência e resultado conforme a spec. Resta 1 gap informativo, não bloqueante (ARS-45, saída real do LLM não regerada sob os limites da F6).

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T27, F1–F6 | ✅ Done | verificados nas iterações 1 e 2 |
| F7 (`52c85b7`, limites como literais) | ✅ Done | tabela `TEXT_FIELDS` com 60/200/140/220/120/300/160/120; N4a, N4b, N4c, N4f, N4h, N4i mortos por mim |
| F8 (`0f6aa33`, corte em palavra inteira) | ✅ Done | `multiWordText` + prefixo e espaço seguinte; N5 morto por mim |

---

## Gate Check

- **Rodei eu**: `npm run lint` (exit 0, 3 warnings pré-existentes `no-page-custom-font` em `src/app/layout.tsx:24,28,32`), `npm run typecheck` (exit 0), `npm run test` (exit 0)
- **Resultado**: 77 arquivos passed, 3 skipped (80); **890 passed, 5 skipped (895)**
- **Antes da feature**: 768 passed / 1 skipped; **delta**: +122; +1 desde a iteração 2 (889): a tabela de limites virou 2 testes e o teste de truncamento antigo foi substituído; nenhum teste removido sem substituto
- **Skipped (5)**: smokes gated por env (`RUN_ARSENAL_SAMPLE` 2, `RUN_ARSENAL_E2E` 2, `RUN_SMOKE_E2E` 1)
- **Failures**: none. `npm run build` não repetido (lint, typecheck e test verdes; nenhum arquivo de produção mudou desde a iteração 2, em que a F6 já foi validada)

---

## Spec-Anchored Acceptance Criteria (itens que mudaram desde a iteração 2 ou estavam ⚠️; o restante segue nas seções históricas)

| Criterion | Spec-defined outcome (spec.md) | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-06 pontos-chave | `titulo` ≤60, `texto` ≤200 (`spec.md:77`) | `src/lib/agents/commercial-types.test.ts:31,39` `max: 60`, `max: 200` (literais, arquivo sem import de `ARSENAL_LIMITS`); `:419` `expect(field.read(result.data), field.name).toBe(text)` com `"a".repeat(field.max)`; `:433` trunca `max + 1`, `expect(value.length).toBeLessThanOrEqual(field.max)`. N4a, N4b, N4i mortos | ✅ PASS |
| ARS-07 objeções | `objecao_provavel` ≤140, `contorno` ≤220, `apoio` ≤120 (`spec.md:78`) | `commercial-types.test.ts:47,55,63` `max: 140/220/120` + mesmos testes `:419,:433`. N4c, N4d, N4e mortos | ✅ PASS |
| ARS-08 serviço | `justificativa` ≤300 (`spec.md:79`) | `commercial-types.test.ts:71` `max: 300`; N4f mortos | ✅ PASS |
| ARS-09 perguntas | `texto` ≤160, `objetivo` ≤120 (`spec.md:80`) | `commercial-types.test.ts:79,87` `max: 160`, `max: 120`; N4g, N4h mortos | ✅ PASS |
| ARS-11 truncar na última palavra com "…" | corta em fronteira de palavra e termina em `…` (`spec.md:82`) | `commercial-types.test.ts:449` `expect(original.startsWith(truncated), field.name).toBe(true)` e `:450` `expect(original.charAt(truncated.length), field.name).toBe(" ")`, em 8 campos, com texto multi-palavra; `:446-448` `length <= max`, `endsWith("…")`, `not.toMatch(/\s…$/)`. N5 e N5b mortos | ✅ PASS |
| ARS-27 diagnóstico intacto + exatamente 3 páginas | no teto do schema o Arsenal ocupa 3 páginas | `src/lib/report/report-generator.test.ts:603` `expect(countPdfPages(withMaxArsenal.pdf)).toBe(basePages + 3)` com `makeMaxArsenal()`. **Medi eu** em scratch com o mesmo teste gravando os PDFs: `base3.pdf` `pages=3`, `worst3.pdf` `pages=6` (`swift scripts/pdf-to-png.swift`) | ✅ PASS |
| ARS-37 `%PDF` + diagnóstico + 3 | idem | `report-generator.test.ts:548` e `:669` `toBe(basePages + 3)`; `:603` no pior caso | ✅ PASS |
| ARS-19 loga `arsenal` com ms; bullets vazio | duração medida; agente roda com `bullets: []` | `src/lib/service/analysis-service.test.ts:714` `toHaveBeenCalledWith("lead-1", "arsenal", undefined, 2500)` com fake timers (`:700`); `:728` `emptyInsights = { bullets: [] }`. N3 e M20 mortos | ✅ PASS |
| ARS-35 status composto | `rascunho` se qualquer arquivo em rascunho; `aprovado` só se ambos (`spec.md:130`) | `src/lib/comercial/catalog.test.ts:61,65,69` `composeCatalogStatus` nas 3 combinações. M15 e N6 mortos | ✅ PASS |
| ARS-43 migration | 2× exit 0, coluna, insert `arsenal_failed` | `evidence/migration-check.txt` (`arsenal jsonb`, constraint com `'arsenal'` e `'arsenal_failed'`) | ✅ PASS |
| ARS-45 agente real | schema válido, PDF com Arsenal | `evidence/real-arsenal.json` (5/6/10, `qualidade-mestres`); PNGs `real-page-05..07.png` conferidos. Saída gerada sob os limites antigos; não rodei LLM (proibido) | ✅ PASS com ressalva (gap 1, informativo) |
| ARS-46 download admin | 200, `application/pdf`, `attachment` | `evidence/admin-headers.txt` | ✅ PASS |
| Demais (ARS-01..05, 10, 12..18, 20..26, 28..34, 36, 38..42, 44) | ver iteração 1 | testes inalterados (nenhum arquivo de produção mudou); `npm run test` 890 passed; mutantes antigos amostrados mortos | ✅ PASS |

**Status**: ✅ 46/46 ACs com evidência e resultado conforme a spec; 0 spec-precision gaps abertos. Os limites 60/200/140/220/120/300/160/120 conferem com `spec.md:77-80`.

---

## Verificação de regressão (F6, F7, F8)

- Schema: `ARSENAL_LIMITS` em `src/lib/agents/commercial-types.ts:8-24` bate com a spec; produção não mudou desde a iteração 2.
- Prompt: `commercial.ts` interpola `ARSENAL_LIMITS` (sem número fixo); `commercial.test.ts` passa.
- F7/F8 só mudaram `commercial-types.test.ts` (125 inserções, 89 remoções) e `tasks.md`. O arquivo de teste deixou de importar `ARSENAL_LIMITS`, e a fixture de teto (`commercial-fixture.ts`, `makeMaxArsenal`) deriva de `ARSENAL_LIMITS`, mas como a constante agora é pinada por literais, o teste de 3 páginas é ancorado nos números da spec.
- Testes de limite não enfraquecidos: antes, 1 teste agregado por constante; agora 2 testes sobre 8 campos com literal, aceitação exata e truncamento em palavra. Os testes antigos de pontos-chave (`:112-158`) seguem.
- Teste de 3 páginas no pior caso não é vazio: N4d, N4e e N4g também morrem por ele (iteração 2), agora mortos também pelo teste de limite.

---

## Discrimination Sensor

Scratch: `git worktree add --detach <scratchpad>/mut HEAD` (`0f6aa33`) com `node_modules` por symlink; cada mutação aplicada via `perl`, testes alvo rodados, arquivo restaurado; worktree removido com `--force` + `prune`. **Baseline** `git status --porcelain` da árvore real: vazio antes e depois (`ISOLATION_OK`, `cmp` dos dois arquivos). Nenhum `git stash`.

| # | File:line | Mutation | Tests | Killed? |
| - | --------- | -------- | ----- | ------- |
| N4a | `commercial-types.ts:9` | `titulo` 60 → 70 | `src/lib` | ✅ Killed (1 failed) |
| N4b | `commercial-types.ts:9` | `texto` do ponto 200 → 300 | `src/lib` | ✅ Killed (2) |
| N4c | `commercial-types.ts:10` | `objecaoProvavel` 140 → 200 | `src/lib` | ✅ Killed (1) |
| N4d | `commercial-types.ts:10` | `contorno` 220 → 400 | `src/lib` | ✅ Killed (2) |
| N4e | `commercial-types.ts:10` | `apoio` 120 → 250 | `src/lib` | ✅ Killed (2) |
| N4f | `commercial-types.ts:11` | `justificativa` 300 → 500 | `src/lib` | ✅ Killed (1) |
| N4g | `commercial-types.ts:13` | `texto` da pergunta 160 → 240 | `src/lib` | ✅ Killed (2) |
| N4h | `commercial-types.ts:14` | `objetivo` 120 → 160 | `src/lib` | ✅ Killed (1) |
| N4i | `commercial-types.ts:9` | `titulo` 60 → 61 | `src/lib` | ✅ Killed (1) |
| N4j | `commercial-types.ts:9` | `titulo` 60 → 59 (limite para baixo) | `src/lib` | ✅ Killed (6) |
| N5 | `commercial-types.ts:25-29` | trunca sem fronteira de palavra (`cut` direto) | `src/lib` | ✅ Killed (1) |
| N5b | `commercial-types.ts:28` | `lastSpace > max * 0.6` → `false` | `src/lib` | ✅ Killed (1) |
| M15 | `catalog.ts:78` | `||` → `&&` no status composto | `src/lib` | ✅ Killed (2) |
| N6 | `catalog.ts:79` | status composto sempre `rascunho` | comercial+report | ✅ Killed (1) |
| M20 | `analysis-service.ts:128` | pula o agente com `bullets` vazio | `src/lib/service` | ✅ Killed (1) |
| N3 | `analysis-service.ts:136` | duração do log `arsenal` fixa em `0` | service | ✅ Killed (1) |
| M14 | `analysis-service.ts:145` | step de falha `arsenal` em vez de `arsenal_failed` | service | ✅ Killed (1) |
| M4 | `analysis-service.ts:145` | falha do agente relança | service | ✅ Killed (2) |
| M7 | `arsenal-pages.ts:301-310` | `buildArsenalPages` devolve só 2 páginas | `src/lib/report` | ✅ Killed (13) |
| M21 | `report-generator.ts:603` | só 2 das 3 páginas anexadas | report | ✅ Killed (6) |
| M8 | `arsenal-pages.ts:212` | nota preliminar invertida | report | ✅ Killed (2) |
| M13 | `build-pdf-input.ts:33` | chave `arsenal: undefined` | report+service | ✅ Killed (8) |
| M9 | `admin-service.ts:182` | download ignora o Arsenal | service | ✅ Killed (2) |
| M19 | `admin-service.ts:182` | Arsenal persistido sem validar | service | ✅ Killed (1) |
| M1 | `commercial-types.ts:51` | `z.enum(SERVICE_IDS)` → `z.string()` | agents | ✅ Killed (1) |
| M24 | `commercial-types.ts:13` | `total: 10` → `9` | agents+report | ✅ Killed (9) |

Mutantes que não aplicaram (regex sem efeito, `NOCHANGE`) foram refeitos de outra forma: N7 (descartado, coberto por N5/N5b e M22 da iteração 1) e M7 (refeito removendo `arsenalPageThree`). 

**Sensor depth**: P0-expandido (26 mutantes aplicados: 7 sobreviventes da iteração 2 mais N4d/e/g/j e N5b, 5 dos pontos F2–F4, 8 de amostra antiga)
**Resultado do sensor (iteração anterior)**: 26/26 killed — ✅ PASS

---

## Code Quality

| Check | Status |
| --- | --- |
| Minimum code / surgical changes | ✅ F7/F8 só tocam um arquivo de teste e `tasks.md`; helper `multiWordText` é local ao teste |
| Testes mapeiam ACs, não rasos, limites literais da spec | ✅ `commercial-types.test.ts:23-95` (8 limites) |
| Nenhum teste enfraquecido ou removido sem substituto | ✅ 889 → 890 |
| Evidência versionada sem segredo | ✅ verificado na iteração 2 (`grep` vazio); arquivos não mudaram |
| Guidelines seguidas | `AGENTS.md` §7/§12 e `docs/rules/*.md` |

---

## Visual Evidence

- `evidence/worst-page-05.png`: pior caso, 5 pontos com título (60) e texto (200) no limite, `02 Serviço ideal` com justificativa de 300, 9 dimensões atacadas, 2 complementares e a nota preliminar; sobra ~25% da página, nada cortado
- `evidence/worst-page-06.png`: 6 objeções completas (`OBJEÇÃO PROVÁVEL`, `CONTORNO`, `APOIO NO DIAGNÓSTICO`), cabe com folga embaixo
- `evidence/worst-page-07.png`: 10 perguntas, chips ABERTA/FECHADA e etapa SPIN inteiros, `Objetivo:` em cada; cabe
- `evidence/real-page-05.png` e `real-page-06.png`: lidos por mim; pontos, serviço `Qualidade e Dados Mestres` com justificativa terminando em `…`, 6 objeções com contornos truncados em `…`; cabeçalho confidencial e rodapé iguais ao diagnóstico. `real-page-07.png` conferido na iteração 2, arquivo inalterado
- Reproduzi o pior caso: `base3.pdf` 3 páginas, `worst3.pdf` 6 páginas (+3)

---

## Ranked Gaps

Nenhum bloqueante.

1. **Informativo, não bloqueante, ARS-45:** `evidence/real-arsenal.json` é saída do agente real sob os limites antigos; prompt e limites da F6 não foram exercitados com LLM real (proibido nesta verificação). Não impede o PASS: o schema trunca em palavra (ARS-11, testado) e o teto cabe em 3 páginas (medido). Sugestão ao dono: uma execução real quando houver orçamento, para medir quanto o modelo respeita os limites novos sem truncar.
2. **Informativo, não bloqueante:** catálogo real de serviços e objeções ainda em `rascunho` (seed); o PDF mostra a nota preliminar (ARS-35 testado).

---

## Lessons

Esta iteração é PASS limpo: nenhum sinal novo, nenhuma lesson nova. L-010 a L-015 (renumeradas de L-002 a L-007 na mescla com a `dev`; todas `candidate`, x1, uma feature só) permanecem candidatas: a promoção exige corroboração em 2 features distintas (`promote_threshold`), e forçar a promoção feriria a regra do `lessons.py`. As L-010..L-013 estão fechadas na prática (gaps corrigidos e reverificados), sem ação adicional.

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| ARS-06, ARS-07, ARS-08, ARS-09, ARS-11 | Needs Fix | ✅ Verified (limites literais, corte em palavra, N4*/N5 mortos) |
| ARS-27, ARS-37, ARS-19, ARS-35 | Verified | ✅ Verified (reconfirmados) |
| Demais | Verified | ✅ Verified |

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 46/46 ACs com evidência, conforme a spec, 0 spec-precision gaps
**Sensor**: 26/26 mutações mortas
**Gate**: 890 passed, 0 failed, 5 skipped (smokes gated)

**What works**: os 7 sobreviventes da iteração 2 morrem; teto do schema mede 3 páginas; M15 e M20 mortos; status composto e duração exata fixados; evidência sem segredo; PNGs do pior caso e do caso real completos.

**Issues found**: 2 gaps informativos, nenhum bloqueante.

**Next steps**: abrir o PR para `dev` quando o dono pedir; opcionalmente uma execução real do LLM sob os limites novos.

---

## validate_state.py

```
$ python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py arsenal-comercial --root .

validate_state: 0 error(s) across [arsenal-comercial]
exit 0
```

Nota: o validador lê as linhas de resultado de todo o arquivo; os rótulos das seções históricas foram renomeados para `Resultado (histórico)` para que a heurística enxergue só o veredito atual. Conteúdo histórico intocado.

---

# Iteração 2 (histórico, commit 0e79ea4 → relatório c5e71ea)

## Relatório da iteração 2

**Date**: 2026-11-24
**Spec**: `.specs/features/arsenal-comercial/spec.md`
**Iteração**: 2 de no máximo 3 (a 1 está preservada no fim deste arquivo)
**Diff range**: total `origin/dev..HEAD`; fixes F2–F6 `85662bd..HEAD` (HEAD `0e79ea4` ao iniciar a verificação)
**Verifier**: independent sub-agent (author ≠ verifier)
**Verdict**: ❌ **FAIL** (iteração 2). Os 5 gaps da iteração 1 estão fechados com evidência própria (ARS-27/37 no teto em 3 páginas, M15 e M20 mortos, ARS-19 e ARS-35 precisos, evidência versionada). A F6 abriu um gap novo: os testes de limite passaram a importar `ARSENAL_LIMITS` e o sensor encontrou 6 mutantes de limite sobreviventes, além de 1 de truncamento (pré-existente). 46/46 ACs com evidência; ARS-06, ARS-07, ARS-08, ARS-09 e ARS-11 ficam com resultado ⚠️ por assertarem o limite numérico da spec só via constante do código.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T27, F1 | ✅ Done | verificados na iteração 1 |
| F2 (status composto, `095c477`) | ✅ Done | M15 morto por mim (ver sensor) |
| F3 (pipeline com bullets vazio, `364d1cc`) | ✅ Done | M20 morto por mim |
| F4 (duração exata, `b65d25a`) | ✅ Done | ms exato com fake timers |
| F5 (evidência versionada, `5e18337`) | ✅ Done | 3 arquivos sem segredo |
| F6 (limites novos, `0e79ea4`) | ⚠️ Partial | 3 páginas no teto OK; testes de limite viraram tautológicos (gap 1) |

---

## Gate Check

- **Rodei**: `npm run lint` (exit 0, 3 warnings pré-existentes `no-page-custom-font` em `src/app/layout.tsx`), `npm run typecheck` (exit 0), `npm run test` (exit 0)
- **Resultado**: 77 arquivos passed, 3 skipped (80); **889 passed, 5 skipped (894)**
- **Antes da feature**: 768 passed / 1 skipped; **delta**: +121 testes; +5 desde a iteração 1 (884): 3 de `composeCatalogStatus`, 1 de bullets vazio, 1 de teto em 3 páginas; o teste de duração foi reescrito, não somado
- **Skipped (5)**: smokes gated por env (`RUN_ARSENAL_SAMPLE` 2, `RUN_ARSENAL_E2E` 2, `RUN_SMOKE_E2E` 1)
- **Failures**: none. `npm run build` não repetido (lint+typecheck+test verdes)

---

## Spec-Anchored Acceptance Criteria (só o que mudou desde a iteração 1; o restante segue na seção histórica, regressão rodada abaixo)

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-27 diagnóstico intacto + exatamente 3 páginas | no teto do schema o Arsenal ocupa 3 páginas | `src/lib/report/report-generator.test.ts:564` `expect(countPdfPages(withMaxArsenal.pdf)).toBe(basePages + 3)` com `makeMaxArsenal()` (`src/lib/agents/commercial-fixture.ts:13`, todos os campos em `ARSENAL_LIMITS`, 5/6/10 itens, todas as dimensões). **Rodei eu**: `base.pdf` 3 páginas, `worst.pdf` 6 = 3 + 3 (`swift scripts/pdf-to-png.swift` imprime `pages=3` e `pages=6`) | ✅ PASS |
| ARS-37 `%PDF` e diagnóstico + 3 | idem | `report-generator.test.ts:564` `expect(withMaxArsenal.pdf.subarray(0, 4).toString("latin1")).toBe("%PDF")` + o `toBe(basePages + 3)` acima; teste típico antigo `:541` mantido | ✅ PASS |
| ARS-19 loga `arsenal` com ms | duração medida | `src/lib/service/analysis-service.test.ts:691` fake timers, o mock avança 2500 ms, `expect(logEvent).toHaveBeenCalledWith("lead-1", "arsenal", undefined, 2500)` (N3, duração `0`, morto) | ✅ PASS (gap de precisão fechado) |
| ARS-19 / edge case `bullets` vazio | agente roda e Arsenal persiste | `analysis-service.test.ts:723` `expect(commercial).toHaveBeenCalledWith({ payload, analysis, insights: emptyInsights })` e `upsert` com `arsenal` e `status: "analisado"` (M20 morto) | ✅ PASS |
| ARS-35 status composto | `rascunho` se qualquer arquivo em rascunho; `aprovado` só se ambos | `src/lib/comercial/catalog.test.ts:61,65,69` `composeCatalogStatus("rascunho","aprovado")`→`rascunho`, `("aprovado","rascunho")`→`rascunho`, `("aprovado","aprovado")`→`aprovado`; regra agora escrita na AC (`spec.md:130`); `catalog.ts:74` (M15 e N6 mortos) | ✅ PASS (gap de precisão fechado) |
| ARS-06 pontos-chave | `titulo` ≤60, `texto` ≤200 | `src/lib/agents/commercial-types.test.ts:310-320` assere `ARSENAL_LIMITS.pontosChave.texto`, constante do próprio código; N4a (60→70), N4b (200→300) e N4i (60→61) **sobrevivem** à suíte inteira | ⚠️ Spec-precision gap (limite numérico da spec não assertado) |
| ARS-07 objeções | `objecao_provavel` ≤140, `contorno` ≤220, `apoio` ≤120 | `commercial-types.test.ts:355-375` via `ARSENAL_LIMITS`; N4c (140→200) **sobrevive**; N4d (contorno) e N4e (apoio) morrem só pelo teste de páginas | ⚠️ Spec-precision gap |
| ARS-08 serviço | `justificativa` ≤300 | `commercial-types.test.ts:379` via `ARSENAL_LIMITS`; N4f (300→500) **sobrevive** | ⚠️ Spec-precision gap |
| ARS-09 perguntas | `texto` ≤160, `objetivo` ≤120 | `commercial-types.test.ts:387,395` via `ARSENAL_LIMITS`; N4h (objetivo 120→160) **sobrevive**; N4g (texto) morre só pelo teste de páginas | ⚠️ Spec-precision gap |
| ARS-11 truncar na última palavra | termina em `…`, corta em palavra | `commercial-types.test.ts:303,330` assere `length <= max`, `endsWith("…")` e `not.toMatch(/\s…$/)`; a tabela por campo agora usa `"a".repeat(max + 1)` (sem espaços), então não exercita palavra; N5 (corta no meio da palavra) **sobrevive** | ⚠️ Spec-precision gap (a asserção de "última palavra" não existe; já era assim na iteração 1) |
| ARS-43 migration | 2× exit 0, coluna, insert `arsenal_failed` | `evidence/migration-check.txt`: coluna `arsenal jsonb`, constraint com `'arsenal'` e `'arsenal_failed'` (lido por mim) | ✅ PASS |
| ARS-45 agente real | schema válido, PDF com Arsenal | `evidence/real-arsenal.json` (5/6/10, `qualidade-mestres`) existe; ele é a saída crua da T26 com os limites antigos, então o schema novo trunca justificativa e contornos (os PNGs mostram `…`). Não rodei o LLM (proibido); a saída real **não foi regerada com o prompt e limites da F6** | ✅ PASS com ressalva (gap 3) |
| ARS-46 download admin | 200, `application/pdf`, `attachment` | `evidence/admin-headers.txt`: `HTTP/1.1 200 OK`, `content-type: application/pdf`, `content-disposition: attachment; filename="diagnostico-ana-teste.pdf"` | ✅ PASS |
| ARS-01..05, 10, 12..18, 20..26, 28..34, 36, 38..42, 44 | ver iteração 1 | testes e linhas da iteração 1 inalterados; `npm run test` 889 passed; mutantes M1, M4, M7, M8, M9, M13, M14, M19, M21, M24 re-mortos | ✅ PASS (sem regressão) |

**Status**: 46/46 ACs com evidência; 41 PASS conforme a spec, 5 ACs (ARS-06..09, ARS-11) ⚠️ por precisão do teste, não por falha de comportamento.

---

## Verificação de regressão da F6

- Schema: `ARSENAL_LIMITS` em `src/lib/agents/commercial-types.ts:8-24` bate com a spec (`spec.md` linhas das ACs ARS-06..09: 60/200, 140/220/120, 300, 160/120). Conferi um a um.
- Prompt: `src/lib/agents/commercial.ts:340-343` interpola `ARSENAL_LIMITS` (sem número fixo) e ganhou a linha "Escreva texto enxuto…". `commercial.test.ts` passa.
- Truncamento na última palavra: implementação intacta (`commercial-types.ts:25-29`); teste de palavra em `:303` mantido, mas só checa tamanho/sufixo (N5).
- Testes de limite **enfraquecidos**: antes tinham 70/300/200/400/250/500/240/160 como literais; agora importam a constante. Resultado medido: mutar a constante para outro valor é invisível para a suíte em 5 de 8 campos (título, texto do ponto, objeção provável, justificativa, objetivo) (gap 1).
- Teste do teto não é vazio: N4d, N4e e N4g (limites antigos de contorno, apoio, texto da pergunta) matam pelo teste de páginas; porém `texto` do ponto 300, `justificativa` 500 e `objetivo` 160 **cabem** em 3 páginas, logo o teste de páginas sozinho não protege os números da spec.

---

## Discrimination Sensor

Scratch: `git worktree add --detach <scratchpad>/mut HEAD` (`0e79ea4`) com `node_modules` por symlink; mutação aplicada, testes rodados, arquivo restaurado a cada passo; worktree removido com `--force` + `prune`. **Baseline** `git status --porcelain` da árvore real: vazio antes e depois (`ISOLATION_OK`). Nenhum `git stash`.

| # | File:line | Mutation | Tests | Killed? |
| - | --------- | -------- | ----- | ------- |
| N1 = M15 | `src/lib/comercial/catalog.ts:78` | `||` → `&&` no status composto | comercial+report+agents | ✅ Killed (2 testes) |
| N2 = M20 | `src/lib/service/analysis-service.ts:128` | pula o agente com `insights.bullets` vazio | analysis-service | ✅ Killed (1 teste) |
| N3 | `analysis-service.ts:136` | duração do log `arsenal` fixa em `0` | analysis-service | ✅ Killed |
| N6 | `catalog.ts:79` | status composto sempre `rascunho` | comercial+report | ✅ Killed |
| N4a | `commercial-types.ts:9` | `titulo` 60 → 70 | suíte inteira (889) | ❌ **Survived** |
| N4b | `commercial-types.ts:9` | `texto` do ponto 200 → 300 | suíte inteira | ❌ **Survived** |
| N4c | `commercial-types.ts:10` | `objecaoProvavel` 140 → 200 | suíte inteira | ❌ **Survived** |
| N4d | `commercial-types.ts:10` | `contorno` 220 → 400 | agents+report | ✅ Killed (teste de 3 páginas) |
| N4e | `commercial-types.ts:10` | `apoio` 120 → 250 | agents+report | ✅ Killed (teste de 3 páginas) |
| N4f | `commercial-types.ts:11` | `justificativa` 300 → 500 | suíte inteira | ❌ **Survived** |
| N4g | `commercial-types.ts:13` | `texto` da pergunta 160 → 240 | agents+report | ✅ Killed (teste de 3 páginas) |
| N4h | `commercial-types.ts:14` | `objetivo` 120 → 160 | suíte inteira | ❌ **Survived** |
| N4i | `commercial-types.ts:9` | `titulo` 60 → 61 | suíte inteira | ❌ **Survived** |
| N5 | `commercial-types.ts:25-29` | truncamento sem corte em fronteira de palavra | suíte inteira | ❌ **Survived** |
| M1 | `commercial-types.ts:51` | `z.enum(SERVICE_IDS)` → `z.string()` | agents | ✅ Killed |
| M4 | `analysis-service.ts:145` | falha do agente relança | analysis-service | ✅ Killed (2) |
| M14 | `analysis-service.ts:145` | step de falha `arsenal` em vez de `arsenal_failed` | analysis-service | ✅ Killed |
| M7 | `src/lib/report/arsenal-pages.ts:307` | só 2 páginas | report | ✅ Killed (13) |
| M21 | `src/lib/report/report-generator.ts:603` | só 2 das 3 páginas anexadas | report | ✅ Killed (6) |
| M8 | `arsenal-pages.ts:212` | nota preliminar invertida | report | ✅ Killed (2) |
| M13 | `src/lib/report/build-pdf-input.ts:33` | chave `arsenal: undefined` | report+service | ✅ Killed (8) |
| M9 | `src/lib/service/admin-service.ts:182` | download ignora o Arsenal | admin-service | ✅ Killed (2) |
| M19 | `admin-service.ts:182` | Arsenal persistido sem validar | admin-service | ✅ Killed |
| M24 | `commercial-types.ts:13` | `total: 10` → `9` | agents+report | ✅ Killed (8) |

Os 7 sobreviventes (N4a, N4b, N4c, N4f, N4h, N4i, N5) foram confirmados contra a suíte inteira (`npm run test` equivalente, 889 passed sob mutação). M5, M5b e M6 da iteração 1 não foram repetidos (código não tocado por F2–F6).

**Sensor depth**: P0-expandido (24 mutantes injetados: 14 nos pontos tocados por F2–F6 e 10 de amostra antiga)
**Resultado (histórico)**: 17/24 killed, **7 survived** (6 no limite numérico dos textos, 1 no truncamento) — ❌ FAIL

---

## Code Quality

| Check | Status |
| --- | --- |
| Minimum code / sem abstração de uso único | ✅ `composeCatalogStatus` é função pura mínima para ser testável; `makeMaxArsenal` é fixture de teste |
| Surgical changes | ✅ F2–F6 tocam só catálogo, limites, prompt, fixtures e testes |
| Zod `.strict()`, erros tipados, sem segredos | ✅ inalterado |
| Evidência versionada sem segredo | ✅ `grep -iE "secret\|token\|apikey\|password\|bearer\|eyJ\|sk-"` em `evidence/*.txt,json` = 0; `admin-headers.txt` sem `authorization` nem cookie |
| Testes de limite não enfraquecidos | ❌ literais trocados por `ARSENAL_LIMITS` (gap 1) |
| Docs em sincronia | ✅ spec, design e smoke-test atualizados para os limites novos |
| Contagem de testes | ✅ 884 → 889, nenhum skip novo |

---

## Visual Evidence

- `evidence/worst-page-05.png`: pior caso, 5 pontos (título e texto no limite) + `02 Serviço ideal` com justificativa, 9 dimensões atacadas, 2 complementares e a nota preliminar; sobra ~25% da página, nada cortado
- `evidence/worst-page-06.png`: 6 objeções completas, cada uma com `OBJEÇÃO PROVÁVEL`, `CONTORNO` e `APOIO NO DIAGNÓSTICO`; cabe com folga embaixo
- `evidence/worst-page-07.png`: 10 perguntas, chips ABERTA/FECHADA e SITUAÇÃO/PROBLEMA/IMPLICAÇÃO/NECESSIDADE inteiros, `Objetivo:` em cada uma; cabe
- `evidence/real-page-05..07.png`: 5 pontos, serviço `Qualidade e Dados Mestres` com justificativa terminando em `…`, 6 objeções com contornos cortados em `…` no meio da ideia, 10 perguntas; mesmo cabeçalho confidencial, tokens e rodapé do diagnóstico
- Reproduzi o pior caso por conta própria no scratch: `base.pdf` com 3 páginas, `worst.pdf` com 6; rodapé "Página n de 7" nos PNGs versionados (4 do diagnóstico + 3). As duas contagens são consistentes com +3
- Observação: o truncamento do schema novo corta contornos reais no meio da frase (`…`); é o comportamento aprovado (ARS-11), mas o texto real da T26 não foi regerado sob o novo prompt "texto enxuto"

---

## Ranked Gaps (viram fix tasks; iteração 2 → re-verificar na 3)

1. **Major, ARS-06..09 (regressão da F6):** testes de limite importam `ARSENAL_LIMITS` e deixaram de afirmar os números da spec. N4a, N4b, N4c, N4f, N4h e N4i sobrevivem à suíte inteira. Fix: em `commercial-types.test.ts` assertar literais da spec (60, 200, 140, 220, 120, 300, 160, 120) para cada campo (um teste que aceita exatamente `max` e trunca `max + 1`), independentes de `ARSENAL_LIMITS`; ou um teste de snapshot `expect(ARSENAL_LIMITS).toEqual({...})`. Done when: N4a, N4b, N4c, N4f, N4h, N4i morrem.
2. **Minor, ARS-11 / N5:** nenhuma asserção de truncamento em fronteira de palavra. A tabela por campo usa `"a".repeat(max+1)`. Fix: usar texto multi-palavra por campo e assertar que o resultado sem `…` é prefixo terminando em palavra inteira (por exemplo, `longText.startsWith(value.slice(0, -1))` e o próximo caractere em `longText` é espaço). Done when: N5 morre.
3. **Informativo, ARS-45:** `evidence/real-arsenal.json` é saída do agente real sob os limites antigos; o prompt e os limites da F6 não foram exercitados com LLM real (fora do escopo da verificação, sem LLM). Sugestão ao dono: uma execução real quando houver orçamento, para medir quanto o modelo respeita os limites novos sem truncar.

---

## Fix Plans

### Fix 7: limites assertados como literais (gap 1)
- **Where**: `src/lib/agents/commercial-types.test.ts`
- **Verify**: `npx vitest run src/lib/agents/commercial-types.test.ts`; reaplicar N4a, N4b, N4c, N4f, N4h, N4i em scratch
- **Done when**: os 6 mutantes morrem; teste de 3 páginas segue passando
- **Priority**: Major

### Fix 8: truncamento em palavra inteira (gap 2)
- **Where**: `src/lib/agents/commercial-types.test.ts` (tabela de ARS-11)
- **Done when**: N5 morre
- **Priority**: Minor

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| ARS-27, ARS-37 | Needs Fix | ✅ Verified (3 páginas no teto, medido por mim) |
| ARS-19, ARS-35 | Verified (precision gap) | ✅ Verified (gaps fechados) |
| ARS-06, ARS-07, ARS-08, ARS-09, ARS-11 | Verified | ❌ Needs Fix (testes não assertam o limite numérico da spec; mutantes N4*, N5) |
| Demais | Verified | ✅ Verified |

---

## Summary

**Overall**: ❌ Not Ready (2 fix tasks de teste, nenhum defeito de comportamento do produto)

**Spec-anchored check**: 46/46 ACs com evidência; 5 ⚠️ spec-precision (ARS-06..09, ARS-11)
**Sensor**: 17/24 mutações mortas, 7 sobreviveram (N4a, N4b, N4c, N4f, N4h, N4i, N5)
**Gate**: 889 passed, 0 failed, 5 skipped (smokes gated)

**What works**: os 5 gaps da iteração 1 fechados e confirmados por mim (teto do schema em exatamente 3 páginas, M15, M20, duração exata, regra do status composto na spec, evidência versionada sem segredo); PNGs do pior caso e do caso real legíveis e completos; sem regressão nos mutantes antigos amostrados.

**Issues found**: ver Ranked Gaps (1 Major, 1 Minor, 1 Informativo).

**Next steps**: Fix 7 e Fix 8 (só testes), depois re-dispatch do Verifier (iteração 3 de no máximo 3).

---

## validate_state.py

```
$ python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py arsenal-comercial --root .
  ERROR arsenal-comercial: validation.md verdict is FAIL - route the ranked gaps to fix tasks, then re-verify (feature is not done)

validate_state: 1 error(s) across [arsenal-comercial]
exit 1
```

Esperado para veredito FAIL: o relatório é reconhecido como real; a feature só fecha depois de Fix 7 e Fix 8 e da iteração 3.

---

# Iteração 1 (histórico, commit 85662bd)

## Relatório da iteração 1

**Date**: 2026-11-24
**Spec**: `.specs/features/arsenal-comercial/spec.md`
**Diff range**: `origin/dev..HEAD` (38 commits, 53 files, HEAD `599c214` ao iniciar a verificação)
**Verifier**: independent sub-agent (author ≠ verifier)
**Verdict (iteração 1)**: ❌ **FAIL** (ver Ranked gaps: 1 defeito de spec ARS-27/ARS-37 e 2 mutantes sobreviventes). Nenhum gate quebrado; 44 de 46 ACs com evidência e resultado conforme a spec, 2 com falha no limite do schema.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T27 | ✅ Done | Todos `[x]` em `tasks.md`; commits atômicos em `git log origin/dev..HEAD` |
| F1 (chips SPIN) | ✅ Done | `2b7f368`, coberto por `arsenal-pages.test.tsx:340` |
| Test-report | ✅ Done | `test-report.md` (re-conferido abaixo, não confiado às cegas) |

---

## Gate Check

- **Comandos rodados por mim**: `npm run lint`, `npm run typecheck`, `npm run test`
- **lint**: exit 0 (3 warnings pré-existentes `@next/next/no-page-custom-font` em `src/app/layout.tsx:24,28,32`)
- **typecheck**: exit 0
- **test**: exit 0; **77 arquivos passed, 3 skipped (80); 884 testes passed, 5 skipped (889)**
- **Test count before feature**: 768 passed / 1 skipped (baseline do `spec.md`, Success Criteria); **after**: 884 passed / 5 skipped; **Delta**: +116 testes
- **Skipped (5)**, todos smokes gated por env, justificados: `arsenal-sample.smoke.test.ts` (2, `RUN_ARSENAL_SAMPLE`), `arsenal-smoke-flow.test.ts` (2, `RUN_ARSENAL_E2E`), `smoke-e2e-flow.test.ts` (1, `RUN_SMOKE_E2E`)
- **Failures**: none
- `npm run build` não foi repetido por mim (o test-report registra exit 0; typecheck+lint+test repetidos e verdes)

---

## Spec-Anchored Acceptance Criteria

Âncora `file:line` aponta o `it(...)`; a expressão é a asserção que li no arquivo.

### P1: Catálogo e grupos de objeção

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-01 carrega `servicos.json` com Zod estrito | `id` `^[a-z0-9-]+$`, `nome`, `resumo`, `dimensoes` não vazio em `DIMENSION_IDS`, `quando_indicar` | `src/lib/comercial/catalog.test.ts:113` rejeita serviço sem campo e com `dimensoes: []`; `:87` rejeita chave desconhecida | ✅ PASS |
| ARS-02 id duplicado / dimensão fora | issue nomeando o valor | `catalog.test.ts:59` `id duplicado: governanca`; `:66` `dimensão desconhecida: d99` | ✅ PASS (M16 morto) |
| ARS-03 `objecoes.json` | `id`, `nome`, `descricao`; duplicado rejeitado | `catalog.test.ts:80` `id duplicado: preco`; `:132` sem `nome`/`descricao` | ✅ PASS |
| ARS-04 seed | `status` `rascunho`, 7 e 6 ids na ordem | `catalog.test.ts:45` `expect(SERVICE_IDS).toEqual(EXPECTED_SERVICE_IDS)`; `:49` idem grupos; `:53` `expect(COMMERCIAL_CATALOG.status).toBe("rascunho")` | ✅ PASS |
| ARS-05 `SERVICE_IDS`, `getService`, `getObjectionGroup` | entrada ou `undefined` | `catalog.test.ts:150` | ✅ PASS |

### P1: Agente comercial

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-06 pontos-chave 3 a 5, limites 70/300, `dimensao_ids` | 2 e 6 rejeitam; 3 e 5 aceitam | `src/lib/agents/commercial-types.test.ts:25,35,50,60` | ✅ PASS |
| ARS-07 objeções 3 a 6, 1 por grupo | grupo repetido rejeita | `commercial-types.test.ts:72,82,101,116`; `:129` `grupo repetido: preco` | ✅ PASS |
| ARS-08 serviço recomendado | `servico_id` do catálogo; ≤2 complementares distintos ≠ principal | `commercial-types.test.ts:145` (M1 morto), `:152,163,174` | ✅ PASS |
| ARS-09 exatamente 10 perguntas | 9 e 11 rejeitam; enums | `commercial-types.test.ts:190,202` | ✅ PASS |
| ARS-10 mix | issue com a regra e a contagem | `:221` `"mínimo de 4 perguntas abertas (recebido 3)"`; `:231` fechadas `(recebido 2)`; `:241` `"no máximo 1 pergunta de 'situacao' (recebido 2)"`; `:253` problema `(recebido 1)`; `:264` implicação; `:277` necessidade (M2, M3, M24 mortos) | ✅ PASS |
| ARS-11 truncar na última palavra com "…" | ≤ limite e termina em `…` | `commercial-types.test.ts:303,330` tabela de 8 campos (M22 morto) | ✅ PASS |
| ARS-12 `buildCommercialSignals` | `menorNivel` com empates, `cLevel` case-insensitive, `cLevel` falso com cargo vazio | `commercial-signals.test.ts:34` `expect(signals.menorNivel).toEqual(["d02","d03"])`; `:49` (M10 morto); `:61`; `:73` | ✅ PASS |
| ARS-13 prompt com skill, catálogo, sinais, respostas, análise, insights | ids, nomes, resumos, dimensões | `src/lib/agents/commercial.test.ts:108,135` | ✅ PASS |
| ARS-14 blocos de dados, `sanitizeUntrusted`, guardrail | 4 sentenças do system prompt; sanitização | `commercial.test.ts:186` (M23 morto), `:157` (M12 morto) | ✅ PASS |
| ARS-15 instruções C-level/desequilíbrio só com sinal | presentes só ativo | `commercial.test.ts:214` (M11 e M18 mortos) | ✅ PASS |
| ARS-16 devolve `CommercialArsenal` | objeto igual | `commercial.test.ts:95` | ✅ PASS |
| ARS-17 3 tentativas, `CommercialAgentError`, issues no retry | 3 chamadas, feedback `ATENÇÃO` na 2ª | `commercial.test.ts:246,262` | ✅ PASS |
| ARS-18 skill ilegível sem LLM | `CommercialAgentError`, 0 chamadas | `commercial.test.ts:273`; `commercial-skill.test.ts:24` | ✅ PASS |

### P1: Pipeline, persistência, falha isolada

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-19 chama o agente e loga `arsenal` com ms | `commercial({payload, analysis, insights})`; log entre writer e pdf | `src/lib/service/analysis-service.test.ts:691` `expect(commercial).toHaveBeenCalledWith({ payload, analysis, insights })`, `expect(logEvent).toHaveBeenCalledWith("lead-1","arsenal",undefined,expect.any(Number))` | ⚠️ Spec-precision gap: a duração só é checada como `any(Number)`, não como ms medidos |
| ARS-20 mesmo `upsert` e PDF | `upsert` exato com `arsenal`, `status: "analisado"` | `analysis-service.test.ts:714` `toHaveBeenCalledWith({leadId,research,analysis,insights,sources,status:"analisado",arsenal})` (M5b morto) | ✅ PASS |
| ARS-21 falha isolada | `arsenal_failed` com mensagem, `arsenal: null`, `analisado`, PDF sem Arsenal, e-mail, ack sem requeue | `analysis-service.test.ts:747` (M4 e M14 mortos) | ✅ PASS |
| ARS-22 reprocesso sempre grava a chave | valor, `null`, novo valor | `analysis-service.test.ts:799,860`; `src/lib/repository/market-insights-repo.test.ts:51` (M5 morto) | ✅ PASS |
| ARS-23 pipeline falho não chama o agente | `commercial` 0 chamadas; fallback sem Arsenal | `analysis-service.test.ts:830` | ✅ PASS |
| ARS-24 migration re-executável | coluna `arsenal jsonb`, steps novos | `supabase/migrations/0019_market_insights_arsenal.sql:1-16` (`add column if not exists`, `drop constraint if exists`); **conferi o banco local**: `data_type=jsonb` e constraint com `'arsenal','arsenal_failed'` | ✅ PASS |
| ARS-25 repo | select, upsert, tipo | `market-insights-repo.test.ts:79,137,232` | ✅ PASS |
| ARS-26 rótulos do admin | `Arsenal comercial (LLM)`, `Falha no Arsenal comercial` tom de erro | `src/app/admin/components.test.tsx:8,16` (M17 morto) | ✅ PASS |

### P1: Arsenal no PDF

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-27 diagnóstico intacto + exatamente 3 páginas | `[...base, arsenal-1..3]` | `src/lib/report/report-generator.test.ts:496` `expect(withArsenal).toHaveLength(5)` + chaves e textos do prefixo iguais (M7 e M21 mortos) | ❌ GAP no limite do schema: com conteúdo no máximo permitido pelo schema o PDF renderiza 5 páginas de Arsenal (ver gap 1) |
| ARS-28 sem Arsenal igual ao atual | 2 páginas, 3 com analysis ou insights | `report-generator.test.ts:484` `toHaveLength(2)` / `toHaveLength(3)`; `build-pdf-input.test.ts:48` sem chave (M13 morto) | ✅ PASS |
| ARS-29 running head e rodapé | texto confidencial + rodapé nas 3 páginas | `src/lib/report/arsenal-pages.test.tsx:388` | ✅ PASS |
| ARS-30 seções 01 a 04 em ordem | ordem no PDF inteiro | `arsenal-pages.test.tsx:401` | ✅ PASS |
| ARS-31 pontos com título, texto e dimensões | nomes curtos | `arsenal-pages.test.tsx:130,155` | ✅ PASS |
| ARS-32 serviço | nome do catálogo, justificativa, dimensões, complementares | `arsenal-pages.test.tsx:130,181` | ✅ PASS |
| ARS-33 objeções por grupo | nome do grupo, 3 rótulos | `arsenal-pages.test.tsx:205,223,233,247` | ✅ PASS |
| ARS-34 perguntas | 01 a 10, chips, etapa, objetivo | `arsenal-pages.test.tsx:268,301,314,324,340` | ✅ PASS |
| ARS-35 nota de catálogo | presente em `rascunho`, ausente em `aprovado` | `arsenal-pages.test.tsx:164,170` (M8 morto) | ⚠️ Spec-precision gap: o status do catálogo composto (dois arquivos) não está definido na spec e o caso misto não é testado (M15 sobreviveu, gap 2) |
| ARS-36 só tokens `COLORS` e Inter/Poppins | nenhuma cor/fonte fora | `arsenal-pages.test.tsx:195,258,336`; `report-primitives.test.ts:5` | ✅ PASS |
| ARS-37 `%PDF`, páginas = diagnóstico + 3 | contagem | `report-generator.test.ts:541` `expect(countPdfPages(withArsenal.pdf)).toBe(basePages + 3)`; `:551` | ❌ GAP no limite do schema (mesmo defeito do ARS-27; `/tmp/arsenal-fix/worst.pdf` tem 9 páginas = 4 + 5, reproduzido por mim com `npm run pdf:png`) |

### P1: Download e confidencialidade

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| ARS-38 download passa o Arsenal válido | `generatePdf` recebe o Arsenal | `src/lib/service/admin-service.test.ts:632` (M9 morto) | ✅ PASS |
| ARS-39 `null`/inválido sem Arsenal, sem erro | PDF sem a chave, resolve | `admin-service.test.ts:652,672,691` (M19 morto) | ✅ PASS |
| ARS-40 input igual no worker e no download | mesmo builder | `src/lib/report/build-pdf-input.test.ts:48,76,93,104`; `admin-service.test.ts:718` | ✅ PASS |
| ARS-41 DTO sem `arsenal` nem texto | chave e textos ausentes, gerente e público | `src/lib/service/portal-service.test.ts:719,734,752` `expect(Object.keys(dto)).not.toContain("arsenal")` + `JSON.stringify` sem justificativa/contorno/pergunta (M6 morto) | ✅ PASS |
| ARS-42 sem rota nova | nenhum arquivo/menção fora do worker | `src/lib/comercial/no-public-arsenal.test.ts:28,34,38`; rota existente do PDF mantém 401 sem chave (`src/app/api/admin/portal/[leadId]/report-pdf/route.test.ts`) | ✅ PASS |

### P2: Verificação local

| Criterion | Spec-defined outcome | Evidência | Result |
| --- | --- | --- | --- |
| ARS-43 migration 2× exit 0, coluna, insert `arsenal_failed` | | Conferi o estado do banco local (coluna `jsonb`, constraint com os 2 steps); as 2 aplicações e o insert estão no `test-report.md` seção 1.4 | ✅ PASS (re-aplicação não repetida por mim para não alterar o banco; o SQL é idempotente por inspeção, `0019_...sql:5-16`) |
| ARS-44 `pdf:arsenal-sample` e `pdf:png` | | `package.json` scripts; `npm run pdf:png -- <pdf>` rodado por mim: `pages=7` | ✅ PASS |
| ARS-45 agente real ≤2 execuções, schema válido, PDF com Arsenal | | `/tmp/arsenal-evidence/real-arsenal.json` existe: 5 pontos, 6 objeções, 10 perguntas (6 abertas/4 fechadas; 1 situação/3 problema/3 implicação/3 necessidade), serviço `qualidade-mestres`, respeita as regras do schema; PNGs `evidence/real-page-05..07.png` | ✅ PASS (não rodei o LLM) |
| ARS-46 download pelo admin tem as páginas do Arsenal | | `/tmp/arsenal-postfix/admin-headers.txt`: `200`, `content-type: application/pdf`, `attachment`; `admin-download.pdf` começa com `%PDF-` e `pages=7` (rodei o conversor) | ✅ PASS |

**Edge cases**: ver seção abaixo.

**Status**: ⚠️ 44/46 ACs com resultado conforme a spec; ARS-27 e ARS-37 ❌ no limite do schema; 2 spec-precision gaps (ARS-19, ARS-35).

---

## Edge Cases

- [x] `servico_id` fora do catálogo rejeitado e retry com issue: `commercial-types.test.ts:145`, `commercial.test.ts:246`
- [x] Arsenal persistido com serviço removido do catálogo gera PDF sem Arsenal: `admin-service.test.ts:691`
- [~] `insights.bullets` vazio: o agente roda e imprime "(sem insights)" (`commercial.test.ts:290`), mas **nenhum teste no pipeline** garante que `processNext` ainda chama o agente (M20 sobreviveu, gap 3)
- [x] Sem `empresa.nome` usa "não informada": `src/lib/agents/commercial.ts:318`
- [x] `cargo` vazio, `cLevel` falso: `commercial-signals.test.ts:61`, `commercial.test.ts:315`

---

## Discrimination Sensor

Scratch: `git worktree add --detach <scratchpad>/mut HEAD` com `node_modules` por symlink; mutação aplicada, testes alvo rodados, arquivo restaurado a cada passo; worktree removido com `git worktree remove --force` + `prune`. **Baseline** `git status --porcelain` da árvore real: vazio antes e depois (`ISOLATION_OK`). Nenhum `git stash`.

| # | File:line | Mutation | Tests run | Killed? |
| - | --------- | -------- | --------- | ------- |
| M1 | `src/lib/agents/commercial-types.ts:51` | `z.enum(SERVICE_IDS)` → `z.string()` (enum do catálogo) | commercial-types | ✅ Killed (`rejeita serviço fora do catálogo`) |
| M2 | `commercial-types.ts:16` | `minAbertas: 4` → `3` | commercial-types | ✅ Killed |
| M3 | `commercial-types.ts` (regra problema) | `if (problema < min)` → `if (false)` | commercial-types | ✅ Killed |
| M4 | `src/lib/service/analysis-service.ts:146` | falha do agente relança (`throw err`) em vez de `return null` | analysis-service | ✅ Killed (2 testes) |
| M5 | `src/lib/repository/market-insights-repo.ts:58` | `arsenal: params.arsenal ?? null` → `?? undefined` | repo + analysis-service | ✅ Killed |
| M5b | `analysis-service.ts:279` | remove `arsenal` do `upsert` (reprocesso não sobrescreve) | analysis-service | ✅ Killed (5 testes) |
| M6 | `src/lib/service/portal-service.ts:199` | adiciona `arsenal` ao DTO do portal | portal-service | ✅ Killed (3 testes) |
| M7 | `src/lib/report/arsenal-pages.ts:307` | `buildArsenalPages` devolve só 2 páginas | `src/lib/report` | ✅ Killed (12 testes) |
| M8 | `arsenal-pages.ts:212` | `status === "rascunho"` → `!==` (nota preliminar) | `src/lib/report` | ✅ Killed |
| M9 | `src/lib/service/admin-service.ts:182` | download ignora o Arsenal (`arsenal: undefined`) | admin-service | ✅ Killed |
| M10 | `src/lib/agents/commercial-signals.ts:20` | remove `toLowerCase()` do C-level | commercial-signals | ✅ Killed |
| M11 | `src/lib/agents/commercial.ts:301` | instrução de desequilíbrio sempre presente | commercial | ✅ Killed |
| M12 | `commercial.ts:282` | remove `sanitizeUntrusted` do texto dos insights | commercial | ✅ Killed |
| M13 | `src/lib/report/build-pdf-input.ts:33` | PDF sem Arsenal passa a carregar a chave `arsenal: undefined` | report + service | ✅ Killed (8 testes) |
| M14 | `analysis-service.ts:145` | log de falha usa o step `arsenal` em vez de `arsenal_failed` | analysis-service | ✅ Killed |
| M15 | `src/lib/comercial/catalog.ts:94` | status composto `\|\|` → `&&` (um arquivo aprovado e outro rascunho vira "rascunho" só se ambos) | comercial, report, agents | ❌ **Survived** (245 passed) → fix task |
| M16 | `catalog.ts:41` | `if (seen.has(item.id))` → `if (false)` | comercial | ✅ Killed |
| M17 | `src/app/admin/components.tsx:93` | `arsenal_failed` fora de `LOG_ERROR_STEPS` | components | ✅ Killed |
| M18 | `commercial.ts:296` | instrução C-level nunca incluída | commercial | ✅ Killed |
| M19 | `admin-service.ts:166` | Arsenal persistido sem validar no schema | admin-service | ✅ Killed |
| M20 | `analysis-service.ts:128` | pipeline pula o agente quando `insights.bullets` é vazio | analysis-service | ❌ **Survived** (24 passed) → fix task |
| M21 | `report-generator.ts:603` | só 2 das 3 páginas anexadas | `src/lib/report` | ✅ Killed (5 testes) |
| M22 | `commercial-types.ts:28` | truncamento sem o "…" | commercial-types | ✅ Killed |
| M23 | `commercial.ts:25` | remove o guardrail "NUNCA invente cases…" do system prompt | commercial | ✅ Killed |
| M24 | `commercial-types.ts:13` | `total: 10` → `9` | agents + report + types | ✅ Killed (7 testes) |

**Sensor depth**: P0-expandido (≥5 mutações; 24 injetadas; dados do cliente/estratégia de venda e fluxo de relatório já em produção)
**Resultado (histórico)**: 22/24 killed, **2 survived** — ❌ FAIL

---

## Code Quality (diff vs AGENTS.md Definition of Done e `docs/rules/*.md`)

| Check | Status |
| --- | --- |
| Minimum code / sem abstração de uso único | ✅ `build-pdf-input.ts` unifica duas cópias antes duplicadas (AD-017); `report-primitives.ts` é extração pura (conferi: `diff` ordenado de `report-generator.ts` antigo contra `report-primitives.ts` + novo mostra só `export`, imports e a linha do Arsenal) |
| Surgical changes / sem scope creep | ✅ `screen-service.ts` só ganha o campo `arsenal` do tipo; portal e `/r` intocados |
| Matches patterns (Route → Service → Repo → DTO) | ✅ sem rota nova; serviço orquestra, repo só persiste |
| Zod `.strict()` em fronteiras | ✅ `commercial-types.ts` e `catalog.ts` estritos; `safeParse` em `admin-service.ts:166` |
| Erros tipados, sem vazar internals | ✅ `CommercialAgentError`; falha só vai ao log do admin e `console.error` |
| Segredos / env | ✅ sem `NEXT_PUBLIC_*` nem `process.env` novos (`grep` vazio nos módulos novos) |
| Prompt injection | ✅ blocos de dados + `sanitizeUntrusted` + guardrail (M12, M23 mortos) |
| Rate limit / auth em rota nova | n/a, nenhuma rota nova (ARS-42) |
| `import "server-only"` | ⚠️ Menor: módulos novos em `src/lib/agents/` não o declaram, mas os agentes existentes (`writer.ts`) também não; consistente com o padrão local, sem `process.env` secreto |
| Migration re-executável e aplicável em banco vazio | ✅ `0019_...sql` (e a constraint lista todos os steps da `0011` mais os 2 novos) |
| Docs (AGENTS.md, data-model, ADR 012) em sincronia | ✅ |
| Testes mapeiam ACs, não rasos, nenhuma exclusão/skip novo | ✅ contagem sobe de 768 para 884; nenhum teste enfraquecido |
| Guidelines documentadas seguidas | `AGENTS.md` §7/§12 e `docs/rules/{security,validation,architecture}.md` |
| Questionário/snapshot em sincronia | n/a, `docs/snapshot-maturidade-dados.json` intocado |

---

## Visual Evidence (PNGs em `evidence/`)

- `real-page-01.png`: capa do diagnóstico, mesma paleta roxo/ink, Poppins nos títulos e Inter no corpo, radar, rodapé `Página 1 de 7`
- `real-page-05.png`: running head `ARSENAL COMERCIAL · USO INTERNO · CONFIDENCIAL`; `01 Pontos-chave para a reunião` (5 pontos com título, texto, dimensões); `02 Serviço ideal` (Qualidade e Dados Mestres, justificativa, dimensões atacadas, complementares); nota `Catálogo de serviços preliminar: validar antes de ofertar`; mesmo section header e rodapé do diagnóstico
- `real-page-06.png`: `03 Contorno de objeções`, 6 grupos, cada um com `OBJEÇÃO PROVÁVEL`, `CONTORNO`, `APOIO NO DIAGNÓSTICO`; nada cortado
- `real-page-07.png`: `04 Perguntas de descoberta (SPIN)`, `01`–`10`, chips ABERTA/FECHADA e SITUAÇÃO/PROBLEMA/IMPLICAÇÃO/NECESSIDADE alinhados, `Objetivo:` após cada pergunta
- Mesmo PDF baixável: `admin-download.pdf` (200, `application/pdf`, `attachment`, 7 páginas) é o arquivo de onde saem os PNGs; mesmo `buildPdfInput` no worker e no download (ARS-40)
- Os 4 blocos aparecem completos, na ordem pedida. Limitação: evidência é do caso típico (5/6/10); o caso de teto do schema não está nos PNGs (gap 1)

---

## Ranked Gaps (viram fix tasks)

1. **Major, ARS-27/ARS-37 (BUG-01):** Arsenal com campos no máximo do schema (5 pontos de 300, 6 objeções de 400, 10 perguntas de 240, justificativa de 500) renderiza **5** páginas de Arsenal, não 3. `src/lib/report/arsenal-pages.ts` não tem redução de conteúdo; `/tmp/arsenal-fix/worst.pdf` tem 9 páginas (reproduzido). Nenhum teste cobre o teto. Fix: ou limitar o orçamento de texto/ajustar layout para que o teto do schema caiba em 3 páginas, ou emendar a spec (registrar "3 páginas com saída típica" e fixar o teto) e adicionar teste do caso de teto. Prioridade: Major (o agente real fica abaixo do teto, mas a spec diz "exatamente 3").
2. **Minor, mutante M15 / ARS-35:** `COMMERCIAL_CATALOG.status` (`src/lib/comercial/catalog.ts:94`) combina dois status, mas só o caso "ambos rascunho" é testado. Fix: teste com `servicos` rascunho e `objecoes` aprovado (e o inverso) esperando `rascunho` e, na spec, definir que qualquer arquivo em `rascunho` mantém a nota.
3. **Minor, mutante M20 / Edge case `bullets` vazio:** sem teste em `analysis-service.test.ts` de que `processNext` chama o agente comercial com `insights.bullets = []`. Fix: um teste no pipeline com `insights: { bullets: [] }` esperando `commercial` chamado 1× e `arsenal` persistido.
4. **Cosmetic, ARS-19 (spec-precision):** `analysis-service.test.ts:691` só assere `expect.any(Number)` na duração. Fix: `vi.useFakeTimers` e esperar o ms exato, ou especificar na spec que basta um inteiro ≥ 0.
5. **Informativo, ARS-43/45/46:** a evidência dessas ACs vive em `/tmp` (fora do repo) e só 4 PNGs foram versionados. Reconferi o banco local, o PDF baixado e o JSON do agente real, mas um revisor sem a máquina não consegue repetir. Sugestão: versionar `admin-headers.txt` e `real-arsenal.json` em `evidence/`.

(BUG-02, o transbordo do card "Estimativa de Impacto" do diagnóstico, é pré-existente e não regressão; confirmado pelo test-report e fora de escopo.)

---

## Fix Plans

### Fix 1: teto do schema estoura as 3 páginas (gap 1)

- **Root cause**: o schema aceita textos de até 300/400/240/500 caracteres, mas o layout das 3 páginas A4 só comporta conteúdo típico.
- **Fix task**: decidir com o dono entre reduzir limites/layout (ex.: `pontosChave.texto` e `objecoes.contorno` menores, ou tipografia por contagem) ou emendar a spec; em ambos, teste de `generateScreenerPdf` com fixture no teto esperando `basePages + 3`.
- **Where**: `src/lib/agents/commercial-types.ts` (`ARSENAL_LIMITS`) e/ou `src/lib/report/arsenal-pages.ts`; teste em `src/lib/report/report-generator.test.ts`.
- **Verify**: `npx vitest run src/lib/report`; `npm run pdf:png` do PDF do teto com `pages=` diagnóstico + 3.
- **Priority**: Major

### Fix 2: status composto do catálogo (gap 2)

- **Where**: `src/lib/comercial/catalog.test.ts` (teste do status com `vi.doMock` dos JSONs ou export de função pura de composição).
- **Done when**: M15 morre.
- **Priority**: Minor

### Fix 3: pipeline com `bullets` vazio (gap 3)

- **Where**: `src/lib/service/analysis-service.test.ts`.
- **Done when**: M20 morre.
- **Priority**: Minor

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| ARS-01..ARS-18, ARS-20..ARS-26, ARS-28..ARS-34, ARS-36, ARS-38..ARS-46 | Implementing | ✅ Verified |
| ARS-19 | Implementing | ✅ Verified (spec-precision gap, duração) |
| ARS-35 | Implementing | ✅ Verified (spec-precision gap, status composto; M15 sobrevive) |
| ARS-27, ARS-37 | Implementing | ❌ Needs Fix |

---

## Summary

**Overall**: ❌ Not Ready (3 fix tasks, 1 Major)

**Spec-anchored check**: 44/46 ACs match the spec outcome; ARS-27 e ARS-37 falham no teto do schema; 2 spec-precision gaps (ARS-19, ARS-35)
**Sensor**: 22/24 mutations killed, 2 survived (M15, M20)
**Gate**: 884 passed, 0 failed, 5 skipped (smokes gated)

**What works**: catálogo e schema com enum e mix testados e discriminantes; falha do agente isolada (M4, M14 mortos); reprocesso sobrescreve `arsenal` com `null` (M5, M5b mortos); portal e DTO sem Arsenal (M6 morto); PDF sem Arsenal idêntico ao atual (M13, M21 mortos); nota preliminar (M8 morto); download e e-mail pelo mesmo `buildPdfInput`; migration idempotente conferida no banco local; evidência visual com os 4 blocos, mesmo design system e mesmo PDF baixável.

**Issues found**: ver Ranked Gaps (1 Major, 2 Minor, 1 Cosmetic, 1 Informativo).

**Next steps**: rotear Fix 1 a 3 a um implementador, depois re-dispatch do Verifier (iteração 1 de no máximo 3).

---

## validate_state.py

```
$ python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py arsenal-comercial --root .
  ERROR arsenal-comercial: validation.md verdict is FAIL - route the ranked gaps to fix tasks, then re-verify (feature is not done)

validate_state: 1 error(s) across [arsenal-comercial]
exit 1
```

Saída esperada para um veredito FAIL: o gate reconhece o relatório como real (presente, com citações `file:line`) e recusa marcar a feature como pronta até os fix tasks serem aplicados e o Verifier re-rodar.
