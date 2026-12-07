# Validation — `agente-juiz`

**Date**: 2026-12-07
**Spec**: `.specs/features/agente-juiz/spec.md` · **Design**: `design.md` · **Tasks**: `tasks.md`
**Diff range**: `origin/dev...HEAD` (`7b26653..0907d3f`, 25 commits, 36 arquivos fora de `.specs/`)
**Verifier**: independent worker (author ≠ verifier), escopo T1–T22. T23–T25 ficaram para depois da mescla com F1/F2 e não contam como falha.

**Result**: ✅ PASS (re-verificação 1 em 2026-12-07, HEAD `42ba8a9`; a 1ª verificação sobre `ea63915` teve 2 bloqueantes, ambos corrigidos)

**Diff da re-verificação**: `ea63915..42ba8a9` (11 commits, 16 arquivos). Escopo: B1, B2, I1–I10 e os mutantes M11 e M22.

## Re-verificação 1

### Gate (completo, em `42ba8a9`)

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0 (3 warnings antigos de fonte em `layout.tsx`) |
| `npm run test` | ✅ 76 arquivos passaram, 1 pulado; **872 passed, 1 skipped** (873); antes 862 passed, delta +10, mesmo `skip` de `origin/dev` |
| `npm run build` | ✅ exit 0 |

### Achados da 1ª verificação

| ID | Estado | Evidência `file:line` |
| --- | --- | --- |
| B1 causa da falha do juiz | ✅ Corrigido | `src/lib/agents/judge.ts:192-196` mensagem `Falha ao julgar a pesquisa de mercado: <causa sanitizada ≤120>`; `src/lib/agents/orchestrator.ts:134` `console.error("[orchestrator] juiz falhou…", tentativa, err)`. Testes: `judge.test.ts:245` `rejects.toThrow(/reasoning_effort inválido/)`, `orchestrator.test.ts:513` `historico[0].erro` contém `causa verificável` |
| B2 `getJudgeSettings()` fora do job | ✅ Corrigido | `src/app/api/analysis-worker/route.ts:52-58` try/catch, `console.error` e juiz desligado; `getEnv()` volta a falhar dentro do job. Teste: `route.test.ts:178` status 200, `processNext` chamado, `orchestrator.judge` indefinido |
| I1 schema do juiz rígido | ✅ Corrigido | `src/lib/agents/types.ts:118-123` `nullish().catch(null)`; `:156,:169,:172` `slice` em problemas, queries e fontes. Testes: `types.test.ts:460,472` (ausente → `null`; 11 problemas → 10; 21 fontes → 20; 5 queries → 4) |
| I2 refação sem rastro | ✅ Corrigido | `orchestrator.ts:232-238` `console.error` e entrada no `historico` com `erro`. Teste: `orchestrator.test.ts:340` `historico` com 2 entradas, `historico[1].erro` contém `exa down` |
| I3 `review` opcional | ✅ Registrado | comentário `why` em `orchestrator.ts:321-322` e desvio no `design.md`; sem mudança de comportamento |
| I4 `research_review` sem validação | ✅ Corrigido | `analysis-service.ts:275-289` `safeParse`, `console.error` e upsert sem a chave se inválido. Teste novo: `analysis-service.review.test.ts:46` `not.toHaveProperty("researchReview")`, relatório enviado e `ack "analisado"` |
| I5 testes fracos | ✅ Corrigido | `research-feedback.test.ts:120` nota 3 fora de `criterios_reprovados`; `orchestrator.test.ts:531` 4 pesquisas com `maxRetries 5`, `:546` reprova, reprova, aprova com `tentativa: 3`; `judge.test.ts:259` `JUDGE_TIMEOUT_MS` = 120000 e `AbortSignal` real com `timeoutMs: 20`; `analyst.test.ts:389` regra de concorrentes |
| I6 `maxRetries` NaN | ✅ Corrigido | `orchestrator.ts:92-94` `Number.isFinite`; teste `orchestrator.test.ts:574` NaN → 1 pesquisa, `baixa_confianca` |
| I7 exemplo 90 → 85 | ✅ Corrigido | `design.md:162` e `tasks.md:153` |
| I8 casts `as never` | ✅ Corrigido | `route.ts:62-77` tipos `ResearchFeedback` e `MarketResearch`; sem cast novo (typecheck exit 0) |
| I9 `server-only` | ✅ Corrigido | `judge.ts:1`, `judge-skill.ts:1`; testes e build passam |
| I10 duplicação em `llm.ts` | ✅ Corrigido | `llm.ts:15-18` `getLlmModel` usa `createProvider` |

