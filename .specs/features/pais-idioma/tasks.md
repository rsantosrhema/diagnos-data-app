# País e Idioma da Empresa Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Spec**: `.specs/features/pais-idioma/spec.md`
**Design**: `.specs/features/pais-idioma/design.md`
**Validation plan**: `.specs/features/pais-idioma/validation.md`
**Status**: Approved (planejamento)

---

## Regras para agentes executores (ler antes de qualquer task)

1. Leia `AGENTS.md`, a seção da sua task aqui e a seção correspondente do `design.md`. O design tem as strings e assinaturas exatas: copie, não reinvente.
2. Toque **só** os arquivos listados em `Where` e `Test file` da sua task. Se precisar mudar outro arquivo, pare e reporte ao coordenador.
3. Tasks da mesma fase **não dependem umas das outras e não compartilham arquivos**: podem rodar em paralelo. Cada agente paralelo trabalha num branch próprio criado a partir do branch da feature no início da fase (`git switch -c pais-idioma/Tn feat/pais-idioma`), faz um commit atômico e entrega o hash. O coordenador mescla os branches da fase (sem conflito, arquivos disjuntos) e roda o **gate de fase** antes de abrir a próxima.
4. Gate da task: rode o comando de teste da task (`npx vitest run <Test file>`). Gate de fase (coordenador): `npm run typecheck && npm run lint && npm run test && npm run build`.
5. Nunca apague, pule (`.skip`) ou enfraqueça teste existente. Se um teste antigo quebra por causa da sua mudança e o arquivo dele está no seu `Test file`, atualize o assert para o novo comportamento do spec; se não está, pare e reporte.
6. Commit: uma task = um commit, mensagem exatamente como em `Commit`, terminando com a linha `Co-Authored-By` que o harness indicar. Marque os checkboxes de `Done when` da task neste arquivo no mesmo commit.
7. Não faça push, não aplique migration em banco remoto, não mexa em `main`.

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md` §7 (unit tests para services, scoring, contract, schemas; testes de componente `*.test.tsx` com Vitest + Testing Library; mockar Supabase, Exa e e-mail), §12 (Definition of Done), `package.json` (`test: vitest run`, `typecheck: tsc --noEmit`, `lint: next lint`). Amostras: `src/lib/agents/researcher.test.ts`, `src/lib/repository/lead-repo.test.ts`, `src/lib/service/lead-service.test.ts`, `src/app/api/leads/route.test.ts`, `src/app/page.test.tsx`, `src/components/portal/DiagnosticPortal.test.tsx`. Baseline: medir com `npm run test` no início do Execute (contagem estática atual ≈ 754 `it`/`test`).

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Domínio puro (countries, templates, research-locale, location-label) | unit | Todos os ramos; 1:1 com os ACs citados; cada edge case listado no spec tem teste | `src/lib/geo/*.test.ts`, `src/lib/agents/*.test.ts` | `npx vitest run <arquivo>` |
| Service (lead, screen, portal, analysis, admin) | unit | Todos os ramos tocados; asserts com `pais`; repo mockado | `src/lib/service/*.test.ts` | `npx vitest run <arquivo>` |
| Agents (researcher, analyst) | unit | Queries BR idênticas, queries não-BR por idioma, fallback inglês, `userLocation`, `locale`, regras do prompt com e sem país | `src/lib/agents/*.test.ts` | `npx vitest run <arquivo>` |
| Schema / DTO | unit | Aceita válido, rejeita inválido com a chave certa em `issues`, aceita payload antigo | `src/lib/schemas/*.test.ts`, `src/lib/dto/*.test.ts` | `npx vitest run <arquivo>` |
| Route (internal) | unit | Happy BR + happy não-BR + 400 (pais, state) + omissão de `pais` | `src/app/api/leads/route.test.ts` | `npx vitest run <arquivo>` |
| Repository | unit | Colunas selecionadas, `create`/`updateLocation` com `pais`, default `BR` | `src/lib/repository/lead-repo.test.ts` | `npx vitest run <arquivo>` |
| Component / page | unit | Combobox (filtro, acento, teclado, blur, vazio) e estados do formulário (BR ↔ não-BR, validação, payload enviado) | `src/**/*.test.tsx` | `npx vitest run <arquivo>` |
| Storage do browser | unit | Lead antigo sem `pais` → `BR` | `src/lib/lead-storage.test.ts` | `npx vitest run <arquivo>` |
| Migration / docs / tipos sem lógica | none | - (build gate only) | - | gate de fase |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Fim de cada task com teste unitário (no branch da task) | `npx vitest run <Test file da task>` |
| Full | Fim de cada task antes do commit, se o tempo permitir | `npm run test` |
| Build | Fim de cada fase (coordenador, após mesclar os branches da fase) e tasks `Tests: none` | `npm run typecheck && npm run lint && npm run test && npm run build` |

Notes:
- `npm run lint` devolve só warnings antigos de fontes; o gate falha apenas com erro.
- A migration `0019` é aplicada ao Supabase local/dev pelo dono. Produção exige autorização explícita (blast radius). O código lê `pais` no `select`, então a migration precisa estar aplicada antes do deploy.
- Nesta worktree `node_modules/.bin` está incompleto: rode `npm ci` antes do primeiro gate.

---

## Execution Plan

Phases are ordered and run sequentially - each phase completes before the next begins. Dentro de cada fase **todas as tasks são independentes e paralelizáveis** (sem dependência entre si, arquivos disjuntos). As dependências apontam sempre para fases anteriores.

### Phase 1: Fundação (9 tasks paralelas)

```
T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10   (todas paralelas, sem setas)
```

### Phase 2: Domínio e serviços (6 tasks paralelas)

```
T11 | T12 | T13 | T14 | T15 | T16   (todas paralelas, sem setas)
```

### Phase 3: Integração (9 tasks paralelas)

```
T17 | T18 | T19 | T20 | T21 | T22 | T23 | T24 | T25   (todas paralelas, sem setas)
```

### Phase 4: Documentação final

```
T26
```

---

## Parallel Groups & File Ownership

| Fase | Task | Arquivos (exclusivos na fase) | Depende de (fases anteriores) |
| --- | --- | --- | --- |
| 1 | T1 | `src/lib/geo/countries.ts`, `src/lib/geo/countries.test.ts` | - |
| 1 | T2 | `supabase/migrations/0019_lead_pais.sql` | - |
| 1 | T3 | `docs/data-model.md` | - |
| 1 | T4 | `src/lib/agents/research-query-templates.ts`, `.test.ts` | - |
| 1 | T5 | `src/lib/schemas/agent-payload.ts`, `.test.ts` | - |
| 1 | T6 | `src/lib/repository/lead-repo.ts`, `.test.ts` | - |
| 1 | T7 | `src/lib/agents/types.ts`, `.test.ts` | - |
| 1 | T8 | `src/lib/lead-storage.ts`, `.test.ts` | - |
| 1 | T9 | `src/lib/dto/portal.ts`, `.test.ts` | - |
| 1 | T10 | `src/lib/service/screen-service.ts` (só a interface `GeneratePdfInput`) | - |
| 2 | T11 | `src/lib/geo/location-label.ts`, `.test.ts` | T1, T10 |
| 2 | T12 | `src/lib/service/lead-service.ts`, `.test.ts` | T6 |
| 2 | T13 | `src/lib/agents/research-locale.ts`, `.test.ts` | T1, T4, T5 |
| 2 | T14 | `src/lib/screener/agent-payload.ts`, `.test.ts`, `src/lib/service/screen-service.test.ts`, `src/lib/service/smoke-e2e-flow.test.ts` (só asserts de payload) | T1, T5 |
| 2 | T15 | `src/app/components/CountrySelect.tsx`, `CountrySelect.test.tsx` | T1 |
| 2 | T16 | `src/lib/service/portal-service.ts`, `.test.ts` | T6, T9 |
| 3 | T17 | `src/lib/schemas/lead.ts`, `lead.test.ts`, `src/app/api/leads/route.ts`, `route.test.ts` | T1, T12 |
| 3 | T18 | `src/lib/service/screen-service.ts`, `screen-service.test.ts` | T6, T10, T14 |
| 3 | T19 | `src/lib/agents/researcher.ts`, `researcher.test.ts` | T7, T13 |
| 3 | T20 | `src/lib/agents/analyst.ts`, `analyst.test.ts` | T13 |
| 3 | T21 | `src/lib/report/report-generator.ts`, `report-generator.test.ts` | T11 |
| 3 | T22 | `src/lib/service/analysis-service.ts`, `analysis-service.test.ts` | T6, T11 |
| 3 | T23 | `src/lib/service/admin-service.ts`, `admin-service.test.ts` | T6, T11 |
| 3 | T24 | `src/components/portal/DiagnosticPortal.tsx`, `DiagnosticPortal.test.tsx` | T9, T11 |
| 3 | T25 | `src/lib/api/client.ts`, `client.test.ts`, `src/app/page.tsx`, `src/app/page.test.tsx` | T8, T15 |
| 4 | T26 | `AGENTS.md` | T17, T25 |

Nota: T10 e T18 tocam `screen-service.ts` e T14 e T18 tocam `screen-service.test.ts`, mas em fases diferentes (sequenciais), nunca em paralelo.

---

## Task Breakdown

### Phase 1: Fundação

#### T1: Lista de países com idioma predominante

**What**: Criar `countries.ts` com a lista de 76 países, `IDIOMA_NOMES`, `getCountry`, `isPaisCode`, `idiomaNome`, `normalizeSearch`, `searchCountries` e `PAIS_CODES`, exatamente como em design.md › `countries.ts`.
**Where**: `src/lib/geo/countries.ts` (novo)
**Test file**: `src/lib/geo/countries.test.ts` (novo)
**Depends on**: None
**Reuses**: formato de `src/lib/localidades/estados.ts`
**Requirement**: PAIS-02, PAIS-03, PAIS-15, PAIS-16, PAIS-17

**Done when**:

- [x] `COUNTRIES.length >= 60`; códigos únicos e todos casando `^[A-Z]{2}$`.
- [x] Teste: `COUNTRIES[0].code === "BR"` e os demais em ordem `localeCompare(..., "pt-BR")` do `nome`.
- [x] Teste: `getCountry("CA")?.idioma === "en"`, `getCountry("CH")?.idioma === "de"`, `getCountry("BE")?.idioma === "nl"`, `getCountry("BR")?.idioma === "pt-BR"`, `getCountry("XX") === undefined`, `getCountry(null) === undefined`.
- [x] Teste: cobre ao menos 15 países das Américas, 15 da Europa e 10 da Ásia (contar pelos códigos da tabela do design).
- [x] Teste: todo `idioma` da lista tem entrada em `IDIOMA_NOMES`; `idiomaNome("xx") === "xx"`.
- [x] Teste: `searchCountries("canada")` contém CA; `searchCountries("EUA")`, `searchCountries("us")` e `searchCountries("Estados")` contêm US; `searchCountries("")` devolve a lista inteira; `searchCountries("zzz")` devolve `[]`.
- [x] Teste: `isPaisCode("BR") === true`, `isPaisCode("br") === false`, `isPaisCode(1) === false`.
- [x] Gate passa: `npx vitest run src/lib/geo/countries.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(geo): lista de países com idioma predominante`

---

#### T2: Migration da coluna pais em leads

**What**: Criar a migration com o SQL exato de design.md › Data Models › `leads`.
**Where**: `supabase/migrations/0019_lead_pais.sql` (novo)
**Depends on**: None
**Reuses**: estilo de `supabase/migrations/0018_lead_location.sql`
**Requirement**: PAIS-14

**Done when**:

- [x] Arquivo com `add column pais text not null default 'BR'`, `leads_pais_format_check` e `leads_state_only_br_check`.
- [ ] Se houver Supabase local rodando: `supabase db reset` (ou aplicar o arquivo) sem erro e `select pais from leads` devolve `BR` para linhas antigas. Sem Supabase local: registrar "não aplicada" no relatório da task.
- [x] Gate de fase passa (coordenador).

**Tests**: none
**Gate**: build

**Commit**: `feat(db): coluna pais em leads`

---

#### T3: Documentar pais no data-model

**What**: Adicionar `text pais "default BR, ISO alfa-2"` ao bloco `leads` do diagrama e um parágrafo curto na seção de `leads` dizendo que o idioma é derivado de `src/lib/geo/countries.ts` e que `state` é nulo fora do Brasil.
**Where**: `docs/data-model.md`
**Depends on**: None
**Reuses**: -
**Requirement**: PAIS-14, PAIS-17

**Done when**:

- [x] `grep -n "pais" docs/data-model.md` mostra a coluna no diagrama e o parágrafo.
- [x] Gate de fase passa (coordenador).

**Tests**: none
**Gate**: build

**Commit**: `docs(data-model): coluna pais em leads`

---

#### T4: Templates de query por idioma

**What**: Criar `research-query-templates.ts` com `QueryLanguage`, `QUERY_LANGUAGES`, `isQueryLanguage`, `QueryTemplate` e `QUERY_TEMPLATES` com as frases exatas da tabela de design.md › `research-query-templates.ts`.
**Where**: `src/lib/agents/research-query-templates.ts` (novo)
**Test file**: `src/lib/agents/research-query-templates.test.ts` (novo)
**Depends on**: None
**Reuses**: -
**Requirement**: PAIS-21

**Done when**:

- [x] `QUERY_LANGUAGES` é exatamente `["pt", "en", "es", "fr", "de", "it", "nl"]`.
- [x] Teste: `QUERY_TEMPLATES.en.segmento("Saúde", "Canada") === "Data maturity challenges in the Saúde segment — Canada"`.
- [x] Teste: `QUERY_TEMPLATES.en.concorrentes({ nome: "Acme", cidade: "Toronto", pais: "Canada" }) === "Acme competitors Toronto, Canada data analytics"` e, com `cidade: null`, `"Acme competitors Canada data analytics"`.
- [x] Teste: para cada idioma, `faturamento(null, P)` e `porte(null, P)` usam a variante "sem valor" e terminam em `" — " + P`; `segmento(null, P)` usa o default do idioma.
- [x] Teste: `isQueryLanguage("es") === true`, `isQueryLanguage("ja") === false`.
- [x] Gate passa: `npx vitest run src/lib/agents/research-query-templates.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): templates de query de pesquisa por idioma`

---

#### T5: pais e idioma no schema do agent payload

**What**: Adicionar `pais: z.string().nullable().optional()` e `idioma: z.string().nullable().optional()` a `empresa` em `agentPayloadSchema`.
**Where**: `src/lib/schemas/agent-payload.ts`
**Test file**: `src/lib/schemas/agent-payload.test.ts`
**Depends on**: None
**Reuses**: padrão de `cidade`/`estado` no mesmo schema
**Requirement**: PAIS-18, PAIS-19

**Done when**:

- [x] Teste: payload com `empresa.pais = "CA"` e `empresa.idioma = "en"` é aceito e preserva os valores.
- [x] Teste: payload antigo sem `pais`/`idioma` é aceito.
- [x] Teste: `empresa.pais = null` é aceito.
- [x] Gate passa: `npx vitest run src/lib/schemas/agent-payload.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(schemas): pais e idioma no agent payload`

---

#### T6: pais no repositório de leads

**What**: `LeadRow.pais?: string | null`; `findById` e `findByEmail` selecionam `pais`; `create` aceita `pais?: string` e grava `pais ?? "BR"`; `updateLocation(id, { city: string; state: string | null; pais?: string })` grava `city`, `state` e `pais ?? "BR"`.
**Where**: `src/lib/repository/lead-repo.ts`
**Test file**: `src/lib/repository/lead-repo.test.ts`
**Depends on**: None
**Reuses**: padrão atual do repo (supabase mockado)
**Requirement**: PAIS-08, PAIS-13

**Done when**:

- [x] Teste: `findById`/`findByEmail` chamam `select` com uma string que contém `pais`.
- [x] Teste: `create({ ..., pais: "CA", state: undefined })` insere `pais: "CA"` e `state: null`; sem `pais` insere `pais: "BR"`.
- [x] Teste: `updateLocation(id, { city: "Toronto", state: null, pais: "CA" })` chama `update({ city: "Toronto", state: null, pais: "CA" })`.
- [x] Teste: erro do supabase em `updateLocation` é propagado.
- [x] Gate passa: `npx vitest run src/lib/repository/lead-repo.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(leads): persistir pais no repositório`

---

#### T7: locale opcional em MarketResearch

**What**: Adicionar `locale: z.object({ pais: z.string(), idioma: z.string(), idiomaBusca: z.string() }).strict().optional()` ao `marketResearchSchema`, sem mudar campos existentes.
**Where**: `src/lib/agents/types.ts`
**Test file**: `src/lib/agents/types.test.ts`
**Depends on**: None
**Reuses**: -
**Requirement**: PAIS-24

**Done when**:

- [x] Teste: research sem `locale` continua válido.
- [x] Teste: research com `locale: { pais: "CA", idioma: "en", idiomaBusca: "en" }` é válido.
- [x] Teste: `locale` com chave extra é rejeitado (`.strict()`).
- [x] Gate passa: `npx vitest run src/lib/agents/types.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): locale opcional no resultado da pesquisa`

---

#### T8: pais no lead salvo no sessionStorage

**What**: `StoredLead.pais?: string`; `readStoredLead` devolve `pais` quando é string não vazia, senão `"BR"`.
**Where**: `src/lib/lead-storage.ts`
**Test file**: `src/lib/lead-storage.test.ts`
**Depends on**: None
**Reuses**: padrão de `city`/`state` no mesmo arquivo
**Requirement**: PAIS-08 (edge case de lead antigo no storage)

**Done when**:

- [x] Teste: lead salvo com `pais: "CA"` é lido com `pais: "CA"`.
- [x] Teste: lead salvo sem `pais` (formato antigo) é lido com `pais: "BR"`.
- [x] Gate passa: `npx vitest run src/lib/lead-storage.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): pais no lead salvo na sessão`

---

#### T9: pais no PortalDTO

**What**: Adicionar `pais: z.string().nullable().optional()` ao objeto `lead` de `portalDTOSchema`.
**Where**: `src/lib/dto/portal.ts`
**Test file**: `src/lib/dto/portal.test.ts`
**Depends on**: None
**Reuses**: padrão de `city`/`state`
**Requirement**: PAIS-31

**Done when**:

- [x] Teste: DTO com `lead.pais = "CA"` é válido; sem `pais` também.
- [x] Teste: `lead` com outra chave nova (ex.: `email`) continua rejeitado.
- [x] Gate passa: `npx vitest run src/lib/dto/portal.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(portal): pais no DTO do lead`

---

#### T10: Tipo de localização do PDF aceita país

**What**: Em `GeneratePdfInput`, trocar `location?: { city: string; state: string }` por `location?: { city: string; state: string | null; pais?: string }`. Nenhuma outra mudança no arquivo.
**Where**: `src/lib/service/screen-service.ts` (só a interface)
**Depends on**: None
**Reuses**: -
**Requirement**: PAIS-30

**Done when**:

- [x] `npm run typecheck` aponta erro só em `report-generator.ts` (`location.state.trim()` com `state` nulo) - se apontar, corrigir **nesta task** trocando para `(location.state ?? "").trim()` em `src/lib/report/report-generator.ts:697` (única exceção de arquivo permitida; T21 reescreve a função depois).
- [x] Gate de fase passa (coordenador).

**Tests**: none
**Gate**: build

**Commit**: `refactor(report): localização do PDF aceita país`

---

### Phase 2: Domínio e serviços

#### T11: Helper único de rótulo de localização

**What**: Criar `location-label.ts` com `LeadLocationLike`, `formatLocationLabel` e `toPdfLocation`, conforme design.md › `location-label.ts`.
**Where**: `src/lib/geo/location-label.ts` (novo)
**Test file**: `src/lib/geo/location-label.test.ts` (novo)
**Depends on**: T1, T10
**Reuses**: regra atual de `DiagnosticPortal.tsx:35`
**Requirement**: PAIS-29, PAIS-30

**Done when**:

- [x] Teste: `{ city: "São Paulo", state: "SP" }` (sem `pais`) → `"São Paulo/SP"`; `{ city: "São Paulo", state: "SP", pais: "BR" }` → `"São Paulo/SP"`.
- [x] Teste: `{ city: "São Paulo", state: null, pais: "BR" }` → `null`; `{ city: " ", state: "SP" }` → `null`; `null` → `null`.
- [x] Teste: `{ city: "Toronto", state: null, pais: "CA" }` → `"Toronto, Canadá"`; `{ city: "", pais: "CA" }` → `null`; `{ city: "Lugar", pais: "XX" }` → `"Lugar, XX"`.
- [x] Teste: `toPdfLocation({ city: "Toronto", state: null, pais: "CA" })` → `{ city: "Toronto", state: null, pais: "CA" }`; `toPdfLocation({ city: "", state: "SP" })` → `undefined`.
- [x] Gate passa: `npx vitest run src/lib/geo/location-label.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(geo): rótulo único de localização com país`

---

#### T12: lead-service grava pais

**What**: `createLead` aceita `pais?: string` (default `"BR"`) e `state: string | null`; repassa `pais` a `create` e a `updateLocation` nos dois caminhos de reuso (lead pendente existente e corrida `23505`).
**Where**: `src/lib/service/lead-service.ts`
**Test file**: `src/lib/service/lead-service.test.ts`
**Depends on**: T6
**Reuses**: fluxo atual
**Requirement**: PAIS-08, PAIS-13

**Done when**:

- [x] Teste: lead novo com `pais: "CA", state: null` chama `create` com `pais: "CA", state: null`.
- [x] Teste: lead novo sem `pais` chama `create` com `pais: "BR"`.
- [x] Teste: e-mail pendente existente chama `updateLocation(id, { city, state: null, pais: "CA" })` e devolve o mesmo `leadId`.
- [x] Teste: caminho `23505` com lead pendente também grava `pais`.
- [x] Teste: e-mail concluído continua 409 sem chamar `updateLocation`.
- [x] Gate passa: `npx vitest run src/lib/service/lead-service.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(leads): serviço grava pais no cadastro e no reuso`

---

#### T13: research-locale (contrato para a F2)

**What**: Criar `research-locale.ts` com `ResearchLocale`, `resolveResearchLocale` e `buildResearchLanguageInstruction`, com as regras e textos exatos de design.md › `research-locale.ts`.
**Where**: `src/lib/agents/research-locale.ts` (novo)
**Test file**: `src/lib/agents/research-locale.test.ts` (novo)
**Depends on**: T1, T4, T5
**Reuses**: `getCountry`, `idiomaNome`, `isPaisCode`, `isQueryLanguage`
**Requirement**: PAIS-19, PAIS-22, PAIS-25, PAIS-28

**Done when**:

- [x] Teste: payload sem `pais`/`idioma` → `{ pais: "BR", idioma: "pt-BR", idiomaBusca: "pt", isBrasil: true, paisNome: "Brasil" }`.
- [x] Teste: `pais: "ZZ"` → `pais: "BR"`.
- [x] Teste: `pais: "CA"`, sem `idioma` → `idioma: "en"`, `idiomaBusca: "en"`, `paisNomeBusca: "Canada"`, `idiomaNome: "inglês"`.
- [x] Teste: `pais: "JP"` → `idioma: "ja"`, `idiomaBusca: "en"` (sem template), `paisNomeBusca: "Japan"`.
- [x] Teste: `pais: "PT"` → `idioma: "pt-PT"`, `idiomaBusca: "pt"`, `paisNomeBusca: "Portugal"`.
- [x] Teste: `pais: "CA", idioma: "fr"` → usa `idioma: "fr"` do payload; `idioma: "invalido!!"` → ignora e usa `"en"`.
- [x] Teste: `buildResearchLanguageInstruction` de BR é exatamente o texto BR do design; de CA contém `"inglês (en)"`, `"Canadá"` e `"português do Brasil"`.
- [x] Gate passa: `npx vitest run src/lib/agents/research-locale.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): locale de pesquisa a partir do país do lead`

---

#### T14: pais e idioma no buildAgentPayload

**What**: `AgentPayloadInput.location.pais?: string | null`; interface `AgentPayload.empresa` ganha `pais?`/`idioma?`; o builder grava `pais = location?.pais ?? "BR"` e `idioma = getCountry(pais)?.idioma ?? "pt-BR"`. Atualizar asserts de payload exato que quebrarem em `screen-service.test.ts` e `smoke-e2e-flow.test.ts` (só acrescentar `pais`/`idioma`, nada mais).
**Where**: `src/lib/screener/agent-payload.ts`
**Test file**: `src/lib/screener/agent-payload.test.ts` (+ asserts em `src/lib/service/screen-service.test.ts`, `src/lib/service/smoke-e2e-flow.test.ts` se quebrarem)
**Depends on**: T1, T5
**Reuses**: padrão de `cidade`/`estado` no builder
**Requirement**: PAIS-17, PAIS-18

**Done when**:

- [x] Teste: `location: { cidade: "Toronto", estado: null, pais: "CA" }` → `empresa.pais === "CA"`, `empresa.idioma === "en"`.
- [x] Teste: sem `location` → `empresa.pais === "BR"`, `empresa.idioma === "pt-BR"`.
- [x] Teste: `agentPayloadSchema.safeParse(buildAgentPayload(...)).success === true` para os dois casos.
- [x] Gate passa: `npx vitest run src/lib/screener/agent-payload.test.ts src/lib/service/screen-service.test.ts src/lib/service/smoke-e2e-flow.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(screener): pais e idioma no payload dos agentes`

---

#### T15: Componente CountrySelect pesquisável

**What**: Criar o combobox `CountrySelect` conforme design.md › `CountrySelect`.
**Where**: `src/app/components/CountrySelect.tsx` (novo)
**Test file**: `src/app/components/CountrySelect.test.tsx` (novo)
**Depends on**: T1
**Reuses**: classes `rd-input`, padrão de erro de `src/app/page.tsx`
**Requirement**: PAIS-01, PAIS-02, PAIS-03

**Done when**:

- [ ] Teste: com `value="BR"` o input mostra "Brasil".
- [ ] Teste: digitar "cana" lista "Canadá"; digitar "eua" lista "Estados Unidos"; a primeira opção com texto vazio é "Brasil".
- [ ] Teste: clicar em "Canadá" chama `onChange("CA")` uma vez e fecha a lista.
- [ ] Teste: `ArrowDown` + `Enter` seleciona a opção ativa; `Escape` fecha e restaura o nome do valor atual.
- [ ] Teste: texto "zzz" mostra "Nenhum país encontrado" e não chama `onChange`.
- [ ] Teste: `blur` sem seleção restaura o nome do país atual.
- [ ] Teste: prop `error` renderiza a mensagem e o input tem `aria-invalid="true"`.
- [ ] Gate passa: `npx vitest run src/app/components/CountrySelect.test.tsx`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): select pesquisável de país`

