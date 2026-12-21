# Conteúdo encontrável e citável (SEO + IA) Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/seo-conteudo/design.md`
**Status**: Draft

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md` §7 (Testing), `vitest.config.ts` (sem limiar), amostras `src/app/privacidade/page.test.tsx`, `src/app/layout.test.tsx`, `src/app/sitemap.test.ts`, `src/app/design-system.test.ts`, `src/app/globals.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Módulos de conteúdo (`src/lib/seo/**`) | unit | 1:1 com os ACs; valores exatos; casos negativos (o que não pode aparecer) | `src/lib/seo/*.test.ts` | `npx vitest run <arquivo>` |
| Páginas e layout (`src/app/**`) | unit | HTML renderizado ou `metadata` com os valores exatos do AC | `src/app/**/*.test.tsx` | `npx vitest run <arquivo>` |
| Route handlers e rotas de metadata | unit | Status, content-type e corpo | `src/app/**/*.test.ts` | `npx vitest run <arquivo>` |
| CSS (`globals.css`) | unit | Leitura do arquivo: keyframe e cor exatos | `src/app/globals.test.ts` | `npx vitest run src/app/globals.test.ts` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tarefas com testes unitários | `npx vitest run <arquivos da tarefa>` |
| Full | Não se aplica (sem e2e) | `npm run test` |
| Build | Fim de fase | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Módulos de conteúdo

```
T1 → T2 → T3 → T4
```

### Phase 2: Landing

```
T5 → T6 → T7
```

### Phase 3: Metodologia

```
T8 → T9 → T10
```

### Phase 4: llms.txt, compartilhamento e desempenho

```
T11 → T12 → T13 → T14
```

---

## Task Breakdown

### T1: Conteúdo da FAQ

**What**: `LANDING_FAQ` com as seis perguntas e respostas, links para `/metodologia` e `/privacidade`.
**Where**: `src/lib/seo/faq.ts`
**Depends on**: None
**Reuses**: textos da landing
**Requirement**: CONT-03, CONT-04, CONT-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste assegura 6 perguntas na ordem da spec
- [x] Teste assegura que a resposta de gratuidade afirma questionário e relatório sem custo e sem compromisso
- [x] Teste assegura links para `/metodologia` e `/privacidade`
- [x] Gate check passes: `npx vitest run src/lib/seo/faq.test.ts`

**Tests**: unit
**Gate**: quick

---

### T2: Conteúdo público da metodologia

**What**: `getPublicMethodology()` com dimensões, níveis, faixas (rótulo e descrição), referência e aviso, sem pesos nem limites.
**Where**: `src/lib/seo/methodology-content.ts`
**Depends on**: T1
**Reuses**: `SCREENER_CONTRACT`, `METHOD_NOTE`
**Requirement**: CONT-06, CONT-07, CONT-08, CONT-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste compara dimensões, níveis e faixas com o contrato
- [ ] Teste assegura ausência de `peso`, `min`, `max` na saída
- [ ] Gate check passes: `npx vitest run src/lib/seo/methodology-content.test.ts`

**Tests**: unit
**Gate**: quick

---

### T3: Dados estruturados

**What**: `buildLandingJsonLd(origin)` com `@graph` Organization/WebSite/Service e `serializeJsonLd` que escapa `<`.
**Where**: `src/lib/seo/structured-data.ts`
**Depends on**: T2
**Reuses**: `getSiteUrl` (chamador)
**Requirement**: CONT-16, CONT-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura cada campo do `@graph` com valores exatos
- [ ] Teste assegura `\u003c` no lugar de `<`
- [ ] Gate check passes: `npx vitest run src/lib/seo/structured-data.test.ts`

**Tests**: unit
**Gate**: quick

---

### T4: Conteúdo do llms.txt