### Sensor

Worktree temporária fora do repositório, `npm run test` completo por mutante, cópia descartada; `git status --porcelain` real igual ao baseline antes e depois.

| # | File | Mutação | Killed? |
| --- | --- | --- | --- |
| M11 | `research-feedback.ts:32` | `< 3` → `<= 3` | ✅ `research-feedback.test.ts:120` |
| M22 | `orchestrator.ts:92` | remove o teto 3 | ✅ `orchestrator.test.ts:531` |
| N1 | `judge.ts:196` | mensagem sem a causa | ✅ |
| N2 | `orchestrator.ts:134` | remove `console.error` do juiz | ✅ |
| N3 | `route.ts:55` | `catch` relança o erro | ✅ |
| N4 | `types.ts:156` | `problemas` sem `slice` (volta `.max(10)`) | ✅ |
| N5 | `types.ts:169` | `queries_sugeridas` sem `slice` | ✅ |
| N6 | `types.ts:118` | `empresa_identificada` volta a `.nullable()` | ✅ |
| N7 | `orchestrator.ts:233` | remove a entrada do `historico` na refação | ✅ |
| N8 | `analysis-service.ts:289` | upsert com `output.review` sem validar | ✅ |
| N9 | `judge.ts:23` | `JUDGE_TIMEOUT_MS` 120 s → 1200 s | ✅ |
| N10 | `analyst.ts:293` | altera a regra de concorrentes | ✅ |
| N11 | `orchestrator.ts:232` | remove `console.error` da refação | ✅ |

**Result**: 13/13 mortos (M11 e M22 incluídos). Não rodei mutante do ramo `NaN` de `maxRetries`: sem a correção o loop não termina e o teste travaria o runner; o teste `orchestrator.test.ts:574` cobre o comportamento.

### Achados restantes (nenhum bloqueante)

1. **Melhoria, baixa** — `orchestrator.ts:134,229` e o espelho em `judge.ts`: `console.error(..., err)` imprime o objeto de erro inteiro. Erros do AI SDK (`APICallError`) carregam `requestBodyValues`, que inclui o prompt com dados da empresa, e isso vai para o log do servidor. Correção: registrar `err instanceof Error ? err.message : String(err)` e, se houver, `err.cause`, sem o objeto. Não bloqueia (o log é só do servidor).
2. **Melhoria, baixa** — falha do pesquisador numa refação fica só em `console.error` e em `research_review.historico`; não gera linha em `analysis_job_logs`, então o painel da Fila não a mostra. Aceitável pelo spec (JUIZ-19 não exige log).
3. **Pendente por desenho** — T23–T25 (locale do juiz, reconciliação com F2, renumeração da migration) e o smoke com serviços reais: `reasoning_effort` aceito pelo provedor, tempo total < 600 s, caso "Grupo Silva". Não afetam o veredito desta reverificação.

---

## Verificação original (2026-12-07, HEAD `ea63915`)

## Task Completion

| Task | Status | Notes |
| --- | --- | --- |
| T1–T22 | ✅ Done | 25 commits convencionais; código, testes, migration, docs, AGENTS.md e AD-013 (hoje AD-014) presentes |
| T23 | ⏭️ Fora do escopo | Locale do juiz (JUIZ-35/36) depende de F1 mesclada |
| T24 | ⏭️ Fora do escopo | Reconciliar `researcher.ts` com F2 |
| T25 | ⏭️ Fora do escopo | Renumerar migration e gate final |

---

## Gate Check

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0 (3 warnings antigos de fonte em `layout.tsx`) |
| `npm run test` | ✅ 75 arquivos passaram, 1 pulado; **862 passed, 1 skipped** (863) |
| `npm run build` | ✅ exit 0 |
| `validate_tasks.py` | ✅ 0 erros, 8 avisos (tasks sem teste, esperado para docs) |