---

#### T16: portal-service expõe pais

**What**: Incluir `pais: lead.pais ?? null` no objeto `lead` do DTO montado em `portal-service.ts` (linha ~175).
**Where**: `src/lib/service/portal-service.ts`
**Test file**: `src/lib/service/portal-service.test.ts`
**Depends on**: T6, T9
**Reuses**: padrão de `city`/`state`
**Requirement**: PAIS-31

**Done when**:

- [ ] Teste: lead com `pais: "CA"` → `dto.lead.pais === "CA"`; lead sem `pais` → `null`.
- [ ] Teste: o DTO devolvido passa em `portalDTOSchema.safeParse`.
- [ ] Gate passa: `npx vitest run src/lib/service/portal-service.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(portal): serviço expõe pais do lead`

---

### Phase 3: Integração

#### T17: leadSchema e rota de leads com pais

**What**: Em `lead.ts`, adicionar `paisSchema` e `leadSchema` com `pais` default `"BR"`, `state` opcional e `superRefine` (design.md › Lead). Na rota, passar `pais` e `state ?? null` ao serviço. Os dois arquivos mudam juntos porque `state` opcional quebra o tipo da rota.
**Where**: `src/lib/schemas/lead.ts`
**Test file**: `src/lib/schemas/lead.test.ts`, `src/app/api/leads/route.test.ts` (+ `src/app/api/leads/route.ts`)
**Depends on**: T1, T12
**Reuses**: `stateSchema`, `citySchema`
**Requirement**: PAIS-08, PAIS-09, PAIS-10, PAIS-11, PAIS-12