**What**: `buildLlmsTxt(origin)` com H1, blockquote e links absolutos só das páginas públicas.
**Where**: `src/lib/seo/llms-txt.ts`
**Depends on**: T3
**Reuses**: `getSiteUrl` (chamador)
**Requirement**: CONT-18, CONT-19, CONT-20

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura início `# Diagnos by Rhema Data`, blockquote e as 4 URLs exatas
- [ ] Teste assegura ausência de `/r`, `/admin`, `/diagnostico`, `/brandkit`, `/api`
- [ ] Gate check passes: `npx vitest run src/lib/seo/llms-txt.test.ts`

**Tests**: unit
**Gate**: quick

---

### T5: Rótulo e definição no hero

**What**: Rótulo "Diagnóstico de maturidade de dados" antes do H1 e parágrafo começando por "O Diagnos é um diagnóstico gratuito de maturidade de dados".
**Where**: `src/app/page.tsx` (modify)
**Depends on**: None
**Reuses**: `src/app/page.test.tsx`
**Requirement**: CONT-01, CONT-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura o rótulo antes do H1 no DOM
- [ ] Teste assegura o início exato do parágrafo
- [ ] Gate check passes: `npx vitest run src/app/page.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T6: Seção de FAQ na landing

**What**: Seção com H2 "Perguntas frequentes" renderizando `LANDING_FAQ` com H3 e respostas visíveis.
**Where**: `src/app/page.tsx` (modify)
**Depends on**: T5
**Reuses**: `LANDING_FAQ` (T1)
**Requirement**: CONT-03, CONT-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura H2, 6 H3 e respostas no HTML renderizado no servidor
- [ ] Teste assegura os dois links
- [ ] Gate check passes: `npx vitest run src/app/page.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T7: JSON-LD na landing

**What**: `<script type="application/ld+json">` com `serializeJsonLd(buildLandingJsonLd(getSiteUrl()))`.
**Where**: `src/app/page.tsx` (modify)
**Depends on**: T6
**Reuses**: `structured-data.ts` (T3)
**Requirement**: CONT-16, CONT-17

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste parseia o script renderizado e confere os três tipos
- [ ] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: unit
**Gate**: build

---

### T8: Página /metodologia

**What**: Server component com H1, dimensões, níveis, faixas, referência, aviso; `metadata` com canonical e `openGraph` próprio.
**Where**: `src/app/metodologia/page.tsx`
**Depends on**: None
**Reuses**: `getPublicMethodology` (T2), padrão de `src/app/privacidade/page.tsx`
**Requirement**: CONT-06, CONT-07, CONT-08, CONT-09, CONT-10, CONT-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste renderiza e confere 10 dimensões, 5 níveis, 5 faixas, referência e aviso
- [ ] Teste assegura nenhum `%` de peso nem limite numérico de faixa
- [ ] Teste assegura `alternates.canonical` `/metodologia`, sem `robots`, e `openGraph.url`/`title`
- [ ] Gate check passes: `npx vitest run src/app/metodologia/page.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T9: Sitemap com /metodologia

**What**: Acrescentar `/metodologia` à lista pública.
**Where**: `src/app/sitemap.ts` (modify)
**Depends on**: T8
**Reuses**: `src/app/sitemap.test.ts`
**Requirement**: CONT-11

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura as quatro URLs exatas
- [ ] Gate check passes: `npx vitest run src/app/sitemap.test.ts`

**Tests**: unit
**Gate**: quick

---

### T10: Link de metodologia no rodapé

**What**: Link "Metodologia" para `/metodologia` no `SiteFooter`, ao lado de "Privacidade".
**Where**: `src/app/components/PageShell.tsx` (modify)
**Depends on**: T9
**Reuses**: `src/app/components/PageShell.test.tsx`
**Requirement**: CONT-12

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura o link com `href` `/metodologia`
- [ ] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: unit
**Gate**: build

---

### T11: Rota /llms.txt

**What**: `GET` estático devolvendo `buildLlmsTxt(getSiteUrl())` com `text/plain; charset=utf-8`.
**Where**: `src/app/llms.txt/route.ts`
**Depends on**: None
**Reuses**: `buildLlmsTxt` (T4)
**Requirement**: CONT-18, CONT-19, CONT-20

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste chama `GET` e confere status, content-type e corpo
- [ ] Gate check passes: `npx vitest run src/app/llms.txt/route.test.ts`

**Tests**: unit
**Gate**: quick

---

### T12: Imagem de compartilhamento

**What**: `opengraph-image.tsx` com `ImageResponse` 1200×630, `alt`, `size`, `contentType` `image/png`.
**Where**: `src/app/opengraph-image.tsx`
**Depends on**: T11
**Reuses**: geometria de `src/app/icon.svg`
**Requirement**: CONT-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura `size` 1200×630, `contentType` `image/png` e `alt`
- [ ] Evidência curl do PNG 1200×630
- [ ] Gate check passes: `npx vitest run src/app/opengraph-image.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T13: Open Graph e Twitter no layout