- **Test count antes (origin/dev)**: 768 passed, 1 skipped · **depois**: 862 passed, 1 skipped · **Delta**: +94.
- **Skipped**: 1, o mesmo de `origin/dev` (nenhum `skip` novo).
- **Asserções antigas alteradas**: uma, `analysis-service.test.ts` — `logEvent("lead-1","researcher",undefined,…)` virou `"tentativa 1"`. Exigida por JUIZ-27, aceitável. As demais mudanças em testes antigos só acrescentam asserções.

---

## Spec-Anchored Acceptance Criteria

Referências de teste: `A`=`src/lib/agents/`, `S`=`src/lib/service/`. A linha citada é a do `it(...)`, e a asserção que prova o valor do spec está logo abaixo dela.

| Req | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| JUIZ-01 | juiz antes do analista | `S/analysis-service.test.ts:771` `expect(steps).toEqual(["researcher","judge","research_retry","researcher","judge","analyst",…])` | ✅ |
| JUIZ-02 | 6 critérios, nota inteira 0-5 | `A/types.test.ts:430,434,439` rejeita 5 critérios, repetido, nota 6 e 2.5 (`safeParse(...).success` `false`) | ✅ |
| JUIZ-03 | `round(Σ/5)`, pesos 25/15/15/10/15/20 | `A/judge-rubric.test.ts:40,48,52,73` → 100 / 80 / 60 / 72; `:60` → 85 | ✅ |
| JUIZ-04 | ≥70 e eliminatórios ≥3 | `A/judge-rubric.test.ts:60` `aprovado false`, `gatesReprovados ["identidade_empresa"]`; `:52` todas 3 reprovam; `A/judge.test.ts:116` `veredito_sugerido` ignorado | ✅ |
| JUIZ-05 | schema inválido → re-prompt → `JudgeError` | `A/judge.test.ts:217` `rejects.toBeInstanceOf(JudgeError)` e `generate` 2× | ✅ |
| JUIZ-06 | blocos delimitados, sanitizados, regra de ignorar | `A/judge.test.ts:149,169` contém `<dados_empresa>`, `<evidencias_web>`; sem `‮`; system contém `IGNORE` | ✅ |
| JUIZ-07 | skill ou fallback das constantes | `A/judge-skill.test.ts:56,62` `loadJudgeSkill()` = `renderRubricText()`; `A/judge.test.ts:149` texto da skill no prompt | ✅ |
| JUIZ-08 | versão idêntica, 6 IDs no doc | `A/judge-skill.test.ts:30,36,44` | ✅ |
| JUIZ-09 | refação com `{ feedback }` | `A/orchestrator.test.ts:223` `toHaveBeenNthCalledWith(2, payload, { feedback: objectContaining({ tentativa: 2 }) })` | ✅ |
| JUIZ-10 | forma do `ResearchFeedback` | `A/types.test.ts:496` `tentativa: 1` rejeitada; `A/research-feedback.test.ts:100` `researchFeedbackSchema.parse(feedback)` | ✅ |
| JUIZ-11 | sanitização, URLs ∩ sources, key duplicada | `A/research-feedback.test.ts:50,66-72,87` | ✅ |
| JUIZ-12 | 1ª tentativa sem 2º argumento | `A/orchestrator.test.ts:199` e `S/analysis-service.test.ts:225` `toHaveBeenCalledWith(payload)` | ✅ |
| JUIZ-13 | query sugerida troca só a seção da `key` | `A/researcher.feedback.test.ts:83` query de `concorrentes` = sugerida; `:86` demais seções mantidas | ✅ |
| JUIZ-14 | fontes descartadas saem de results e sources | `A/researcher.feedback.test.ts:126,128` | ✅ |
| JUIZ-15 | aprovada encerra | `A/orchestrator.test.ts:198-204` 1 pesquisa, `status "aprovado"` | ✅ |
| JUIZ-16 | no máximo `1 + maxRetries` | `A/orchestrator.test.ts:253,254` `toHaveBeenCalledTimes(3)` com `maxRetries 2` | ✅ |
| JUIZ-17 | esgotou → melhor score, empate = mais recente | `A/orchestrator.test.ts:257,258` (50/65/60 → tentativa 2, score 65); `:282` empate → 3 | ✅ |
| JUIZ-18 | juiz falha/timeout → `nao_avaliado` ou `baixa_confianca` | `A/orchestrator.test.ts:313,335`; `A/judge.test.ts:230` `AbortError` → `JudgeError`. O valor de 120 s não é testado (ver I5) | ⚠️ parcial |
| JUIZ-19 | pesquisador falha na refação | `A/orchestrator.test.ts:351-353` | ✅ |
| JUIZ-20 | pesquisador falha na 1ª propaga | `A/orchestrator.test.ts:361`; `S/analysis-service.test.ts:515` | ✅ |
| JUIZ-21 | kill switch | `app/api/analysis-worker/route.test.ts:190` `judge` `undefined`; `A/orchestrator.test.ts:372-375` `nao_avaliado` | ✅ |
| JUIZ-22 | `maxRetries 0` | `A/orchestrator.test.ts:296-298` | ✅ |
| JUIZ-23 | 4 variáveis no `EnvSchema` | `lib/env.test.ts:34-37`; `A/llm.test.ts:36,42` | ✅ |
| JUIZ-24 | env inválida falha | `lib/env.test.ts:45,54,58,67` | ✅ |
| JUIZ-25 | modelo e esforço chegam ao `generate` | `A/judge.test.ts:132` `reasoning "xhigh"`, `abortSignal`; `A/llm-json.test.ts:107,128` | ✅ |
| JUIZ-26 | 4 variáveis no `.env.example`, sem `NEXT_PUBLIC_` | `.env.example:28-37` (revisão) | ✅ |
| JUIZ-27 | `researcher` por tentativa | `S/analysis-service.test.ts:771` + `:741` mensagem `"tentativa 1"` | ✅ |
| JUIZ-28 | `judge` com `tentativa N: …, score S/100` | `S/analysis-service.test.ts:744` regex `^tentativa 1: reprovado, score \d+\/100` | ✅ |
| JUIZ-29 | falha do juiz → `erro:` | `S/analysis-service.test.ts:793` regex `^erro: `; relatório enviado; `ack "analisado"` | ✅ (ver B1 sobre a causa) |
| JUIZ-30 | step `research_retry` | `S/analysis-service.test.ts:771`; `lib/repository/market-insights-repo.test.ts:226` | ✅ |
| JUIZ-31 | `research_review` persistido e validado | `S/analysis-service.test.ts:744`; `repo.test.ts:78,100`; `A/orchestrator.test.ts:423` `researchReviewSchema.parse(review)`. Em produção nada chama o schema (ver I4) | ⚠️ parcial |
| JUIZ-32 | rótulos e mensagem no painel | `app/admin/components.test.tsx:8,14,22,27` | ✅ |
| JUIZ-33 | bloco `<alerta_qualidade_pesquisa>` | `A/analyst.test.ts:382` contém bloco, problemas e `evidencia_mercado = false`. A regra "não citar concorrentes" não é asserida (ver I5) | ⚠️ parcial |
| JUIZ-34 | sem bloco fora de baixa confiança | `A/analyst.test.ts:391` `expect(aprovado).toBe(semReview)` | ✅ |
| JUIZ-35 | locale no juiz (pós-F1) | `A/judge.test.ts:193` cobre o parâmetro `locale`; a ligação com `resolveResearchLocale` é T23 | ⏭️ T23 |
| JUIZ-36 | default Brasil | `A/judge.test.ts:193` "Brasil" e "português" | ✅ |