**Done when**:

- [ ] Teste schema: BR com `state: "SP"` válido; corpo sem `pais` com `state: "SP"` válido e `data.pais === "BR"`.
- [ ] Teste schema: `pais: "CA"` sem `state` válido; `pais: "CA"` com `state: "SP"` inválido em `state`; `pais: "BR"` sem `state` inválido em `state`; `pais: "XX"` inválido em `pais`; `pais: "ca"` inválido.
- [ ] Teste schema: chave desconhecida continua rejeitada (`.strict()`).
- [ ] Teste rota: POST CA válido → 201 e serviço chamado com `pais: "CA", state: null`; POST com `pais: "XX"` → 400 com `issues.pais`; POST CA com `state` → 400 com `issues.state`; POST sem chave interna → 401.
- [ ] `npm run typecheck` sem erro.
- [ ] Gate passa: `npx vitest run src/lib/schemas/lead.test.ts src/app/api/leads/route.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(leads): validar pais e estado condicional na borda`

---

#### T18: screen-service leva pais ao payload

**What**: Nas três atribuições de `location` em `submitScreener`, incluir `pais: lead.pais ?? "BR"` (caminho de criação por fallback: `pais: "BR"`), para que `buildAgentPayload` receba o país.
**Where**: `src/lib/service/screen-service.ts`
**Test file**: `src/lib/service/screen-service.test.ts`
**Depends on**: T6, T10, T14
**Reuses**: fluxo atual de `location`
**Requirement**: PAIS-18