**What**: `openGraph` (`type`, `locale`, `siteName`, `url`, `title`, `description`) e `twitter.card` no `metadata` raiz.
**Where**: `src/app/layout.tsx` (modify)
**Depends on**: T12
**Reuses**: `src/app/layout.test.tsx`
**Requirement**: CONT-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura cada campo com o valor exato
- [ ] Gate check passes: `npx vitest run src/app/layout.test.tsx`

**Tests**: unit
**Gate**: quick

---

### T14: LCP e contraste do hero

**What**: `hero-rise` sem `opacity`; números do "Como funciona" com cor de contraste ≥ 3:1.
**Where**: `src/app/globals.css` (modify)
**Depends on**: T13
**Reuses**: guardas de `src/app/design-system.test.ts`
**Requirement**: CONT-21, CONT-22

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste assegura que o keyframe `hero-rise` não anima `opacity`
- [ ] Teste calcula contraste ≥ 3:1 da cor dos números contra o fundo
- [ ] Evidência Lighthouse mobile (mediana de 3) com LCP ≤ 2,5 s
- [ ] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: unit
**Gate**: build

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4

Phase 1:  T1 → T2 → T3 → T4
Phase 2:  T5 → T6 → T7
Phase 3:  T8 → T9 → T10
Phase 4:  T11 → T12 → T13 → T14
```

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1 | None | início da fase | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | T2 | T2 → T3 | ✅ Match |
| T4 | T3 | T3 → T4 | ✅ Match |
| T5 | None | início da fase | ✅ Match |
| T6 | T5 | T5 → T6 | ✅ Match |
| T7 | T6 | T6 → T7 | ✅ Match |
| T8 | None | início da fase | ✅ Match |
| T9 | T8 | T8 → T9 | ✅ Match |
| T10 | T9 | T9 → T10 | ✅ Match |
| T11 | None | início da fase | ✅ Match |
| T12 | T11 | T11 → T12 | ✅ Match |
| T13 | T12 | T12 → T13 | ✅ Match |
| T14 | T13 | T13 → T14 | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1 | Módulo de conteúdo | unit | unit | ✅ OK |
| T2 | Módulo de conteúdo | unit | unit | ✅ OK |
| T3 | Módulo de conteúdo | unit | unit | ✅ OK |
| T4 | Módulo de conteúdo | unit | unit | ✅ OK |
| T5 | Página/layout | unit | unit | ✅ OK |
| T6 | Página/layout | unit | unit | ✅ OK |
| T7 | Página/layout | unit | unit | ✅ OK |
| T8 | Página/layout | unit | unit | ✅ OK |
| T9 | Página/layout | unit | unit | ✅ OK |
| T10 | Página/layout | unit | unit | ✅ OK |
| T11 | Route handler | unit | unit | ✅ OK |
| T12 | Página/layout | unit | unit | ✅ OK |
| T13 | Página/layout | unit | unit | ✅ OK |
| T14 | CSS | unit | unit | ✅ OK |