**Placar**: 34/34 requisitos do escopo T1–T22 com evidência (4 com ressalva de teste, marcados ⚠️); JUIZ-36 coberto, JUIZ-35 depende de T23. 35 de 36 com evidência, 1 pendente de T23.

**Spec-precision gaps**: (1) o exemplo "todas 5 exceto `identidade_empresa` = 2 → 90" em `design.md:162`, `tasks.md:153` e `validation.md` (versão antiga) está errado, o valor correto é 85 (ver abaixo). O spec em si não cita 90. (2) JUIZ-18 diz "excede 120 s" sem dizer como testar sem relógio.

**Success Criteria do spec**: critérios 1 (feedback pede descarte das fontes do homônimo), 3 (pior caso < 600 s) dependem de LLM real, ficam para o smoke. Critério 2 coberto por `S/analysis-service.test.ts:793`. Critério 4 coberto pelo gate (testes antigos passam).

---

## Discrimination Sensor

Worktree temporária fora do repositório, `node_modules` por link simbólico, `npm run test` completo por mutante, cópia descartada. `git status --porcelain` real igual ao baseline antes e depois (limpo).

| # | File:line | Mutação | Killed? |
| --- | --- | --- | --- |
| M1 | `judge-rubric.ts:105` | limiar `>= 70` → `>= 60` | ✅ |
| M2 | `judge-rubric.ts:105` | removeu `&& gatesReprovados.length === 0` | ✅ |
| M3 | `judge.ts:187` | `aprovado = veredito_sugerido === "aprovado"` | ✅ |
| M4 | `orchestrator.ts:202` | `>=` → `>` (uma refação extra) | ✅ |
| M5 | `orchestrator.ts` `melhorJulgado` | devolve a última, não a melhor | ✅ |
| M6 | `orchestrator.ts:132` | erro do juiz relançado | ✅ |
| M7 | `research-feedback.ts:64` | não filtra URL fora de `sources` | ✅ |
| M8 | `llm-json.ts:73` | não repassa `reasoning` | ✅ |
| M9 | `orchestrator.ts` 1ª pesquisa | chama `research(payload, undefined)` | ✅ |
| M10 | `analysis-service.ts:281` | upsert sem `researchReview` | ✅ |
| M11 | `research-feedback.ts:32` | `< 3` → `<= 3` em `criterios_reprovados` | ❌ **Survived** |
| M12 | `researcher.ts` | não filtra `descartar_fontes` | ✅ |
| M13 | `analyst.ts` | bloco de alerta com condição trocada | ✅ |
| M14 | `orchestrator.ts:131` | juiz falha após refação vira `nao_avaliado` | ✅ |
| M15 | `env.ts` | `.max(3)` → `.max(5)` | ✅ |
| M16 | `analysis-service.ts` | analista nunca recebe `review` | ✅ |
| M17 | `judge.ts:180` | remove `abortSignal` | ✅ |
| M18 | `judge.ts` evidências | snippet sem `sanitizeUntrusted` | ✅ |
| M19 | `route.ts` | juiz sempre injetado | ✅ |
| M20 | `orchestrator.ts` histórico | `aprovado: true` fixo | ✅ |
| M21 | `judge-rubric.ts:101` | `Math.round` → `Math.floor` | ❌ equivalente (todos os pesos são múltiplos de 5, a divisão é exata) |
| M22 | `orchestrator.ts:92` | remove o teto `Math.min(3, …)` de `maxRetries` | ❌ **Survived** |
| M23 | `judge-skill.ts` | `loadJudgeSkill` devolve `""` | ✅ |
| M24 | `researcher.ts` | ignora `queries_sugeridas` | ✅ |
| M25 | `components.tsx` | `research_retry` fora dos steps informativos | ✅ |