**Done when**:

- [ ] Teste: lead resolvido por `leadId` com `pais: "CA"` → payload persistido tem `empresa.pais === "CA"` e `empresa.idioma === "en"`.
- [ ] Teste: lead sem `pais` (linha antiga) → `empresa.pais === "BR"`, `empresa.idioma === "pt-BR"`.
- [ ] Teste: fallback por e-mail que cria lead → `empresa.pais === "BR"`.
- [ ] Gate passa: `npx vitest run src/lib/service/screen-service.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(screener): pais do lead no payload dos agentes`

---

#### T19: Pesquisador busca no idioma e no país

**What**: Aplicar as quatro mudanças de design.md › Pesquisador (alteração mínima). Nada além disso em `researcher.ts`.
**Where**: `src/lib/agents/researcher.ts`
**Test file**: `src/lib/agents/researcher.test.ts`
**Depends on**: T7, T13
**Reuses**: `sanitizeLocationPart`, `QUERY_TEMPLATES`, `resolveResearchLocale`
**Requirement**: PAIS-20, PAIS-21, PAIS-22, PAIS-23, PAIS-24, PAIS-28

**Done when**:

- [ ] Teste: payload antigo (sem `pais`) gera as quatro queries **idênticas** às de hoje (copiar as strings esperadas dos testes atuais; com e sem cidade/UF).
- [ ] Teste: `pais: "CA"`, `cidade: "Toronto"` → queries `"Data maturity challenges in the <segmento> segment — Canada"`, ... e concorrentes `"<nome> competitors Toronto, Canada data analytics"`.
- [ ] Teste: `pais: "MX"` → queries em espanhol terminando em `" — Mexico"`.
- [ ] Teste: `pais: "JP"` → queries em inglês com `"Japan"`.
- [ ] Teste: toda chamada a `exa.search` recebe `expect.objectContaining({ userLocation: "CA" })` (e `"BR"` no payload antigo).
- [ ] Teste: `research.locale` é `{ pais: "CA", idioma: "en", idiomaBusca: "en" }` e passa em `marketResearchSchema.shape.locale`.
- [ ] Teste: cidade com `\n` e caracteres de controle chega à query em uma linha só, sem os caracteres.
- [ ] Gate passa: `npx vitest run src/lib/agents/researcher.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): pesquisador busca no idioma e no país do lead`

