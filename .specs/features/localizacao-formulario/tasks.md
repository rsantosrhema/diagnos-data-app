# Localização no formulário inicial — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras para quem executa: `.specs/features/perfil-negocio/execution-plan.md` §0. Cada task diz a **Lane** dona. Ordem na lane C: T1 → T19 → T2 → T3 → T4.

---

**Design**: `.specs/features/localizacao-formulario/design.md`
**Status**: Draft

---

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Geo (países) | unit | ~250 países; confirmados preservados; busca | `src/lib/geo/countries.test.ts` | `npx vitest run src/lib/geo` |
| Service localidades | unit (fetch e `csc` mockados) | LOC-13..17; cache 24 h e 300 chaves com relógio falso | `src/lib/service/localidades-service.test.ts` | `npx vitest run src/lib/service/localidades-service.test.ts` |
| Routes | unit | 400/401/502/200 por modo; cabeçalho de cache | `src/app/api/localidades/route.test.ts`, `src/app/api/leads/route.test.ts` | `npx vitest run src/app/api/localidades src/app/api/leads` |
| Schema + service de lead | unit | LOC-19..23 | `src/lib/schemas/lead.test.ts`, `src/lib/service/lead-service.test.ts` | `npx vitest run src/lib/schemas/lead.test.ts src/lib/service/lead-service.test.ts` |
| Componentes e landing | unit (Testing Library) | LOC-01..12, LOC-28 | `src/app/components/*.test.tsx`, `src/app/page.test.tsx` | `npx vitest run src/app/components src/app/page.test.tsx` |
| Agentes | unit | LOC-25..27 | `src/lib/agents/{identity,researcher,analyst}.test.ts` | `npx vitest run src/lib/agents` |
| Bandeiras, `package.json`, `next.config.js`, migration | none | build gate + smoke | - | build gate |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <test file da task> && npm run typecheck` |
| Full | Fim de cada lane | `npm run typecheck && npm run lint && npm run test` |
| Build | Fim da lane C e da onda | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Dados e API (onda 1, lanes A e C)

```
T1 → T19
T19 → T2
T19 → T3
T3 → T4
T5
T6
T7
```

### Phase 2: Landing e lead (onda 2, lanes G, D, F)

```
T8 → T9
T10 → T13
T11 → T13
T12 → T13
T14 → T20
T15
T16
```

### Phase 3: Pesquisa e análise (onda 3, lanes J e K)

```
T17
T18
```

---

## Task Breakdown

### T1: Dependências e tracing do build

**Lane**: C
**What**: Adicionar `@countrystatecity/countries@3.0.1` e `countries-list@3.4.1` (dev), script `geo:countries`, e o `outputFileTracingIncludes` da rota `/api/localidades`.
**Where**: `package.json`
**Depends on**: None
**Requirement**: LOC-18

**Done when**:
- [x] `package.json`, `package-lock.json` e `next.config.js` alterados no mesmo commit; versões exatas (sem `^`) (`next.config.mjs` é o nome real do arquivo no repo)
- [x] `npm ls @countrystatecity/countries` mostra 3.0.1; `npm run build` verde

**Tests**: none
**Gate**: build
**Commit**: `build(deps): dataset de localidades server-side`

---

### T19: Lista de ~250 países gerada

**Lane**: C
**What**: Script `scripts/generate-countries.mjs`, arquivo gerado `src/lib/geo/countries-data.ts` e `countries.ts` consumindo-o (design → "Lista de países").
**Where**: `src/lib/geo/countries.ts`
**Test file**: `src/lib/geo/countries.test.ts`
**Depends on**: T1
**Requirement**: LOC-02

**Test cases**:
- `COUNTRIES.length >= 240`; `COUNTRIES[0].code === "BR"`; demais em ordem `localeCompare("pt-BR")`.
- Os 76 países confirmados mantêm `nome` e `idioma` atuais (ex.: `US` → "Estados Unidos"/`en`; `BE` → `nl`).
- País não confirmado (`JP`) tem `idioma` "ja" e nome PT "Japão".
- `searchCountries("eua")` → `US` primeiro; `searchCountries("japao")` → `JP`.
- `PAIS_CODES` sem duplicatas.

**Done when**:
- [x] `scripts/generate-countries.mjs` e `src/lib/geo/countries-data.ts` no mesmo commit; rodar `npm run geo:countries` duas vezes não gera diff
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(geo): lista completa de países com idioma principal`