**Sensor depth**: lightweight ampliado (25 mutações, caminho crítico de decisão). **Result**: 22/25 mortos, 1 equivalente, 2 sobreviventes reais (M11, M22), fracos mas de baixo risco (I5).

---

## Code Quality

| Check | Status |
| --- | --- |
| Camadas Route → Service → Repository → DTO | ✅ loop puro em `orchestrator.ts`, log e persistência no serviço, SQL só no repositório |
| Zod `.strict()` nas fronteiras novas, tipos via `z.infer` | ✅ (`JudgeAssessment` é a única interface manual, como no design) |
| `process.env` novo fora de `env.ts` | ✅ nenhum |
| Segredo em `NEXT_PUBLIC_*` | ✅ nenhum |
| `import "server-only"` nos módulos novos | ⚠️ `judge.ts`, `judge-skill.ts`, `research-feedback.ts` não têm, igual aos demais módulos de `src/lib/agents/` (ver I9) |
| Erros tipados, sem vazar interno | ⚠️ não vaza, mas engole a causa (ver B1) |
| Decisão só em `computeJudgeDecision` | ✅ (M3 morto) |
| Texto não confiável passa por `sanitizeUntrusted` | ✅ empresa, evidências, feedback, erro |
| Campos existentes de `MarketResearch`/`MarketAnalysis`/`InsightsBrief` intactos | ✅ |
| `researcher.run(payload, options?)` e `ResearchFeedback` exportado | ✅ |
| Migration re-executável, lista de steps a mais recente | ✅ `0020_agent_judge.sql` parte da lista de `0011`; `0017` não altera o check |
| Skill cita só DAMA-DMBOK2 | ✅ nenhum CMMI/DCAM/outro |
| Testes antigos sem asserção alterada | ✅ salvo a exceção de JUIZ-27 |
| Nada aplicado em Supabase, LLM, Exa ou Resend | ✅ |