---

#### T20: Analista com regra de idioma e concorrentes no país

**What**: Adicionar as regras de design.md › Analista em `buildAnalystPrompt`; a regra BR de cidade/UF só vale quando `locale.isBrasil`.
**Where**: `src/lib/agents/analyst.ts`
**Test file**: `src/lib/agents/analyst.test.ts`
**Depends on**: T13
**Reuses**: padrão `instrucoes.push`
**Requirement**: PAIS-26, PAIS-27, PAIS-28

**Done when**:

- [ ] Teste: payload CA → prompt contém `"podem estar em inglês"` e `"português do Brasil"`.
- [ ] Teste: payload CA com cidade → prompt contém a regra de "mesma cidade e país"; sem cidade → não contém.
- [ ] Teste: payload BR (antigo) → prompt **não** contém a regra de idioma e mantém a regra de cidade/UF atual quando há cidade e estado.
- [ ] Teste: payload CA não contém a regra BR de "cidade/UF".
- [ ] Gate passa: `npx vitest run src/lib/agents/analyst.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(agents): analista escreve em pt-BR com evidências em outro idioma`

---

#### T21: PDF usa o rótulo único de localização

**What**: `locationLabel` em `report-generator.ts` passa a devolver `formatLocationLabel(location)`.
**Where**: `src/lib/report/report-generator.ts`
**Test file**: `src/lib/report/report-generator.test.ts`
**Depends on**: T11
**Reuses**: `formatLocationLabel`
**Requirement**: PAIS-29, PAIS-30

