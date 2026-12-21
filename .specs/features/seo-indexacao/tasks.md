# Indexação controlada e base técnica de SEO Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: inline (sem `design.md`; decisões no quadro de Assumptions da `spec.md`)
**Status**: Approved

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md` §7 (Testing), `vitest.config.ts` (sem limiar de cobertura), amostras `src/app/layout.test.tsx`, `src/app/creditos/page.test.tsx`, `src/app/r/layout.test.tsx`, `src/app/r/robots-header.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Helper de lib (`src/lib/**`) | unit | Todos os ramos; 1:1 com os ACs; cada edge case listado | `src/lib/**/*.test.ts` | `npx vitest run <arquivo>` |
| Metadata de layout/página (`src/app/**`) | unit | O objeto `metadata` exportado com os valores exatos do AC | `src/app/**/*.test.tsx` | `npx vitest run <arquivo>` |
| Rotas de metadata (`robots.ts`, `sitemap.ts`) | unit | Saída da função para env válida, ausente e inválida | `src/app/*.test.ts` | `npx vitest run <arquivo>` |
| Config (`next.config.mjs` headers) | unit | Regras por `source` com chave e valor exatos | `src/app/**/*.test.ts` | `npx vitest run <arquivo>` |
| Asset estático (`icon.svg`) | none | - (build gate + evidência curl) | - | build gate only |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas com testes unitários | `npx vitest run <arquivos da tarefa>` |
| Full | Não se aplica (sem e2e nesta feature) | `npm run test` |
| Build | Fim de fase ou tarefa sem testes | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Origem e metadata raiz

```
T1 → T2
```

### Phase 2: Páginas internas fora do índice

```
T3 → T4 → T5 → T6
```

### Phase 3: robots, sitemap, canonicals e favicon

```
T7 → T8 → T9 → T10 → T11
```

---

## Task Breakdown

### T1: Criar o helper da origem do site

**What**: `getSiteUrl()` lê `NEXT_PUBLIC_APP_URL`, valida com Zod como URL http(s), remove a barra final e cai em `https://diagnosdata.rhemadata.com` quando ausente, vazia ou inválida.
**Where**: `src/lib/seo/site-url.ts`
**Depends on**: None
**Reuses**: padrão de `src/lib/analytics/config.ts` (`readVar`)
**Requirement**: IDX-09, IDX-10

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes cobrem URL válida, barra final, ausente, vazia, protocolo não http(s)
- [x] Gate check passes: `npx vitest run src/lib/seo/site-url.test.ts`
- [x] Test count: 5 tests pass

**Tests**: unit
**Gate**: quick

---

### T2: Adicionar metadataBase e canonical da landing no layout raiz

**What**: `metadata` do layout raiz ganha `metadataBase: new URL(getSiteUrl())` e `alternates: { canonical: "/" }`; `src/app/r/layout.tsx` passa a anular o canonical herdado (`canonical: null`).
**Where**: `src/app/layout.tsx` (modify); `src/app/r/layout.tsx` (modify, consequência direta da herança)
**Depends on**: T1
**Reuses**: `src/app/layout.test.tsx`
**Requirement**: IDX-11

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste assegura `metadataBase.href` igual à origem e `alternates.canonical` igual a `"/"`
- [x] Teste assegura que `/r` declara `alternates: { canonical: null }`
- [x] Gate check passes: `npx vitest run src/app/layout.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T3: Layout do painel com noindex

**What**: `src/app/admin/layout.tsx` exporta `robots: { index: false, follow: false }` e `alternates: { canonical: null }`.
**Where**: `src/app/admin/layout.tsx`
**Depends on**: None
**Reuses**: `src/app/r/layout.tsx`
**Requirement**: IDX-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste assegura os dois valores exatos
- [x] Gate check passes: `npx vitest run src/app/admin/layout.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T4: Layout do questionário com noindex

**What**: `src/app/diagnostico/layout.tsx` exporta `robots: { index: false, follow: false }` e `alternates: { canonical: null }`.
**Where**: `src/app/diagnostico/layout.tsx`
**Depends on**: T3
**Reuses**: `src/app/admin/layout.tsx`
**Requirement**: IDX-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste assegura os dois valores exatos
- [x] Gate check passes: `npx vitest run src/app/diagnostico/layout.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T5: Metadata noindex no brandkit

**What**: `src/app/brandkit/page.tsx` (server component) exporta `metadata` com `robots: { index: false, follow: false }` e `alternates: { canonical: null }`.
**Where**: `src/app/brandkit/page.tsx` (modify)
**Depends on**: T4
**Reuses**: `src/app/brandkit/page.test.tsx`
**Requirement**: IDX-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste assegura os dois valores exatos
- [x] Gate check passes: `npx vitest run src/app/brandkit/page.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T6: X-Robots-Tag nas rotas internas e na API