---

## Findings (ordem de severidade)

### Bloqueantes

**B1 — a causa da falha do juiz some (AGENTS.md §8.5, risco de smoke).**
- `src/lib/agents/judge.ts:190` troca qualquer erro por `JudgeError("Falha ao julgar a pesquisa de mercado")` e `src/lib/agents/orchestrator.ts:131-132` loga só `err.message`, sem `console.error` e sem `cause`.
- Cenário: o provedor rejeita `reasoning_effort` (risco previsto em §6) ou dá 401, 429 ou timeout. O painel mostra sempre `erro: Falha ao julgar a pesquisa de mercado`, o servidor não registra nada, todo relatório sai `nao_avaliado` sem pista do motivo. O smoke dos passos 5 e 6 do roteiro fica indiagnosticável. O teste `analysis-service.test.ts:793` passa só porque usa um `Error` genérico, não um `JudgeError`.
- Correção:
  1. Em `orchestrator.ts`, dentro do `catch (err)` da linha 131, antes de `errorMessage(err)`, adicionar `console.error("[orchestrator] juiz falhou na tentativa", tentativa, err);`.
  2. Em `judge.ts:190`, calcular `const causa = err instanceof Error ? sanitizeUntrusted(err.message, 120).replace(/\s+/g, " ").trim() : "erro desconhecido";` e lançar `new JudgeError(\`Falha ao julgar a pesquisa de mercado: ${causa}\`, { cause: err })`. `errorMessage` já corta em 200.
  3. Teste novo em `judge.test.ts`: `generate` rejeita `new Error("reasoning_effort inválido")`; esperar `rejects.toThrow(/reasoning_effort inválido/)`. Teste novo em `orchestrator.test.ts`: o juiz lança `JudgeError("x: causa")`; `console.error` espiado é chamado e `historico[0].erro` contém `causa`.

**B2 — `getJudgeSettings()` fora do job derruba o worker inteiro (`src/app/api/analysis-worker/route.ts:51`).**
- Antes, `getEnv()` só rodava dentro de `research`, dentro do job: env inválida gerava job `failed` logado, retry e PDF básico. Agora `getJudgeSettings()` chama `getEnv()` no corpo do handler, antes de `failStale` e de `processNext`.
- Cenário: no Coolify alguém define `LLM_JUDGE_REASONING_EFFORT=max` ou `LLM_JUDGE_ENABLED=1`. Todo `POST /api/analysis-worker` devolve 500, nenhum job é lido, `failStale` não roda, nenhum PDF sai, nenhuma linha de log. Isso contradiz o P1 "o relatório nunca quebra por causa do juiz" e a tabela de erros do design ("falha do job, logada").
- Correção: em `route.ts:51` trocar por
  ```ts
  let judgeSettings: ReturnType<typeof getJudgeSettings>;
  try {
    judgeSettings = getJudgeSettings();
  } catch (err) {
    console.error("[analysis-worker] env do juiz inválida; juiz desligado nesta execução:", err);
    judgeSettings = { enabled: false, modelo: "", esforco: "high", maxRetries: 0 };
  }
  ```
  Com isso o job segue e `getEnv()` falha dentro de `research` como antes (job falha com log, retry e PDF básico). Teste novo em `route.test.ts`: `mockGetJudgeSettings.mockImplementation(() => { throw new Error("env") })` → resposta 200 e `mockProcessNext` chamado.

### Melhorias (maior valor primeiro)

**I1 — schema do juiz rígido demais gera falsas falhas (`src/lib/agents/types.ts:118,151,164,165`).**
- `empresa_identificada: z.string().max(200).nullable()` é obrigatório e nada o usa (só aparece em `judge.ts:40` e no schema). `problemas.max(10)`, `queries_sugeridas.max(4)` e `descartar_fontes.max(20)` rejeitam em vez de cortar.
- Cenário: um modelo de raciocínio omite `empresa_identificada` ou devolve 11 problemas; os 2 re-prompts falham e o relatório sai `nao_avaliado`, sem juízo da pesquisa.
- Correção: trocar a linha 118 por `empresa_identificada: z.string().nullish().catch(null)`, ou remover o campo do schema e do exemplo em `judge.ts:40`. Para as listas, usar `z.array(...).transform((l) => l.slice(0, N))` (N = 10, 4 e 20). Atualizar `types.test.ts:460` ("rejeita mais de 4 queries") para "corta em 4".