**Done when**:

- [ ] Teste: `location: { city: "São Paulo", state: "SP" }` → capa contém `"São Paulo/SP"` (teste atual continua verde).
- [ ] Teste: `location: { city: "Toronto", state: null, pais: "CA" }` → capa contém `"Toronto, Canadá"`.
- [ ] Teste: sem `location` → nenhum item de localização (teste atual).
- [ ] Gate passa: `npx vitest run src/lib/report/report-generator.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(report): localização com país na capa do PDF`

---

#### T22: analysis-service monta localização com país

**What**: `resolveLocation` passa a devolver `toPdfLocation(lead)`.
**Where**: `src/lib/service/analysis-service.ts`
**Test file**: `src/lib/service/analysis-service.test.ts`
**Depends on**: T6, T11
**Reuses**: `toPdfLocation`
**Requirement**: PAIS-30

**Done when**:

- [ ] Teste: lead CA com cidade → `generatePdf` recebe `location: { city: "Toronto", state: null, pais: "CA" }`.
- [ ] Teste: lead BR com cidade/UF → `location: { city, state, pais: "BR" }`.
- [ ] Teste: falha do `findById` continua não bloqueando o PDF (teste atual).
- [ ] Gate passa: `npx vitest run src/lib/service/analysis-service.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analysis): localização com país no PDF do worker`

