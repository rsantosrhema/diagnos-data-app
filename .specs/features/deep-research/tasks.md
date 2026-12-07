# Deep Research do Agente Pesquisador Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/deep-research/design.md`
**Spec**: `.specs/features/deep-research/spec.md`
**Status**: Draft

---

## Regras para os agentes executores (ler antes de qualquer task)

1. Leia `AGENTS.md`, o `spec.md` e a seção do `design.md` citada na task. O design tem as assinaturas exatas; não invente outras.
2. Branch: trabalhe na branch da feature criada a partir de `origin/dev`. Nunca faça push para `main`.
3. **Uma task = um commit** com a mensagem da linha `Commit`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` se o executor for Claude (outro agente: a linha de atribuição dele).
4. Toque **só** os arquivos da linha `Where` e o arquivo de teste da linha `Test file`. Se precisar mudar outro arquivo, pare e reporte.
5. Testes derivam dos ACs citados em `Requirement`; nunca apague ou enfraqueça teste existente, exceto as asserções listadas explicitamente na task.
6. Mocks: Exa via objeto `{ search: vi.fn() }`; LLM via `generate` injetado (função que devolve `{ text, finishReason: "stop" }`); relógio via `now`. Nada de rede real.
7. **Paralelismo**: tasks da mesma fase **sem** `Depends on` dentro da fase podem rodar em paralelo (worktrees ou agentes separados) porque não compartilham arquivos. Uma fase só começa quando todas as tasks da fase anterior estiverem commitadas e integradas na branch da feature.
8. Baseline antes da feature: **768 testes passando + 1 skipped** (`npm run test`, 2026-12-07, base `7b26653`). A contagem nunca pode diminuir.

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md` §7 (testes unitários para services, scoring, contract, schemas; mocks de Supabase/e-mail), §12 (Definition of Done), `package.json` scripts, `vitest` co-localizado `*.test.ts`. Amostras: `src/lib/agents/researcher.test.ts`, `analyst.test.ts`, `segment-skills.test.ts`, `src/lib/schemas/agent-payload.test.ts`, `src/lib/service/screen-service.test.ts`, `src/app/api/analysis-worker/route.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Agents — módulos puros (email-domain, identity, citations, research-prompts, research-budget, research-skill) | unit | Todos os ramos; 1:1 com os ACs citados; cada edge case do spec | `src/lib/agents/<modulo>.test.ts` | `npx vitest run src/lib/agents` |
| Agents — researcher, research-planner, analyst | unit | Fluxo completo com Exa/LLM simulados: happy path, falha de LLM, falha de Exa, prazo, orçamento, feedback; prompt com e sem campos novos | `src/lib/agents/<modulo>.test.ts` | `npx vitest run src/lib/agents` |
| Types / schemas Zod | unit | Aceita válido, rejeita inválido, aceita payload/research antigo (campos opcionais ausentes) | `src/lib/agents/types.test.ts`, `src/lib/schemas/*.test.ts`, `src/lib/screener/*.test.ts` | `npm run test` |
| Service (screen-service) | unit | Domínio corporativo, genérico e inválido gravados no payload | `src/lib/service/screen-service.test.ts` | `npm run test` |
| Route (analysis-worker) | unit | Researcher construído com `llm` | `src/app/api/analysis-worker/route.test.ts` | `npm run test` |
| Docs (skill markdown, data-model, AGENTS.md) | none | - (build gate only) | - | build gate |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Após tasks com testes unitários | `npm run test` |
| Build | Fim de cada fase e tasks só de docs/tipos | `npm run typecheck && npm run lint && npm run test && npm run build` |

Notas:
- `npm run lint` devolve 3 warnings antigos de fonte (`layout.tsx`); 0 erros é o critério.
- Nenhuma migration nesta feature.

---

## Execution Plan

Phases are ordered and run sequentially - each phase completes before the next begins. Dentro de uma fase, tasks sem seta entre si rodam em paralelo.

### Phase 1: Fundação (8 tasks, todas paralelas)

```
T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8      (sem dependências entre si)
```

### Phase 2: Módulos puros e consumidores simples (5 tasks, todas paralelas)

```
T9 | T10 | T11 | T12 | T13      (dependem só da Fase 1)
```

### Phase 3: Planejador e pesquisador

```
T14 → T16
T15 → T16
```

T14 e T15 rodam em paralelo; T16 espera as duas.

### Phase 4: Integração e documentação (3 tasks, todas paralelas)

```
T17 | T18 | T19      (dependem só da Fase 3)
```

---

## Task Breakdown

### T1: Utilitário de domínio do e-mail

**What**: Criar `GENERIC_EMAIL_PROVIDERS`, `extractEmailDomain`, `isGenericEmailProvider` e `corporateEmailDomain` conforme o componente 1 do design.
**Where**: `src/lib/agents/email-domain.ts`
**Test file**: `src/lib/agents/email-domain.test.ts` (novo)
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: -
**Requirement**: DR-07, DR-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] A lista tem exatamente os 18 provedores do spec DR-07 AC2.
- [ ] Testes: `"Ana@GrupoSilva.com.br"` → `"gruposilva.com.br"`; `"x@gmail.com"` → `corporateEmailDomain` `null`; `"x@yahoo.com.br"` → `null`; `"semarroba"` → `null`; `"a@b@empresa.com"` → `"empresa.com"`; `"a@localhost"` → `null`; espaços nas pontas são removidos.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 7.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): utilitário de domínio corporativo do e-mail`

---

### T2: Documento da skill de deep-research

**What**: Escrever a metodologia com as 7 seções do componente 3 do design, primeira linha `<!-- versao: 1 -->`, em pt-BR, ≤ 250 linhas.
**Where**: `docs/agents/skills/deep-research.md`
**Test file**: -
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: estilo de `docs/agents/skills/segmentos/varejo.md`
**Requirement**: DR-10, DR-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] As 7 seções existem com os títulos: Objetivo, Regra de identidade, Eixos de perguntas, Como escrever queries, Fontes, Lacunas, Citação.
- [ ] A seção "Regra de identidade" diz que o domínio do e-mail é sinal fraco e nunca termo de busca.
- [ ] Os 6 eixos (a)–(f) do design estão listados; o eixo (e) diz "só com identidade confirmada ou provável".
- [ ] Nenhuma referência a modelo de maturidade além de DAMA-DMBOK2 (AGENTS.md §5).
- [ ] Gate passa: `npm run typecheck && npm run lint && npm run test && npm run build`.

**Tests**: none
**Gate**: build

**Commit**: `docs(agents): skill de deep-research do pesquisador`

---

### T3: Loader da skill de deep-research

**What**: Criar `DEEP_RESEARCH_FALLBACK` e `loadDeepResearchSkill(dir?)` conforme o componente 4 do design.
**Where**: `src/lib/agents/research-skill.ts`
**Test file**: `src/lib/agents/research-skill.test.ts` (novo)
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: `src/lib/agents/segment-skills.ts` (padrão `existsSync`/`readFileSync`)
**Requirement**: DR-10

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes com diretório temporário (`fs.mkdtempSync(os.tmpdir())`): arquivo com `<!-- versao: 3 -->` → `metodologia: "deep-research@3"` e `conteudo` igual ao arquivo; arquivo sem a linha de versão → `"deep-research@?"`; diretório sem arquivo → `{ metodologia: "fallback", conteudo: DEEP_RESEARCH_FALLBACK }` e `console.warn` chamado uma vez.
- [ ] `DEEP_RESEARCH_FALLBACK` contém as frases "sinal fraco" e "nunca invente".
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 4.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): loader da skill de deep-research com fallback`

---

### T4: Schemas de identidade e aprofundamento em MarketResearch

**What**: Acrescentar `identidadeStatusSchema`, `identidadeEmpresaSchema`, `achadoPesquisaSchema`, `consultaPesquisaSchema`, `aprofundamentoSchema` e os campos opcionais `identidade` e `aprofundamento` em `marketResearchSchema`, exatamente como o componente 7 do design.
**Where**: `src/lib/agents/types.ts`
**Test file**: `src/lib/agents/types.test.ts` (acrescentar `describe` novo)
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: `researchResultSchema` do mesmo arquivo
**Requirement**: DR-06, DR-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Nenhum campo existente renomeado/removido (contrato compartilhado 4).
- [ ] Testes: research antigo (sem campos novos) valida; research com `identidade` e `aprofundamento` completos valida; `status: "talvez"` falha; `pontuacao: 1.2` falha; achado com `fontes: []` falha; `rodadas: 3` falha; chave extra em `identidade` falha (`.strict()`).
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 7.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): schemas de identidade e aprofundamento da pesquisa`

---

### T5: Orçamento e prazo da pesquisa

**What**: Criar `DEFAULT_RESEARCH_LIMITS`, `ResearchLimits`, `createResearchBudget`, `withDeadline` e `ResearchDeadlineError` conforme o componente 6 do design.
**Where**: `src/lib/agents/research-budget.ts`
**Test file**: `src/lib/agents/research-budget.test.ts` (novo)
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: -
**Requirement**: DR-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] `DEFAULT_RESEARCH_LIMITS` tem exatamente: `maxSearches 14`, `maxLlmCalls 3`, `deadlineMs 120000`, `round1Queries 5`, `round2Queries 3`, `textMaxCharacters 2500`, `identityTextMaxCharacters 1500`.
- [ ] Testes: 14 `takeSearch()` devolvem `true` e o 15º `false`, com `stats().searches === 14`; 3 `takeLlm()` `true` e o 4º `false`; com `now` falso avançando 120 000 ms, `expired()` é `true` e `remainingMs()` é `0`; `withDeadline` resolve antes do prazo e rejeita com `ResearchDeadlineError` depois (use `vi.useFakeTimers()`).
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 5.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): orçamento de buscas, LLM e prazo da pesquisa`

---

### T6: Stub condicional do contrato de locale (F1)

**What**: Garantir que `resolveResearchLocale` exista com o contrato do componente 5 do design.
**Where**: `src/lib/agents/research-locale.ts`
**Test file**: `src/lib/agents/research-locale.test.ts` (novo, só se o stub for criado)
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: -
**Requirement**: DR-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Primeiro passo: `git ls-files src/lib/agents/research-locale.ts`. Se o arquivo existe (F1 mesclada), **não alterar nada**, conferir que exporta `resolveResearchLocale` e `ResearchLocale` com `pais`, `paisNome`, `idioma`, `idiomaNome`, marcar a task como concluída sem commit de código e anotar "no-op: F1 presente" em `tasks.md`.
- [ ] Se não existe: criar o stub que devolve `{ pais: "BR", paisNome: "Brasil", idioma: "pt-BR", idiomaNome: "português" }` para qualquer payload, com 1 teste.
- [ ] Gate passa: `npm run test`.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): stub do contrato de locale da pesquisa`

---

### T7: `dominio_email` no builder do AgentPayload

**What**: Acrescentar `empresa.dominio_email?: string | null` ao tipo `AgentPayload`, `emailDomain?: string | null` ao `AgentPayloadInput` e `dominio_email: input.emailDomain ?? null` no retorno de `buildAgentPayload`.
**Where**: `src/lib/screener/agent-payload.ts`
**Test file**: `src/lib/screener/agent-payload.test.ts`
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: padrão de `cidade`/`estado` no mesmo arquivo
**Requirement**: DR-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes: input com `emailDomain: "gruposilva.com.br"` → `empresa.dominio_email === "gruposilva.com.br"`; sem `emailDomain` → `null`.
- [ ] Os 19 testes existentes do arquivo passam sem alteração.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 2.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(screener): domínio corporativo do e-mail no agent payload`

---

### T8: `dominio_email` no schema do agent payload

**What**: Acrescentar `dominio_email: z.string().max(253).nullable().optional()` ao objeto `empresa` de `agentPayloadSchema`.
**Where**: `src/lib/schemas/agent-payload.ts`
**Test file**: `src/lib/schemas/agent-payload.test.ts`
**Depends on**: None
**Parallel**: sim (Fase 1)
**Reuses**: linhas de `cidade`/`estado`
**Requirement**: DR-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes: payload com `dominio_email: "x.com.br"` → `parsed.data.empresa.dominio_email === "x.com.br"` (round-trip, prova que não é descartado); com `null` → `null`; sem o campo (lead antigo) → valida e o campo fica `undefined`; string de 254 caracteres → falha.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 4.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(schemas): aceitar dominio_email no agent payload`

---

### T9: Identidade determinística da empresa

**What**: Implementar `normalizeForMatch`, `companyNameTokens`, `SEGMENT_KEYWORDS`, `scoreCandidate`, `statusCeiling`, `resolveDomainUse`, `decideIdentity` e `applyLlmVerdict` conforme o componente 8 do design.
**Where**: `src/lib/agents/identity.ts`
**Test file**: `src/lib/agents/identity.test.ts` (novo)
**Depends on**: None (usa T1 e T4 da Fase 1)
**Parallel**: sim (Fase 2)
**Reuses**: `ESTADOS` de `src/lib/localidades/estados.ts`, `isGenericEmailProvider` (T1), tipos de T4
**Requirement**: DR-02, DR-03, DR-04, DR-06, DR-08, DR-09, DR-19

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] **Caso "Grupo Silva"** (obrigatório): ctx `{ nome: "Grupo Silva", segmento: "Varejo", cidade: "Ribeirão Preto", estado: "SP", dominioEmail: undefined }`, candidato `{ title: "Grupo Silva Tecnologia | Software e Data Analytics", text: "Consultoria de software e BI em Curitiba, PR", url: "https://silvatech.com.br" }` → `pontuacao 0.4`, `status "nao_encontrada"`, sem `site`.
- [ ] Caso confirmada: mesmo ctx, candidato `"Grupo Silva Supermercados — lojas em Ribeirão Preto"` → `pontuacao 0.85`, sinais `["nome","segmento","cidade"]`, `status "confirmada"`, `site` preenchido.
- [ ] Caso provável: nome + segmento sem local → `0.65`, `provavel`.
- [ ] Nome parcial (`"Silva Supermercados"` para "Grupo Silva") → sinal `nome_parcial`, `0.2 + …`, nunca `provavel`/`confirmada`.
- [ ] Estado por sigla: texto com `"SP"` isolado casa; `"spa"` não casa.
- [ ] Domínio: `resolveDomainUse(undefined, …)` → `ausente`; `null` → `ignorado_generico`; `"gmail.com"` → `ignorado_generico`; sem resultados → `sem_resultado`; resultado sem o nome → `ignorado_divergente`; com o nome → `confirmou`.
- [ ] Peso de domínio: com `dominioUso "confirmou"` e host `www.gruposilva.com.br` → +0.15; com `ignorado_divergente` → +0; candidato sem nome completo no host do domínio → +0.
- [ ] `applyLlmVerdict`: `nao` em confirmada → `nao_encontrada` sem `site`; `incerto` em confirmada → `provavel`; `sim` em `nao_encontrada` → continua `nao_encontrada`; `verificacao_llm` gravado.
- [ ] `nome: null` → `nao_encontrada`, `nome_pesquisado ""`; segmento `"Outro"`/`null` → sinal de segmento nunca casa.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 15.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): identidade determinística da empresa pesquisada`

---

### T10: Filtro de citações

**What**: Implementar `filterCitations` e `collectSources` conforme o componente 9 do design.
**Where**: `src/lib/agents/citations.ts`
**Test file**: `src/lib/agents/citations.test.ts` (novo)
**Depends on**: None (usa T4 da Fase 1)
**Parallel**: sim (Fase 2)
**Reuses**: `sanitizeUntrusted`
**Requirement**: DR-12

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes: URL fora de `allowedUrls` é removida; achado com todas as URLs inventadas sai de `achados` e sua `pergunta` vai para `lacunasExtras`; URLs duplicadas no mesmo achado ficam 1 vez; `achado` com 700 caracteres é cortado (≤ 603 com `...`); `collectSources(["a","b"],["b","c"])` → `["a","b","c"]`.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 5.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): filtro de citações contra URLs pesquisadas`

---

### T11: Prompts do pesquisador

**What**: Implementar `RESEARCHER_SYSTEM_PROMPT`, `formatFeedback`, `formatEvidence`, `buildPlannerPrompt`, `buildGapPrompt` e `buildSynthesisPrompt` com as frases obrigatórias do componente 10 do design.
**Where**: `src/lib/agents/research-prompts.ts`
**Test file**: `src/lib/agents/research-prompts.test.ts` (novo)
**Depends on**: None (usa T4 e T6 da Fase 1)
**Parallel**: sim (Fase 2)
**Reuses**: `sanitizeUntrusted`; regras de segurança de `ANALYST_SYSTEM_PROMPT` (`analyst.ts:15-23`) como modelo de texto
**Requirement**: DR-11, DR-13, DR-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes de `formatFeedback`: `undefined` → `null`; `"refazer"` → `"refazer"`; objeto → JSON; objeto circular → `"feedback ilegível"`; string de 3000 chars → ≤ 2003 chars.
- [ ] Planejador: contém `"Escreva cada query em inglês (en)"` para locale `{ idioma: "en", idiomaNome: "inglês" }`; contém `"Nunca use o domínio do e-mail como termo de busca"`; com identidade `nao_encontrada` contém a frase de "NÃO foi confirmada"; com `confirmada` não contém; `<dados_empresa>` não contém o valor de `dominio_email` do payload.
- [ ] `<feedback_juiz>` aparece em planejador e lacunas só quando `feedback !== null` (DR-17 AC2/AC4).
- [ ] Lacunas e síntese contêm `"Escreva achado e lacunas em português do Brasil"` e a regra de fontes.
- [ ] `formatEvidence` corta em `maxTotalChars` e cada texto em 1500.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 12.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): prompts de planejamento, lacunas e síntese do pesquisador`

---

### T12: Analista consome identidade e achados

**What**: Estender `MarketResearchLike` e `buildAnalystPrompt` conforme o componente 13 do design.
**Where**: `src/lib/agents/analyst.ts`
**Test file**: `src/lib/agents/analyst.test.ts`
**Depends on**: None (contrato estrutural; Fase 1 concluída)
**Parallel**: sim (Fase 2)
**Reuses**: padrão de blocos `<dados_empresa>`/`<evidencias_web>` do mesmo arquivo
**Requirement**: DR-18

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste de regressão: research sem campos novos → prompt idêntico ao gerado antes da mudança (gravar o prompt atual como fixture no teste antes de editar o código).
- [ ] Com `identidade` → contém `<identidade_empresa>` com o status; com `nao_encontrada` → contém a REGRA de não atribuir fatos de homônimos; com `confirmada` → não contém.
- [ ] Com 2 achados → `<achados_aprofundados>` com as 2 linhas e suas URLs; com `achados: []` → bloco ausente.
- [ ] Os 18 testes existentes passam sem alteração.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 5.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): analista usa identidade e achados aprofundados`

---

### T13: Screen-service grava o domínio corporativo

**What**: Passar `emailDomain: corporateEmailDomain(email)` na chamada de `buildAgentPayload` (`screen-service.ts:116`).
**Where**: `src/lib/service/screen-service.ts`
**Test file**: `src/lib/service/screen-service.test.ts`
**Depends on**: None (usa T1 e T7 da Fase 1)
**Parallel**: sim (Fase 2)
**Reuses**: `corporateEmailDomain` (T1)
**Requirement**: DR-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes: submissão com `ana@gruposilva.com.br` → `agent_payload.empresa.dominio_email === "gruposilva.com.br"` no objeto persistido; com `ana@gmail.com` → `null`.
- [ ] Os 22 testes existentes passam sem alteração.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 2.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(screener): gravar domínio corporativo do e-mail no payload`

---

### T14: Planejador LLM do pesquisador

**What**: Implementar os schemas (`perguntaPlanoSchema`, `researchPlanSchema`, `achadoBrutoSchema`, `gapAnalysisSchema`, `synthesisSchema`), o tipo `GenerateFn`, `createResearchPlanner` e `sanitizePlannedQueries` conforme o componente 11 do design.
**Where**: `src/lib/agents/research-planner.ts`
**Test file**: `src/lib/agents/research-planner.test.ts` (novo)
**Depends on**: None (usa T11 da Fase 2)
**Parallel**: sim, com T15
**Reuses**: `generateValidatedJson` (`llm-json.ts`), `RESEARCHER_SYSTEM_PROMPT` (T11)
**Requirement**: DR-11, DR-14, DR-19

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Testes com `generate` falso: `plan()` devolve o objeto validado; JSON inválido 2 vezes → lança `LlmJsonError` e `generate` foi chamado exatamente 2 vezes (DR-14 AC2); `maxOutputTokens` 8000 e `system` = `RESEARCHER_SYSTEM_PROMPT` foram passados.
- [ ] `sanitizePlannedQueries` com 7 perguntas e `max 5` → 5; query de 400 chars → 300; query só com espaços → descartada; quebras de linha viram espaço.
- [ ] Schemas rejeitam chave extra (`.strict()`).
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 7.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): planejador LLM do pesquisador com schemas validados`

---

### T15: Pesquisador — fase de identidade, seções base e concorrentes sem viés

**What**: Reestruturar `researcher.ts` para a nova assinatura (`ResearcherDeps`, `run(payload, options?)`), com a fase A (identidade, domínio, segmento/faturamento/porte), decisão de identidade, query de concorrentes nova e caminho sem `llm` (sem `aprofundamento`). Ainda sem rodadas de LLM.
**Where**: `src/lib/agents/researcher.ts`
**Test file**: `src/lib/agents/researcher.test.ts`
**Depends on**: None (usa T1, T3, T4, T5, T6, T9, T10 das fases anteriores)
**Parallel**: sim, com T14
**Reuses**: `mapResult`, `buildSection`, `sanitizeLocationPart` (renomear para `sanitizeQueryPart`), `decideIdentity`, `resolveDomainUse`, `createResearchBudget`, `collectSources`
**Requirement**: DR-01, DR-05, DR-06, DR-08, DR-09, DR-15, DR-17, DR-19

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Asserções existentes que **podem** mudar (e só estas): `LEGACY_COMPETITORS_QUERY`, `REGIONAL_COMPETITORS_QUERY` e qualquer `toHaveBeenCalledTimes` de `searchMock` — trocar pelos valores novos do design (concorrentes sem "análise de dados"/"data analytics"; +1 chamada de identidade). Registrar no commit a lista das asserções alteradas.
- [ ] Teste DR-01: com `makePayloadComLocalizacao({ cidade: "São Paulo", estado: "SP" })`, a chamada de identidade tem query `"Corp LTDA" Indústria São Paulo SP Brasil` e opções com `category: "company"`, `numResults: 8`, `userLocation: "BR"`, `contents.text.maxCharacters: 1500`.
- [ ] Teste DR-05 / caso Grupo Silva: Exa simulado devolve a homônima de tecnologia na identidade → query de concorrentes **não** contém `Grupo Silva` e é `principais empresas de Varejo em Ribeirão Preto, SP, Brasil — leading Varejo companies in Ribeirão Preto, SP, Brasil`; `identidade.status === "nao_encontrada"`.
- [ ] Teste: identidade confirmada → query de concorrentes contém o nome.
- [ ] Teste DR-09: com `dominio_email: "gruposilva.com.br"` existe exatamente 1 chamada com `includeDomains: ["gruposilva.com.br"]`, cuja query é o nome, e nenhuma query contém `gruposilva`.
- [ ] Teste DR-08 AC7: payload sem `dominio_email` → nenhuma chamada com `includeDomains` e `identidade.dominio_email.uso === "ausente"`.
- [ ] Teste DR-15 AC6: busca de identidade rejeitada → `nao_encontrada`, seções base continuam `ok`.
- [ ] Teste: sem `llm` → resultado sem `aprofundamento`, com `identidade`, e `empresa` sem `dominio_email`.
- [ ] Teste DR-17 AC1: `run(payload, { feedback: { x: 1 } })` compila e resolve.
- [ ] Teste: `resolveLocale` injetado com `{ pais: "CA", paisNome: "Canadá", … }` → `userLocation: "CA"` e `Canadá` nas queries de identidade e concorrentes.
- [ ] Gate passa: `npm run test`; contagem ≥ baseline + 8 (sem perda dos 15 testes existentes; os ajustados contam).

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): pesquisador confirma identidade e remove viés da busca de concorrentes`

---

### T16: Pesquisador — rodadas de deep research

**What**: Acrescentar ao `run` as fases B–F do design (planejador, concorrentes + rodada 1, lacunas, rodada 2, síntese), com orçamento, prazo, filtro de citações, feedback, `aprofundamento` e a linha de log.
**Where**: `src/lib/agents/researcher.ts`
**Test file**: `src/lib/agents/researcher.test.ts`
**Depends on**: T14, T15
**Reuses**: `createResearchPlanner` (T14), `build*Prompt` (T11), `filterCitations` (T10), `applyLlmVerdict` (T9), `loadDeepResearchSkill` (T3), `loadSegmentSkill`, `withDeadline` (T5)
**Requirement**: DR-04, DR-10, DR-11, DR-12, DR-13, DR-14, DR-15, DR-16, DR-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Fluxo completo (Exa e `generate` simulados): 3 chamadas LLM, `rodadas: 2`, `encerramento: "completo"`, achados com fontes, `metodologia` vinda de `loadSkill` injetado.
- [ ] DR-12: LLM cita URL não devolvida pelo Exa → URL ausente do achado e de `sources`; achado sem fonte vira lacuna.
- [ ] DR-11 AC6: `novas_buscas: []` → 2 chamadas LLM, `rodadas: 1`, `encerramento: "completo"`.
- [ ] DR-14 AC1: com `limits.maxSearches: 8`, payload sem `dominio_email`, plano de 5 perguntas e lacunas com 2 `novas_buscas` (fase A usa 4, concorrentes 1, rodada 1 só 3) → total de `search` ≤ 8 e `encerramento: "orcamento_esgotado"`; com padrão, contador nunca passa de 14 mesmo com LLM pedindo 10 perguntas e 10 novas buscas.
- [ ] DR-14 AC3: `now` falso que salta 121 000 ms após a fase A → nenhuma chamada LLM, `encerramento: "tempo_esgotado"`, seções base presentes.
- [ ] DR-15 AC5: `generate` lança no planejador → 4 seções, `identidade`, `aprofundamento.encerramento: "falha_llm"`, `rodadas: 0`, `run` não lança.
- [ ] DR-04: planejador responde `identidade_confere: "nao"` para candidato confirmado → `nao_encontrada` e query de concorrentes sem o nome.
- [ ] DR-17 AC2/AC3: com `feedback` → prompt capturado do 1º e 2º `generate` contém `<feedback_juiz>`; `feedback_aplicado: true`. Sem feedback → nenhum prompt contém o bloco.
- [ ] DR-13 AC12: identidade `nao_encontrada` → prompt do planejador contém a frase "NÃO foi confirmada".
- [ ] DR-16: `log` injetado chamado 1 vez com `buscas=`, `llm=`, `rodadas=`, `identidade=`, `encerramento=`, `ms=`; a linha não contém nome, e-mail nem domínio do lead.
- [ ] Gate passa: `npm run typecheck && npm run lint && npm run test && npm run build`; contagem ≥ baseline + 10.

**Tests**: unit
**Gate**: build

**Commit**: `feat(agents): rodadas de deep research com orçamento e citações verificadas`

---

### T17: Worker injeta o LLM no pesquisador

**What**: Passar `llm: getLlmModel()` ao `createResearcherAgent` em `analysis-worker/route.ts:55-61`.
**Where**: `src/app/api/analysis-worker/route.ts`
**Test file**: `src/app/api/analysis-worker/route.test.ts`
**Depends on**: None (usa T16 da Fase 3)
**Parallel**: sim (Fase 4)
**Reuses**: import dinâmico de `@/lib/agents/llm` já usado pelo analista no mesmo arquivo
**Requirement**: DR-11

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste: captura os `deps` passados ao mock de `createAnalysisService`, chama `deps.orchestrator.research(payload)` com `@/lib/agents/researcher`, `exa-js`, `@/lib/env` e `@/lib/agents/llm` mockados, e verifica `createResearcherAgent` chamado com `expect.objectContaining({ llm: <modelo mockado> })`.
- [ ] Testes existentes do arquivo passam sem alteração.
- [ ] Gate passa: `npm run test`.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(worker): pesquisador recebe o LLM para deep research`

---

### T18: Documentar campos no data-model

**What**: Registrar `empresa.dominio_email` no `agent_payload` e `identidade`/`aprofundamento` no `research` do `market_insights`.
**Where**: `docs/data-model.md`
**Test file**: -
**Depends on**: None (Fase 3 concluída)
**Parallel**: sim (Fase 4)
**Reuses**: seções existentes de `agent_payload` (`:152`) e `research` (`:165`)
**Requirement**: DR-07, DR-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Texto cita que `dominio_email` é `null` para provedor genérico e ausente em leads antigos.
- [ ] Texto lista os campos de `identidade` e `aprofundamento` e o enum de `encerramento`.
- [ ] Gate passa: `npm run typecheck && npm run lint && npm run test && npm run build`.

**Tests**: none
**Gate**: build

**Commit**: `docs(data-model): domínio do e-mail e deep research na pesquisa`

---

### T19: AGENTS.md §4.4 descreve o pesquisador novo

**What**: Atualizar a descrição do pipeline em §4.4 para citar a skill `docs/agents/skills/deep-research.md`, a confirmação de identidade e os limites (14 buscas, 3 LLM, 120 s).
**Where**: `AGENTS.md`
**Test file**: -
**Depends on**: None (Fase 3 concluída)
**Parallel**: sim (Fase 4)
**Reuses**: -
**Requirement**: DR-10, DR-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] §4.4 menciona: skill de deep-research, identidade (nome + segmento + local; domínio do e-mail só sinal fraco) e limites.
- [ ] Nenhuma outra seção alterada.
- [ ] Gate passa: `npm run typecheck && npm run lint && npm run test && npm run build`.

**Tests**: none
**Gate**: build

**Commit**: `docs(agents): pesquisador com deep research no AGENTS.md`

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4

Phase 1:  T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8     (paralelas)
Phase 2:  T9 | T10 | T11 | T12 | T13               (paralelas)
Phase 3:  T14 ──┐
          T15 ──┴─→ T16
Phase 4:  T17 | T18 | T19                          (paralelas)
```

Execução sugerida com agentes opencode: até 8 agentes na Fase 1, 5 na Fase 2, 2 na Fase 3 (T16 com 1 agente), 3 na Fase 4. Cada agente roda o gate da sua task; ao fim da fase, um agente integra e roda o gate Build.

---

## Parallel Groups (resumo para o despachante)

| Grupo | Tasks | Arquivos exclusivos | Pré-requisito |
| --- | --- | --- | --- |
| G1 | T1, T2, T3, T4, T5, T6, T7, T8 | `email-domain.ts`, `deep-research.md`, `research-skill.ts`, `types.ts`, `research-budget.ts`, `research-locale.ts`, `screener/agent-payload.ts`, `schemas/agent-payload.ts` (+ testes) | — |
| G2 | T9, T10, T11, T12, T13 | `identity.ts`, `citations.ts`, `research-prompts.ts`, `analyst.ts`, `screen-service.ts` (+ testes) | G1 integrado |
| G3a | T14, T15 | `research-planner.ts`; `researcher.ts` | G2 integrado |
| G3b | T16 | `researcher.ts` | T14 e T15 |
| G4 | T17, T18, T19 | `analysis-worker/route.ts`; `docs/data-model.md`; `AGENTS.md` | G3b |

---

## Task Granularity Check

| Task | Scope | Status |
| --- | --- | --- |
| T1 | 1 módulo puro (4 funções coesas) | ✅ Granular |
| T2 | 1 documento | ✅ Granular |
| T3 | 1 função + constante | ✅ Granular |
| T4 | schemas aditivos em 1 arquivo | ✅ Granular |
| T5 | 1 módulo (budget + deadline) | ✅ Granular |
| T6 | 1 função (condicional) | ✅ Granular |
| T7 | 1 campo + 1 linha do builder | ✅ Granular |
| T8 | 1 campo de schema | ✅ Granular |
| T9 | 1 módulo de pontuação (funções coesas) | ⚠️ OK (coeso, 1 arquivo) |
| T10 | 2 funções puras | ✅ Granular |
| T11 | builders de prompt em 1 arquivo | ⚠️ OK (coeso, 1 arquivo) |
| T12 | 1 função de prompt | ✅ Granular |
| T13 | 1 linha de chamada | ✅ Granular |
| T14 | schemas + 3 chamadas LLM em 1 arquivo | ⚠️ OK (coeso, 1 arquivo) |
| T15 | fase A do `run` | ✅ Granular |
| T16 | fases B–F do `run` | ⚠️ OK (cadeia única no mesmo arquivo; dividir criaria estados intermediários sem teste) |
| T17 | 1 linha de wiring | ✅ Granular |
| T18 | 1 doc | ✅ Granular |
| T19 | 1 seção de doc | ✅ Granular |

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| --- | --- | --- | --- |
| T1–T8 | None | sem setas (Fase 1) | ✅ Match |
| T9–T13 | None intra-fase (Fase 1 concluída) | sem setas (Fase 2) | ✅ Match |
| T14 | None intra-fase | sem seta de entrada | ✅ Match |
| T15 | None intra-fase | sem seta de entrada | ✅ Match |
| T16 | T14, T15 | T14 → T16, T15 → T16 | ✅ Match |
| T17–T19 | None intra-fase (Fase 3 concluída) | sem setas (Fase 4) | ✅ Match |

---

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| --- | --- | --- | --- | --- |
| T1 | Agents — módulo puro | unit | unit | ✅ OK |
| T2 | Docs | none | none | ✅ OK |
| T3 | Agents — módulo puro | unit | unit | ✅ OK |
| T4 | Types / schemas | unit | unit | ✅ OK |
| T5 | Agents — módulo puro | unit | unit | ✅ OK |
| T6 | Agents — módulo puro | unit | unit | ✅ OK |
| T7 | Types / payload | unit | unit | ✅ OK |
| T8 | Schemas | unit | unit | ✅ OK |
| T9 | Agents — módulo puro | unit | unit | ✅ OK |
| T10 | Agents — módulo puro | unit | unit | ✅ OK |
| T11 | Agents — módulo puro | unit | unit | ✅ OK |
| T12 | Agents — analyst | unit | unit | ✅ OK |
| T13 | Service | unit | unit | ✅ OK |
| T14 | Agents — research-planner | unit | unit | ✅ OK |
| T15 | Agents — researcher | unit | unit | ✅ OK |
| T16 | Agents — researcher | unit | unit | ✅ OK |
| T17 | Route | unit | unit | ✅ OK |
| T18 | Docs | none | none | ✅ OK |
| T19 | Docs | none | none | ✅ OK |

---

## Requirement → Task Map

| Requirement | Tasks |
| --- | --- |
| DR-01 | T15 |
| DR-02 | T9 |
| DR-03 | T9 |
| DR-04 | T9, T16 |
| DR-05 | T15 |
| DR-06 | T4, T9, T15 |
| DR-07 | T1, T7, T8, T13, T18 |
| DR-08 | T9, T15 |
| DR-09 | T1, T9, T15 |
| DR-10 | T2, T3, T16, T19 |
| DR-11 | T11, T14, T16, T17 |
| DR-12 | T10, T16 |
| DR-13 | T2, T4, T6, T11, T16, T18 |
| DR-14 | T5, T14, T16, T19 |
| DR-15 | T15, T16 |
| DR-16 | T16 |
| DR-17 | T11, T15, T16 |
| DR-18 | T12 |
| DR-19 | T9, T14, T15 |