**I2 — falha do pesquisador na refação não deixa rastro (`src/lib/agents/orchestrator.ts:228`).** O `catch {}` não loga, não emite evento e `historico` omite a tentativa que falhou. Correção: `catch (err) { console.error("[orchestrator] pesquisador falhou na refação", proximaTentativa, err); historico.push({ tentativa: proximaTentativa, score: null, aprovado: null, erro: errorMessage(err) }); ...` mantendo o retorno atual, e ajustar `tentativas: historico.length`. Teste em `orchestrator.test.ts:340` para `historico` ter 2 entradas e `historico[1].erro` preenchido.

**I3 — `AgentOutput.review` opcional (`src/lib/agents/orchestrator.ts:23,311`).** Ver a resposta à dúvida 2 abaixo. Correção sugerida: manter opcional, mas documentar a exceção em `design.md` (seção `orchestrator.ts`) e em um comentário `why` na linha 311; ao ligar `createAgentOrchestrator` a produção, trocar para `review: ResearchReview` obrigatório e atualizar o teste antigo `orchestrator.test.ts:98` para `toEqual({ research, analysis, insights: brief, review: expect.any(Object) })`.

**I4 — `research_review` nunca é validado em runtime (`src/lib/service/analysis-service.ts:281`).** JUIZ-31 diz "validado pelo `researchReviewSchema`"; só os testes o executam. Correção: no serviço, antes do `upsert`, `const parsed = researchReviewSchema.safeParse(output.review); if (!parsed.success) console.error("[analysis-service] research_review inválido", parsed.error.flatten());` e enviar `researchReview: parsed.success ? parsed.data : undefined`, para nunca falhar o relatório. Teste: review com `historico[0].erro` de 300 caracteres → `upsert` sem `researchReview`.

**I5 — testes fracos (sobreviventes M11 e M22 e lacunas).**
- `research-feedback.test.ts:90`: incluir um critério com nota exatamente 3 e afirmar que ele **não** entra em `criterios_reprovados` (mata M11).
- `orchestrator.test.ts`: caso `maxRetries: 5` com juiz sempre reprovando → exatamente 4 pesquisas (mata M22); caso reprova, reprova, aprova → 3 pesquisas e `toHaveBeenNthCalledWith(3, payload, { feedback: objectContaining({ tentativa: 3 }) })` (é o teste independente do spec, hoje só há 2 tentativas aprovadas e 3 reprovadas).
- `judge.test.ts:132`: afirmar `JUDGE_TIMEOUT_MS === 120_000` e, com `timeoutMs: 20` e `generate` que respeita `abortSignal`, `JudgeError`.
- `analyst.test.ts:382`: afirmar também a regra "não cite concorrentes de empresa não confirmada".

**I6 — `maxRetries` não finito trava o loop (`orchestrator.ts:92`).** `Math.min(3, NaN)` é `NaN` e `tentativa - 1 >= NaN` é sempre falso, então o loop não termina. O env já impede, mas o serviço aceita `judgeMaxRetries` livre. Correção: `const maxRetries = Number.isFinite(deps.maxRetries) ? Math.max(0, Math.min(3, Math.trunc(deps.maxRetries))) : 0;` e teste com `NaN` → 1 pesquisa.

**I7 — exemplo numérico errado nos artefatos.** `design.md:162`, `tasks.md:153` e a versão antiga de `validation.md` dizem 90; o correto é 85. Corrigir os dois primeiros para 85 (resposta à dúvida 1).

**I8 — casts `as never` na rota (`route.ts:64,78`).** `options as never` e `input as never` desligam a checagem de tipos na costura entre worker e juiz/pesquisador. Correção: tipar `options?: { feedback?: ResearchFeedback }` e o `input` do juiz como `{ research: MarketResearch; payload: AgentPayload; tentativa: number }`, importando os tipos de `@/lib/agents/types`, e remover os casts novos (os de analista e escritor são antigos).