---

### T2: Bandeiras SVG locais

**Lane**: C
**What**: Copiar SVGs 4x3 do `flag-icons@7.6.0` para `public/flags/4x3/` (todos os códigos de `GENERATED_COUNTRIES`) e `public/flags/LICENSE`.
**Where**: `public/flags/4x3/` (novo)
**Depends on**: T19
**Requirement**: LOC-01

**Done when**:
- [x] Um SVG por código existente no pacote; lista dos ausentes no corpo do commit (nenhum ausente: 250 de 250)
- [x] `public/flags/LICENSE` com a licença MIT do flag-icons

**Tests**: none
**Gate**: build
**Commit**: `feat(geo): bandeiras SVG dos países`

---

### T3: Subdivisões e cidades no service

**Lane**: C
**What**: `listSubdivisions`, `listCities`, cache com limite (design).
**Where**: `src/lib/service/localidades-service.ts`
**Test file**: `src/lib/service/localidades-service.test.ts`
**Depends on**: T19
**Requirement**: LOC-13, LOC-14, LOC-17

**Test cases**:
- BR → 27 subdivisões de `ESTADOS`, `csc` não chamado.
- US com `csc` mockado devolvendo `[{iso2:"ca",name:"California"},{iso2:"CA",name:"California"},{iso2:"??",name:"X"}]` → `[{ codigo: "CA", nome: "California" }]`.
- Cidades deduplicadas e ordenadas; BR usa IBGE; IBGE falhando → `csc.getCitiesOfState("BR","SP")`.
- Cache: segunda chamada não chama `csc`; após 24 h (relógio falso: 86_400_000 ms + 1) chama de novo; em exatamente 86_400_000 ms ainda usa cache.
- 301ª chave remove a mais antiga.
- `csc` lançando → `LocalidadesServiceError` 502.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(localidades): estados e cidades de qualquer país`

---

### T4: Rota interna de localidades com país e estado

**Lane**: C
**What**: Modos `pais` e `pais+estado` na rota (design).
**Where**: `src/app/api/localidades/route.ts`
**Test file**: `src/app/api/localidades/route.test.ts`
**Depends on**: T3
**Requirement**: LOC-13, LOC-14, LOC-15, LOC-16, LOC-18

**Test cases**:
- `?uf=SP` → `{ municipios }` (inalterado); `?pais=AR` → `{ subdivisoes }`; `?pais=AR&estado=b` → `{ cidades }` com `estado` normalizado `B`.
- `?pais=ZZ` → 400; `?pais=AR&estado=../x` → 400; sem chave interna → 401; service 502 → 502.
- Resposta 200 com `cache-control: public, max-age=86400`.
- Nenhum arquivo em `src/app/**` ou `src/components/**` (fora de `src/app/api/**`) importa `@countrystatecity/countries` (teste lê os arquivos com `fs` e procura o especificador).

**Done when**:
- [x] Test cases passando; `npm run build` verde

**Tests**: unit
**Gate**: build
**Commit**: `feat(api): localidades por país e estado`

---

### T5: Migration — estado de qualquer país

**Lane**: A
**What**: Bloco "2. Subdivisão de qualquer país" do contrato §1.1 em `0022_perfil_negocio.sql`.
**Where**: `supabase/migrations/0022_perfil_negocio.sql`
**Depends on**: None
**Requirement**: LOC-20, LOC-23

**Done when**:
- [x] Bloco escrito literalmente; leads BR existentes continuam válidos (UF casa o padrão)

**Tests**: none
**Gate**: build
**Commit**: `feat(db): estado e nome do estado para qualquer país`

---

### T6: `state_name` no repositório de leads

**Lane**: A
**What**: `create`/`updateLocation` aceitam `stateName`; `LeadRow.state_name` e `select` (contrato §1.4).
**Where**: `src/lib/repository/lead-repo.ts`
**Test file**: `src/lib/repository/lead-repo.test.ts`
**Depends on**: None
**Requirement**: LOC-20, LOC-24

**Test cases**:
- `create({ ..., stateName: "Buenos Aires" })` insere `state_name: "Buenos Aires"`; sem `stateName` → `null`.
- `updateLocation` grava `state_name`.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(repo): nome do estado do lead`

---

### T7: `estado_nome` no payload, `stateName` no cliente e no storage

**Lane**: A
**What**: `estado_nome` em `agentPayloadSchema`/`AgentPayload`, `location.estadoNome` em `buildAgentPayload`; `StoredLead.stateName` em `src/lib/lead-storage.ts`; `LeadInput.stateName?` e `LeadInput.cityManual?: true` em `src/lib/api/client.ts`.
**Where**: `src/lib/screener/agent-payload.ts`
**Test file**: `src/lib/screener/agent-payload.test.ts`, `src/lib/lead-storage.test.ts`
**Depends on**: None
**Requirement**: LOC-24

**Test cases**:
- `buildAgentPayload({ location: { cidade: "La Plata", estado: "B", estadoNome: "Buenos Aires", pais: "AR" } })` → `empresa.estado_nome: "Buenos Aires"`; sem `estadoNome` → `null`.
- `readStoredLead` devolve `stateName` quando presente e `""` quando ausente.

**Done when**:
- [x] `src/lib/schemas/agent-payload.ts`, `src/lib/lead-storage.ts` e `src/lib/api/client.ts` alterados no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(payload): nome do estado para os agentes`

---

### T8: Schema do lead com estado de qualquer país

**Lane**: G
**What**: `leadSchema` conforme LOC-19.
**Where**: `src/lib/schemas/lead.ts`
**Test file**: `src/lib/schemas/lead.test.ts`
**Depends on**: None
**Requirement**: LOC-19

**Test cases**:
- BR sem `state` → erro; BR com `state: "XX"` → erro; BR `"sp"` → `"SP"`.
- AR com `state: "b"` → `"B"`; AR sem `state` → ok; `state: "A/B"` → erro.
- `stateName: "<x>"` → erro; `cityManual: true` ok; `cityManual: false` → erro (literal).
- `pais: "JP"` → ok (lista expandida).

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(schemas): estado do lead para qualquer país`

---

### T9: Validação de estado e cidade no lead service

**Lane**: G
**What**: Algoritmo do design no `createLead` e injeção em `/api/leads`.
**Where**: `src/lib/service/lead-service.ts`
**Test file**: `src/lib/service/lead-service.test.ts`, `src/app/api/leads/route.test.ts`
**Depends on**: T8
**Requirement**: LOC-20, LOC-21, LOC-22, LOC-23

**Test cases**:
- AR, subs `[{B, Buenos Aires}]`, `state: "B"`, `stateName: "Outro"` → grava `stateName: "Buenos Aires"`.
- AR `state: "X"` → 400 "Estado inválido para o país"; sem `state` → 400 "Informe o estado".
- Cidade "la plata" com lista `["La Plata"]` → grava "La Plata"; "Atlantis" → 400 "Cidade inválida para o estado"; "Atlantis" com `cityManual: true` (AR) → grava "Atlantis".
- BR com `cityManual: true` → 400 "Selecione a cidade da lista".
- `listSubdivisions` rejeita → aceita `state`/`stateName` do cliente; `listCities` rejeita → aceita cidade.
- País com subs `[]` → `state: null`, `stateName: null`.
- Lead existente (reuso por e-mail) recebe os mesmos valores via `updateLocation`.

**Done when**:
- [ ] `src/app/api/leads/route.ts` alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(leads): valida estado e cidade contra as listas do país`

---

### T10: Cliente de localidades

**Lane**: G
**What**: `getSubdivisions`, `getCities`.
**Where**: `src/lib/api/localidades-client.ts` (novo)
**Test file**: `src/lib/api/localidades-client.test.ts` (novo)
**Depends on**: None
**Requirement**: LOC-03, LOC-05

**Test cases**:
- `getCities("BR","SP")` → `/api/public-proxy/localidades?uf=SP`; `getCities("AR","B")` → `?pais=AR&estado=B`.
- Resposta sem `subdivisoes` array → `ApiError` 502.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api-client): estados e cidades por país`

---

### T11: `SearchableCombobox`

**Lane**: G
**What**: Componente do design.
**Where**: `src/app/components/SearchableCombobox.tsx` (novo)
**Test file**: `src/app/components/SearchableCombobox.test.tsx` (novo)
**Depends on**: None
**Requirement**: LOC-04, LOC-05, LOC-11, LOC-28

**Test cases**:
- ARIA: `role="combobox"`, `aria-expanded` alterna, `aria-activedescendant` acompanha ↑/↓; Enter seleciona; Esc fecha.
- Busca "ca" em `[{value:"CA",label:"California",hint:"CA"},{value:"NC",label:"North Carolina",hint:"NC"}]` → California primeiro.
- Busca "sao paulo" casa "São Paulo".
- 1065 opções → no máximo 50 `role="option"` renderizadas.
- Valor selecionado exibe "CA — California".

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(ui): combobox pesquisável acessível`

---

### T12: Bandeira no seletor de país

**Lane**: G
**What**: `<img>` da bandeira nas opções e no valor selecionado.
**Where**: `src/app/components/CountrySelect.tsx`
**Test file**: `src/app/components/CountrySelect.test.tsx`
**Depends on**: None
**Requirement**: LOC-01

**Test cases**:
- Opção "Brasil" contém `img[src="/flags/4x3/br.svg"]` com `alt=""`; valor selecionado mostra a bandeira.

**Done when**:
- [ ] Test cases passando; testes atuais do componente verdes

**Tests**: unit
**Gate**: quick
**Commit**: `feat(ui): bandeira no seletor de país`

---

### T13: Landing com país/estado lado a lado e cidade pesquisável

**Lane**: G
**What**: Layout e fluxo do design em `page.tsx`.
**Where**: `src/app/page.tsx`
**Test file**: `src/app/page.test.tsx` (novo se não existir)
**Depends on**: T10, T11, T12
**Requirement**: LOC-03, LOC-05, LOC-06, LOC-07, LOC-08, LOC-09, LOC-10, LOC-28

**Test cases**:
- Escolher AR → `getSubdivisions("AR")`; escolher "B" → `getCities("AR","B")`; selecionar cidade; submit envia `state: "B"`, `stateName: "Buenos Aires"`.
- Trocar país limpa estado e cidade; trocar estado limpa cidade.
- Subdivisões `[]` → sem campo de estado e cidade em texto.
- `getCities` rejeita → cidade em texto.
- AR: link "Minha cidade não está na lista" → texto livre e `cityManual: true` no submit; BR: link ausente.
- Resposta atrasada de cidades de um estado anterior é ignorada.
- País e Estado dentro do mesmo contêiner com classe `md:grid-cols-2`; Cidade fora dele.
- `sessionStorage` recebe `state` e `stateName`.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(landing): país, estado e cidade de qualquer país com busca`

---

### T14: Atribuição ODbL no rodapé

**Lane**: G
**What**: Linha de atribuição no `SiteFooter`.
**Where**: `src/app/components/PageShell.tsx`
**Test file**: `src/app/components/PageShell.test.tsx` (novo se não existir)
**Depends on**: None
**Requirement**: LOC-12

**Test cases**:
- Rodapé contém "ODbL 1.0" e link para `https://github.com/dr5hn/countries-states-cities-database` com `rel="noopener noreferrer"`.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(ui): atribuição dos dados de localidades`

---

### T20: Página de créditos

**Lane**: G
**What**: `/creditos` (design) e link "Créditos" no rodapé.
**Where**: `src/app/creditos/page.tsx` (novo)
**Test file**: `src/app/creditos/page.test.tsx` (novo)
**Depends on**: T14
**Requirement**: LOC-29, LOC-12

**Test cases**:
- Página lista IBGE, "Countries States Cities Database", "ODbL 1.0" (com link para opendatacommons.org) e "flag-icons" com "MIT".
- Rodapé tem link `href="/creditos"`.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(ui): página de créditos e licenças de dados`

---

### T15: Nome do estado no payload do diagnóstico

**Lane**: D
**What**: `screen-service` lê `lead.state_name` e passa `estadoNome` a `buildAgentPayload`.
**Where**: `src/lib/service/screen-service.ts`
**Test file**: `src/lib/service/screen-service.test.ts`
**Depends on**: None
**Requirement**: LOC-24

**Test cases**:
- Lead AR com `state: "B"`, `state_name: "Buenos Aires"` → payload `estado: "B"`, `estado_nome: "Buenos Aires"`.
- Lead BR antigo sem `state_name` → `estado_nome: null`.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(screener): estado do lead de qualquer país no payload`

---

### T16: Identidade reconhece estado fora do Brasil

**Lane**: F
**What**: `IdentityContext.estadoNome`/`pais` e o sinal `estado` para não BR (design).
**Where**: `src/lib/agents/identity.ts`
**Test file**: `src/lib/agents/identity.test.ts`
**Depends on**: None
**Requirement**: LOC-25

**Test cases**:
- AR, `estadoNome: "Buenos Aires"`, texto "empresa en buenos aires" → sinal `estado`.
- US, `estado: "CA"`, texto "Offices in San Diego, CA" → sinal `estado`; texto "ca. 1990" → sem sinal (não é palavra em maiúsculas isolada).
- BR continua com `findEstado` (teste atual verde).

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): identidade usa o estado de leads de fora do Brasil`

---

### T17: Pesquisador usa o nome do estado fora do Brasil

**Lane**: J
**What**: `locationLabel`, `buildIdentityQuery` e `ctx` com `estado_nome` (design).
**Where**: `src/lib/agents/researcher.ts`
**Test file**: `src/lib/agents/researcher.test.ts`
**Depends on**: None
**Requirement**: LOC-26

**Test cases**:
- AR com `estado: "B"`, `estado_nome: "Buenos Aires"` → rótulo `"La Plata, Buenos Aires, Argentina"` e query de identidade com "Buenos Aires".
- BR → rótulo com a UF, igual ao atual.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): pesquisa com o estado do lead fora do Brasil`

---

### T18: Analista prioriza cidade/estado fora do Brasil

**Lane**: K
**What**: Instrução LOC-27 no prompt do analista.
**Where**: `src/lib/agents/analyst.ts`
**Test file**: `src/lib/agents/analyst.test.ts`
**Depends on**: None
**Requirement**: LOC-27

**Test cases**:
- AR com cidade e `estado_nome` → prompt contém a instrução de priorizar a mesma cidade/estado/país; AR sem estado → instrução atual só de cidade.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): analista considera o estado de leads de fora do Brasil`

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T19 | T1 | T1 → T19 | ✅ |
| T2 | T19 | T19 → T2 | ✅ |
| T3 | T19 | T19 → T3 | ✅ |
| T4 | T3 | T3 → T4 | ✅ |
| T9 | T8 | T8 → T9 | ✅ |
| T13 | T10, T11, T12 | T10/T11/T12 → T13 | ✅ |
| T20 | T14 | T14 → T20 | ✅ |
| demais | None | sem aresta | ✅ |

## Test Co-location Validation

| Task | Code Layer | Matrix Requires | Task Says | Status |
| ---- | ---------- | --------------- | --------- | ------ |
| T1, T2, T5 | deps/assets/migration | none | none | ✅ |
| T19 | Geo | unit | unit | ✅ |
| T3 | Service | unit | unit | ✅ |
| T4 | Route | unit | unit | ✅ |
| T6, T7 | Repo/payload | unit | unit | ✅ |
| T8, T9 | Schema/service | unit | unit | ✅ |
| T10–T14, T20 | Cliente/UI | unit | unit | ✅ |
| T15 | Service | unit | unit | ✅ |
| T16–T18 | Agentes | unit | unit | ✅ |