---

#### T23: admin-service monta localização com país

**What**: Trocar o cálculo de `location` (linha ~197) por `toPdfLocation(lead)`.
**Where**: `src/lib/service/admin-service.ts`
**Test file**: `src/lib/service/admin-service.test.ts`
**Depends on**: T6, T11
**Reuses**: `toPdfLocation`
**Requirement**: PAIS-30

**Done when**:

- [ ] Teste: lead CA com cidade → `generatePdf` recebe `location: { city: "Toronto", state: null, pais: "CA" }`.
- [ ] Teste: lead BR sem cidade → sem `location`.
- [ ] Gate passa: `npx vitest run src/lib/service/admin-service.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(admin): localização com país no PDF do painel`

---

#### T24: Portal usa o rótulo único de localização

**What**: Remover `formatLocation` local de `DiagnosticPortal.tsx` e usar `formatLocationLabel(lead)`.
**Where**: `src/components/portal/DiagnosticPortal.tsx`
**Test file**: `src/components/portal/DiagnosticPortal.test.tsx`
**Depends on**: T9, T11
**Reuses**: `formatLocationLabel`
**Requirement**: PAIS-29, PAIS-30

**Done when**:

- [ ] Teste: lead `{ city: "São Paulo", state: "SP" }` mostra "São Paulo/SP" (modos `public` e `manager`).
- [ ] Teste: lead `{ city: "Toronto", state: null, pais: "CA" }` mostra "Toronto, Canadá".
- [ ] Teste: lead sem localização não mostra a linha.
- [ ] Gate passa: `npx vitest run src/components/portal/DiagnosticPortal.test.tsx`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(portal): localização com país no portal`

---

#### T25: Landing com campo País e Estado condicional

**What**: `LeadInput` (`client.ts`) ganha `pais: string` e `state?: string`; `page.tsx` integra `CountrySelect`, `handleCountryChange`, render condicional, validação e submit conforme design.md › Landing. Os dois arquivos mudam juntos porque `pais` obrigatório em `LeadInput` quebra o tipo de `page.tsx`.
**Where**: `src/app/page.tsx`
**Test file**: `src/app/page.test.tsx`, `src/lib/api/client.test.ts` (+ `src/lib/api/client.ts`)
**Depends on**: T8, T15
**Reuses**: fluxo UF → IBGE atual, `CountrySelect`
**Requirement**: PAIS-01, PAIS-04, PAIS-05, PAIS-06, PAIS-07, PAIS-08

**Done when**:

- [ ] Teste: ao carregar, campo País mostra "Brasil" e Estado/Cidade aparecem como hoje.
- [ ] Teste: escolher "Canadá" esconde o select de Estado, limpa a Cidade e mostra Cidade como `input` de texto.
- [ ] Teste: voltar para "Brasil" mostra Estado de novo com Cidade vazia.
- [ ] Teste: enviar Canadá sem Cidade mostra "Informe a cidade" e não chama `submitLead`.
- [ ] Teste: enviar Canadá com "Toronto" chama `submitLead` com `pais: "CA"`, `city: "Toronto"` e sem `state` (ou `state: undefined`); `sessionStorage` recebe `pais: "CA"`.
- [ ] Teste: enviar Brasil completo chama `submitLead` com `pais: "BR"`, `state: "SP"` (testes atuais continuam verdes).
- [ ] Teste client: `submitLead` envia `pais` no corpo para `/public-proxy/leads`.
- [ ] `npm run typecheck` sem erro.
- [ ] Gate passa: `npx vitest run src/app/page.test.tsx src/lib/api/client.test.ts`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): campo país no cadastro com estado só para o Brasil`

---

### Phase 4: Documentação final

#### T26: AGENTS.md cita o país do lead

**What**: Em `AGENTS.md` §1 (item 1, landing) incluir "país" na lista de campos do formulário; em §4.4 acrescentar uma frase: o pesquisador usa `resolveResearchLocale` (`src/lib/agents/research-locale.ts`) para buscar no idioma predominante do país do lead, e o relatório continua em pt-BR.
**Where**: `AGENTS.md`
**Depends on**: T17, T25
**Reuses**: -
**Requirement**: PAIS-15, PAIS-25

**Done when**:

- [ ] `grep -n "país\|research-locale" AGENTS.md` mostra as duas mudanças.
- [ ] Gate de fase passa: `npm run typecheck && npm run lint && npm run test && npm run build`.

**Tests**: none
**Gate**: build

**Commit**: `docs(agents): país do lead e pesquisa no idioma do país`

---

## Phase Execution Map

Dependências entre fases (todas apontam para trás; dentro da fase não há setas):