**I9 — `import "server-only"` (DoD §12).** `judge-skill.ts` (usa `node:fs`) e `judge.ts` não têm. Nenhum módulo de `src/lib/agents/` tem hoje, então não é regressão; decidir se vira regra para `judge-skill.ts`. O vitest já tolera `server-only` (`env.test.ts`).

**I10 — duplicação em `llm.ts`.** `getLlmModel` repete a criação do provider que `createProvider` (linha 6) já faz. Trocar o corpo de `getLlmModel` por `return createProvider(getEnv())(getEnv().LLM_MODEL)`.

### Dependências de T23–T25 (não são falha)

- **JUIZ-35**: o parâmetro `locale` existe em `judge.ts` e está testado, mas `ResearchReviewDeps.judge` (`orchestrator.ts:37-41`), `AnalysisServiceDeps.orchestrator.judge` e a rota não carregam `locale`. T23 precisa alterar essas três assinaturas, não só chamar `resolveResearchLocale`.
- **T24**: `git merge-tree` simulado dá conflito com `feat/deep-research` em `AGENTS.md`, `route.ts`, `researcher.ts`, `types.test.ts`, e com `feat/pais-idioma` em `STATE.md`, `analyst.test.ts`, `researcher.ts`.
- **T25**: `feat/pais-idioma` usa `0019_lead_pais.sql`; `0020_agent_judge.sql` não colide com ela. Conferir `feat/deep-research` antes de renumerar.
- **Smoke com serviços reais** (roteiro `§5` acima): provedor aceita `reasoning_effort`? Tempo total < 600 s? Caso "Grupo Silva" reprova por `identidade_empresa`? Nada disso foi exercido aqui.

---

## Respostas às dúvidas do desenvolvedor

**1. Nota 90 ou 85 para `identidade_empresa = 2` com os demais em 5?** O código está certo: 85. Σ(nota × peso) = 5×100 − 3×25 = 425, e 425 / 5 = 85. O 90 do design vem do caso vizinho "critério ausente conta 0" (todas 5 sem `clareza`, peso 10: 500 − 50 = 450, 450 / 5 = 90). O teste `judge-rubric.test.ts:60` já afirma 85. Muda só o texto: `design.md:162` e `tasks.md:153` passam a 85. A decisão não muda (85 ≥ 70, reprova pelo eliminatório), e o caso fica mais forte, porque prova que o gate reprova com score alto (M2 morto por esse teste).

**2. `AgentOutput.review` opcional em `createAgentOrchestrator` é aceitável?** Sim, como exceção temporária, mas sem esconder nada hoje. `createAgentOrchestrator` não tem chamador em produção (`grep` só acha o teste); o worker usa `runResearchWithReview` direto e o `AgentOutput` do serviço (`analysis-service.ts:99-104`) tem `review` obrigatório. O teste antigo `orchestrator.test.ts:98` compara a saída com `toEqual({ research, analysis, insights })` e o spec proíbe mudar asserções antigas (Success Criteria 4). O risco: quando alguém ligar o orquestrador à produção sem juiz, `review` fica `undefined` em vez de `nao_avaliado` e o veredito não é gravado. O desvio do design (`AgentOutput.review: ResearchReview`) deve ficar registrado (I3).

---

## Requirement Traceability Update

JUIZ-01..34 e JUIZ-36 → ✅ Verified (com as ressalvas ⚠️ acima); JUIZ-35 → pendente de T23. Atualizado em `spec.md`.

---

## Summary

**Overall (1ª verificação, superado pela Re-verificação 1)**: 2 bloqueantes, ambos corrigidos.

**Spec-anchored check**: 35/36 ACs com evidência, 4 com ressalva de teste, 1 (JUIZ-35) em T23.
**Sensor**: 22/25 mortos, 1 equivalente, 2 sobreviventes (M11, M22).
**Gate**: typecheck, lint, build exit 0; 862 passed, 0 failed, 1 skipped (o mesmo de `origin/dev`).

**What works**: loop pesquisador→juiz com decisão determinística, teto de refações, melhor tentativa, fallbacks para todas as falhas, kill switch, feedback sanitizado, log por etapa, persistência, painel, alerta ao analista, migration re-executável, env validada pelo Zod.

**Next steps**: corrigir B1 e B2 (cada um com teste novo), tratar I1, I2 e I5 antes do smoke, depois T23–T25 e smoke com serviços reais; reverificar (iteração 1 de 3).