**What**: `headers()` ganha uma regra `X-Robots-Tag: noindex, nofollow` para `/admin/:path*`, `/diagnostico`, `/brandkit` e `/api/:path*`, sem tocar nas regras existentes.
**Where**: `next.config.mjs` (modify)
**Depends on**: T5
**Reuses**: regra `/r/:path*` e `src/app/r/robots-header.test.ts`
**Requirement**: IDX-04, IDX-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste assegura o valor exato por `source` e que `/`, `/creditos`, `/privacidade` não casam com nenhuma regra com `X-Robots-Tag`
- [x] Testes de `src/app/r/robots-header.test.ts` atualizados só no que a nova regra muda (lista de sources com a tag)
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: unit
**Gate**: build

---

### T7: robots.txt

**What**: `src/app/robots.ts` devolve um grupo `*` com `allow: "/"`, `disallow: "/api/"` e `sitemap: <origem>/sitemap.xml`.
**Where**: `src/app/robots.ts`
**Depends on**: None
**Reuses**: `getSiteUrl` (T1)
**Requirement**: IDX-06, IDX-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura a saída exata e a ausência de `/r`, `/admin`, `/brandkit`, `/diagnostico` em `disallow`
- [ ] Gate check passes: `npx vitest run src/app/robots.test.ts`

**Tests**: unit
**Gate**: quick

---

### T8: sitemap.xml

**What**: `src/app/sitemap.ts` devolve exatamente `<origem>/`, `<origem>/creditos`, `<origem>/privacidade`.
**Where**: `src/app/sitemap.ts`
**Depends on**: T7
**Reuses**: `getSiteUrl` (T1)
**Requirement**: IDX-08

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura a lista exata de URLs com a origem do env
- [ ] Gate check passes: `npx vitest run src/app/sitemap.test.ts`

**Tests**: unit
**Gate**: quick

---

### T9: Canonical de /creditos

**What**: `metadata` de `/creditos` ganha `alternates: { canonical: "/creditos" }`.
**Where**: `src/app/creditos/page.tsx` (modify)
**Depends on**: T8
**Reuses**: `src/app/creditos/page.test.tsx`
**Requirement**: IDX-12

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura `alternates.canonical` igual a `"/creditos"`
- [ ] Gate check passes: `npx vitest run src/app/creditos/page.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T10: Canonical de /privacidade

**What**: `metadata` de `/privacidade` ganha `alternates: { canonical: "/privacidade" }`.
**Where**: `src/app/privacidade/page.tsx` (modify)
**Depends on**: T9
**Reuses**: `src/app/privacidade/page.test.tsx`
**Requirement**: IDX-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura `alternates.canonical` igual a `"/privacidade"`
- [ ] Gate check passes: `npx vitest run src/app/privacidade/page.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T11: Favicon SVG

**What**: `src/app/icon.svg` com as cinco barras do símbolo Diagnos no degradê `#9682BD → #3B1F6B`.
**Where**: `src/app/icon.svg`
**Depends on**: T10
**Reuses**: `Mark` em `src/app/components/DiagnosLogo.tsx`
**Requirement**: IDX-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Build gera `<link rel="icon">` e o `href` responde 200 `image/svg+xml` (evidência curl)
- [ ] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: none
**Gate**: build

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3

Phase 1:  T1 → T2
Phase 2:  T3 → T4 → T5 → T6
Phase 3:  T7 → T8 → T9 → T10 → T11
```

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1 | None | início da fase 1 | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | None | início da fase 2 | ✅ Match |
| T4 | T3 | T3 → T4 | ✅ Match |
| T5 | T4 | T4 → T5 | ✅ Match |
| T6 | T5 | T5 → T6 | ✅ Match |
| T7 | None | início da fase 3 | ✅ Match |
| T8 | T7 | T7 → T8 | ✅ Match |
| T9 | T8 | T8 → T9 | ✅ Match |
| T10 | T9 | T9 → T10 | ✅ Match |
| T11 | T10 | T10 → T11 | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1 | Helper de lib | unit | unit | ✅ OK |
| T2 | Metadata de layout | unit | unit | ✅ OK |
| T3 | Metadata de layout | unit | unit | ✅ OK |
| T4 | Metadata de layout | unit | unit | ✅ OK |
| T5 | Metadata de página | unit | unit | ✅ OK |
| T6 | Config | unit | unit | ✅ OK |
| T7 | Rota de metadata | unit | unit | ✅ OK |
| T8 | Rota de metadata | unit | unit | ✅ OK |
| T9 | Metadata de página | unit | unit | ✅ OK |
| T10 | Metadata de página | unit | unit | ✅ OK |
| T11 | Asset estático | none | none | ✅ OK |