```
Phase 1 -> Phase 2 -> Phase 3 -> Phase 4

T1 -> T11
T10 -> T11
T6 -> T12
T1 -> T13
T4 -> T13
T5 -> T13
T1 -> T14
T5 -> T14
T1 -> T15
T6 -> T16
T9 -> T16
T12 -> T17
T1 -> T17
T14 -> T18
T6 -> T18
T10 -> T18
T13 -> T19
T7 -> T19
T13 -> T20
T11 -> T21
T11 -> T22
T6 -> T22
T11 -> T23
T6 -> T23
T11 -> T24
T9 -> T24
T15 -> T25
T8 -> T25
T17 -> T26
T25 -> T26
```

Sugestão de lotes para agentes opencode: Fase 1 = até 10 agentes em paralelo (T1–T10); Fase 2 = 6 agentes (T11–T16); Fase 3 = 9 agentes (T17–T25); Fase 4 = 1 agente. Tasks de maior risco (merecem modelo mais capaz ou revisão extra): T15 (combobox), T19 (pesquisador; costura com F2), T25 (formulário).

---

## Task Granularity Check

| Task | Scope | Status |
| --- | --- | --- |
| T1 | 1 módulo de dados + funções puras | ✅ Granular |
| T2 | 1 migration | ✅ Granular |
| T3 | 1 doc | ✅ Granular |
| T4 | 1 módulo de templates | ✅ Granular |
| T5 | 1 schema | ✅ Granular |
| T6 | 1 repositório | ✅ Granular |
| T7 | 1 campo de schema | ✅ Granular |
| T8 | 1 função de storage | ✅ Granular |
| T9 | 1 campo de DTO | ✅ Granular |
| T10 | 1 interface | ✅ Granular |
| T11 | 1 módulo (2 funções coesas) | ✅ Granular |
| T12 | 1 serviço | ✅ Granular |
| T13 | 1 módulo (2 funções coesas) | ✅ Granular |
| T14 | 1 builder (+ asserts dependentes) | ⚠️ OK (asserts de payload quebram junto) |
| T15 | 1 componente | ✅ Granular |
| T16 | 1 serviço | ✅ Granular |
| T17 | schema + rota | ⚠️ OK (acoplados pelo tipo de `state`) |
| T18 | 1 serviço | ✅ Granular |
| T19 | 1 agente | ✅ Granular |
| T20 | 1 agente | ✅ Granular |
| T21 | 1 função | ✅ Granular |
| T22 | 1 função | ✅ Granular |
| T23 | 1 trecho | ✅ Granular |
| T24 | 1 componente | ✅ Granular |
| T25 | página + tipo do cliente | ⚠️ OK (acoplados pelo tipo `LeadInput`) |
| T26 | 1 doc | ✅ Granular |

## Diagram-Definition Cross-Check

Nenhuma task depende de outra da mesma fase; os diagramas de fase não têm setas e todas as dependências são para fases anteriores (mapa acima).

| Task | Depends On (task body) | Diagram Shows | Status |
| --- | --- | --- | --- |
| T1–T10 | None | sem setas na Fase 1 | ✅ Match |
| T11 | T1, T10 | T1 -> T11, T10 -> T11 (mapa) | ✅ Match |
| T12 | T6 | T6 -> T12 | ✅ Match |
| T13 | T1, T4, T5 | T1/T4/T5 -> T13 | ✅ Match |
| T14 | T1, T5 | T1/T5 -> T14 | ✅ Match |
| T15 | T1 | T1 -> T15 | ✅ Match |
| T16 | T6, T9 | T6/T9 -> T16 | ✅ Match |
| T17 | T1, T12 | T1/T12 -> T17 | ✅ Match |
| T18 | T6, T10, T14 | T6/T10/T14 -> T18 | ✅ Match |
| T19 | T7, T13 | T7/T13 -> T19 | ✅ Match |
| T20 | T13 | T13 -> T20 | ✅ Match |
| T21 | T11 | T11 -> T21 | ✅ Match |
| T22 | T6, T11 | T6/T11 -> T22 | ✅ Match |
| T23 | T6, T11 | T6/T11 -> T23 | ✅ Match |
| T24 | T9, T11 | T9/T11 -> T24 | ✅ Match |
| T25 | T8, T15 | T8/T15 -> T25 | ✅ Match |
| T26 | T17, T25 | T17/T25 -> T26 | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| --- | --- | --- | --- | --- |
| T1 | Domínio puro | unit | unit | ✅ OK |
| T2 | Migration | none | none | ✅ OK |
| T3 | Docs | none | none | ✅ OK |
| T4 | Domínio puro | unit | unit | ✅ OK |
| T5 | Schema | unit | unit | ✅ OK |
| T6 | Repository | unit | unit | ✅ OK |
| T7 | Schema | unit | unit | ✅ OK |
| T8 | Storage do browser | unit | unit | ✅ OK |
| T9 | DTO | unit | unit | ✅ OK |
| T10 | Tipo sem lógica | none | none | ✅ OK |
| T11 | Domínio puro | unit | unit | ✅ OK |
| T12 | Service | unit | unit | ✅ OK |
| T13 | Domínio puro | unit | unit | ✅ OK |
| T14 | Domínio (builder) | unit | unit | ✅ OK |
| T15 | Component | unit | unit | ✅ OK |
| T16 | Service | unit | unit | ✅ OK |
| T17 | Schema + Route | unit | unit | ✅ OK |
| T18 | Service | unit | unit | ✅ OK |
| T19 | Agent | unit | unit | ✅ OK |
| T20 | Agent | unit | unit | ✅ OK |
| T21 | Report (render) | unit | unit | ✅ OK |
| T22 | Service | unit | unit | ✅ OK |
| T23 | Service | unit | unit | ✅ OK |
| T24 | Component | unit | unit | ✅ OK |
| T25 | Page + client | unit | unit | ✅ OK |
| T26 | Docs | none | none | ✅ OK |
