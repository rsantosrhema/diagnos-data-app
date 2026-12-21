# seo-conteudo Validation

**Date**: 2026-12-21
**Spec**: `.specs/features/seo-conteudo/spec.md`
**Diff range**: `origin/dev` (`832d5f4`)..`HEAD` (`8cf8ed7`); feature code `aaac994`, `d7d53d8`..`77227f2`; fix tasks `b94d11f`..`8cf8ed7`
**Verifier**: independent sub-agent (author ≠ verifier)

## Validation: PASS ✅

All 22 acceptance criteria are covered with spec-matching assertions, the build gate is green (2375 tests passed, 0 failed), and the discrimination sensor killed 20/20 injected mutations, including the previously surviving M15/M16 and new CONT-13 OG image mutations. The previous gaps (CONT-13, CONT-16, CONT-17) and the CONT-17 spec-precision wording are resolved; raw Lighthouse JSON evidence is now committed.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1  | ✅ Done | FAQ content + tests (`src/lib/seo/faq.ts`, `faq.test.ts`) |
| T2  | ✅ Done | Methodology content derived from contract + tests |
| T3  | ✅ Done | JSON-LD builder + escaping helper + tests |
| T4  | ✅ Done | `buildLlmsTxt` + tests |
| T5  | ✅ Done | Hero label and definition in `src/app/page.tsx` |
| T6  | ✅ Done | FAQ section rendered in landing |
| T7  | ✅ Done | JSON-LD on landing; test now asserts parsed values, origin, serializer call and no `<` (`b94d11f`) |
| T8  | ✅ Done | `/metodologia` page + metadata tests |
| T9  | ✅ Done | Sitemap includes `/metodologia` |
| T10 | ✅ Done | Footer link to `/metodologia` |
| T11 | ✅ Done | `/llms.txt` route + tests |
| T12 | ✅ Done | OG image route + unit test + curl evidence |
| T13 | ✅ Done | Layout OG/Twitter fields including absolute `openGraph.images` URL/dimensions/alt/type (`1ab6f57`) |
| T14 | ✅ Done | `hero-rise` no opacity; `--step-number` contrast; Lighthouse evidence + raw JSON reports |

---

## Spec-Anchored Acceptance Criteria

| Criterion (WHEN X THEN Y) | Spec-defined outcome | `file:line` + assertion | Result |
| ------------------------- | -------------------- | ----------------------- | ------ |
| CONT-01: HTML de `/` exibe rótulo antes do H1 | Texto exato "Diagnóstico de maturidade de dados", visível, antes do H1 | `src/app/page.test.tsx:712` - `const label = screen.getByText("Diagnóstico de maturidade de dados")`; `:715` - `expect(label.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()` | ✅ PASS |
| CONT-02: parágrafo do hero abre com definição | Início exato "O Diagnos é um diagnóstico gratuito de maturidade de dados" | `src/app/page.test.tsx:720` - `screen.getByText(/^O Diagnos é um diagnóstico gratuito de maturidade de dados/)`; `:722-723` - `expect(definition.textContent).toMatch(/^O Diagnos é um diagnóstico gratuito de maturidade de dados[.,]/)` | ✅ PASS |
| CONT-03: H2 "Perguntas frequentes" + exatamente 6 H3 com respostas no HTML sem JS | H2 "Perguntas frequentes", 6 H3 (maturidade, tempo, gratuito, DAMA-DMBOK, o que recebe, dados), respostas no HTML do servidor | `src/app/page.test.tsx:795-801` - static markup contains "Perguntas frequentes", `<section`, `<h2`; `:802` - `expect(section.match(/<h3\b/g)).toHaveLength(6)`; `:816` - heading H2 name "Perguntas frequentes"; `:820-823` - `expect(questions.map(q => q.textContent)).toEqual(LANDING_FAQ.map(i => i.question))`; `src/lib/seo/faq.test.ts:24-31` - exact 6 questions array; `:32-34` - each answer non-empty | ✅ PASS |
| CONT-04: resposta "É gratuito?" afirma questionário e relatório sem custo/compromisso | Afirma questionário e relatório gratuitos e sem compromisso | `src/lib/seo/faq.test.ts:40-42` - `expect(answerText(gratuito!.answer)).toBe("Sim. O questionário e o relatório são gratuitos e sem compromisso.")` | ✅ PASS |
| CONT-05: FAQ tem link para `/metodologia` e `/privacidade` | Links exatamente para `/metodologia` e `/privacidade` | `src/lib/seo/faq.test.ts:47-50` - `expect(links).toEqual([{ href: "/metodologia", label: "Veja a metodologia" }, { href: "/privacidade", label: "Política de privacidade" }])`; `src/app/page.test.tsx:835-838` - `expect(metodologia.getAttribute("href")).toBe("/metodologia")`, `expect(privacidade.getAttribute("href")).toBe("/privacidade")` | ✅ PASS |
| CONT-06: `/metodologia` responde 200 com H1 e 10 dimensões (nome + `area_dmbok` exatos do contrato) | 200, H1, 10 dimensões com `nome` e `area_dmbok` do contrato | `src/app/metodologia/page.test.tsx:21` - `screen.getByRole("heading", { level: 1 })`; `:25` - `expect(items).toHaveLength(10)`; `:29` - `expect(within(item).getByRole("heading", { level: 3 }).textContent).toBe(dimension.nome)`; `:30` - `expect(item.textContent).toContain(dimension.area_dmbok)`; `src/lib/seo/methodology-content.test.ts:21-27` - `expect(conteudo.dimensions).toEqual(SCREENER_CONTRACT.dimensoes.map(...))`; static route 200 confirmed in build output | ✅ PASS |
| CONT-07: `/metodologia` lista 5 níveis (número + rótulo) e 5 faixas (`rotulo` + `descricao`) | 5 níveis com `nivel` e `rotulo`; 5 faixas com `rotulo` e `descricao` do contrato | `src/app/metodologia/page.test.tsx:39` - `expect(nivelItems).toHaveLength(5)`; `:41-42` - `expect(...textContent).toContain(String(level.nivel))`, `.toContain(level.rotulo)`; `:47` - `expect(faixaItems).toHaveLength(5)`; `:49-52` - heading `.toBe(band.rotulo)`, text `.toContain(band.descricao)`; `src/lib/seo/methodology-content.test.ts:28-39` - `expect(conteudo.levels).toEqual(...)`, `expect(conteudo.bands).toEqual(...)` | ✅ PASS |
| CONT-08: `/metodologia` exibe `meta.referencia` e `meta.aviso_metodologico` | Ambos exibidos com o texto exato do contrato | `src/app/metodologia/page.test.tsx:61` - `expect(within(referencia).getByText(SCREENER_CONTRACT.meta.referencia)).toBeTruthy()`; `:64` - `expect(within(referencia).getByText(SCREENER_CONTRACT.meta.aviso_metodologico)).toBeTruthy()`; `src/lib/seo/methodology-content.test.ts:45-47` - `expect(conteudo.reference).toBe(SCREENER_CONTRACT.meta.referencia)`, `expect(conteudo.disclaimer).toBe(SCREENER_CONTRACT.meta.aviso_metodologico)` | ✅ PASS |
| CONT-09: `/metodologia` NÃO exibe pesos, limites numéricos das faixas nem fórmula do score | Nenhum `%` de peso, nenhum limite (1,0/1,8/2,6/3,4/4,2/5,0), nenhuma fórmula | `src/app/metodologia/page.test.tsx:72` - `expect(text).not.toContain("%")`; `:73` - `expect(text).not.toMatch(/\b(?:1[.,]0|1[.,]8|2[.,]6|3[.,]4|4[.,]2|5[.,]0)\b/)`; `:74` - `expect(text).not.toContain("score_final")`; `:75` - `expect(text).not.toMatch(/fórmula/i)`; `src/lib/seo/methodology-content.test.ts:55` - `expect(keys).not.toContain(proibida)` for `peso,min,max,formula` | ✅ PASS |
| CONT-10: `/metodologia` declara `<link rel="canonical">` para `<origem>/metodologia`, sem `noindex` | Canonical `/metodologia` resolvido na origem; sem robots noindex | `src/app/metodologia/page.test.tsx:79` - `expect(metadata.alternates?.canonical).toBe("/metodologia")`; `:80` - `expect(metadata.robots).toBeUndefined()`; absolute URL via `metadataBase` asserted at `src/app/layout.test.tsx:41` and confirmed in build output (`<link rel="canonical" href="https://diagnosdata.rhemadata.com/metodologia"/>`) | ✅ PASS |
| CONT-11: `/sitemap.xml` lista `<origem>/metodologia` junto às 3 URLs públicas existentes | 4 URLs exatas: `/`, `/metodologia`, `/creditos`, `/privacidade` na origem | `src/app/sitemap.test.ts:11-16` - `expect(sitemap()).toEqual([... staging /, /metodologia, /creditos, /privacidade ...])`; `:21-26` - fallback origin 4 entradas incluindo `/metodologia` | ✅ PASS |
| CONT-12: link para `/metodologia` no rodapé compartilhado (`SiteFooter`) | Link "Metodologia" com href `/metodologia` | `src/app/components/PageShell.test.tsx:30-31` - `expect(screen.getByRole("link", { name: "Metodologia" }).getAttribute("href")).toBe("/metodologia")` | ✅ PASS |
| CONT-13: HTML de `/` inclui og:title, og:description, og:url (`<origem>`), og:type website, og:locale pt_BR, og:site_name "Diagnos by Rhema Data", og:image absoluta e twitter:card summary_large_image | Todos os 8 campos presentes; `og:image` com URL absoluta | `src/app/layout.test.tsx:49-57` - `expect(metadata.openGraph).toMatchObject({ type: "website", locale: "pt_BR", siteName: "Diagnos by Rhema Data", url: getSiteUrl(), title: ..., description: ... })`; `:58-66` - `expect(metadata.openGraph?.images).toEqual([{ url: `${getSiteUrl()}/opengraph-image`, width: 1200, height: 630, alt: "Diagnos by Rhema Data — Diagnóstico de maturidade de dados", type: "image/png" }])`; `:67` - `expect(metadata.twitter).toEqual({ card: "summary_large_image" })`; build output emits absolute `og:image`/`twitter:image` | ✅ PASS |
| CONT-14: URL de `og:image` responde 200 com `image/png` 1200×630 | HTTP 200, `content-type: image/png`, PNG 1200×630 | `src/app/opengraph-image.test.tsx:6-9` - `expect(size).toEqual({ width: 1200, height: 630 })`, `expect(contentType).toBe("image/png")`; `:15-22` - `expect(response.status).toBe(200)`, `expect(response.headers.get("content-type")).toContain("image/png")`, PNG magic bytes, `expect(view.getUint32(16)).toBe(1200)`, `expect(view.getUint32(20)).toBe(630)`; evidence `.specs/features/seo-conteudo/evidence/opengraph-image.txt:2` `HTTP/1.1 200 OK`, `:12` `content-type: image/png`, `:20` `PNG image data, 1200 x 630` | ✅ PASS |
| CONT-15: HTML de `/metodologia` declara `og:url` `<origem>/metodologia` e `og:title` próprio | `openGraph.url` = origem + `/metodologia`; `openGraph.title` próprio da página | `src/app/metodologia/page.test.tsx:81` - `expect(metadata.openGraph?.url).toBe(`${getSiteUrl()}/metodologia`)`; `:82-84` - `expect(metadata.openGraph?.title).toBe("Metodologia do Diagnóstico de Maturidade de Dados")` | ✅ PASS |
| CONT-16: HTML de `/` inclui `<script type="application/ld+json">` com `@graph` Organization (`name` "Rhema Data", `url` "https://rhemadata.com", logo absoluto), WebSite (`name` "Diagnos", `url` `<origem>`, `publisher` → Organization), Service (`name` "Diagnóstico de maturidade de dados", `provider` → Organization, `offers.price` "0", `offers.priceCurrency` "BRL") | Valores exatos do `@graph` no script renderizado da landing; URLs na origem | Builder: `src/lib/seo/structured-data.test.ts:31-37` - `expect(organization).toEqual({...name:"Rhema Data", url:"https://rhemadata.com", logo:`${ORIGIN}/rhemadata-logo.png`})`; `:40-46` - `expect(website).toEqual({...name:"Diagnos", url:ORIGIN, publisher:{"@id": organization["@id"]}})`; `:49-59` - `expect(service).toEqual({...offers:{price:"0", priceCurrency:"BRL"}})`; `:62-70` - origin-dependent logo/url. Landing: `src/app/page.test.tsx:779-783` - `const expected = buildLandingJsonLd(getSiteUrl())`, `expect(data).toEqual(expected)`; `:784-788` - `@graph` types `["Organization","WebSite","Service"]`; `:789` - `expect(jsonLdCalls.at(-1)).toEqual(expected)` | ✅ PASS |
| CONT-17: IF algum texto do JSON-LD contiver `<` THEN serializar como `\u003c` | `<` escapado para `\u003c`, sem fechar `<script>`; spec wording corrected (`spec.md:97`, `design.md:76`) | `src/lib/seo/structured-data.test.ts:77-79` - `expect(serialized).not.toContain("<")`, `expect(serialized).toContain("\\u003c/script>\\u003cscript>")`, `expect(JSON.parse(serialized)).toEqual(data)`; landing wiring: `src/app/page.test.tsx:15-24` partial mock wraps real `serializeJsonLd` and records calls; `:789` - `expect(jsonLdCalls.at(-1)).toEqual(expected)`; `:790` - `expect(script!.textContent).not.toContain("<")` | ✅ PASS |
| CONT-18: `/llms.txt` responde 200 com `Content-Type text/plain; charset=utf-8`, começa por `# Diagnos by Rhema Data`, blockquote e listas Markdown de links | 200, content-type exato, início exato, blockquote, listas Markdown, ≥50 chars | `src/app/llms.txt/route.test.ts:16` - `expect(response.status).toBe(200)`; `:17` - `expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8")`; `:21` - `expect(body.startsWith("# Diagnos by Rhema Data\n")).toBe(true)`; `src/lib/seo/llms-txt.test.ts:15` - `expect(lines[0]).toBe("# Diagnos by Rhema Data")`; `:16` - blockquote `line.startsWith("> ") && line.length > 3`; `:17-19` - `/^## .+$/m`, `/^- \[.+\]\(https?:\/\/.+\)/m`, length ≥ 50 | ✅ PASS |
| CONT-19: `/llms.txt` lista exatamente `<origem>/`, `<origem>/metodologia`, `<origem>/privacidade`, `https://rhemadata.com` | Exatamente 4 URLs absolutas na ordem | `src/lib/seo/llms-txt.test.ts:23-28` - `expect(linkUrls(buildLlmsTxt(ORIGIN))).toEqual([`${ORIGIN}/`, `${ORIGIN}/metodologia`, `${ORIGIN}/privacidade`, "https://rhemadata.com"])`; `src/app/llms.txt/route.test.ts:22-25` - `expect(body).toContain(...)` for all 4 | ✅ PASS |
| CONT-20: `/llms.txt` NÃO cita `/r`, `/admin`, `/diagnostico`, `/brandkit`, `/api` | Nenhum desses caminhos no conteúdo | `src/lib/seo/llms-txt.test.ts:35-37` - `expect(new URL(url).pathname).not.toMatch(/^\/(?:r|admin|diagnostico|brandkit|api)(?:\/|$)/)`; `:39-41` - `expect(text).not.toMatch(...)`; `src/app/llms.txt/route.test.ts:26-28` - `expect(body).not.toContain(...)` for each path | ✅ PASS |
| CONT-21: Lighthouse 13 mobile 3× contra `/` em `next start` local → mediana LCP ≤ 2,5 s | Mediana de 3 execuções ≤ 2500 ms com relatórios JSON em `evidence/` | Evidence `.specs/features/seo-conteudo/evidence/lighthouse-lcp.txt:8-15` - 908.4 / 905.0 / 905.1 ms, `Mediana de 3 execuções: 905.1 ms (0.905 s)`, `Meta: ≤ 2500 ms — resultado: PASS`; raw JSON `lighthouse-mobile-{1,2,3}.json` each Lighthouse 13.9.1 mobile with LCP numericValue 908.4 / 905.0 / 905.1 ms (median 905.08 ms); CSS guard `src/app/globals.test.ts:166-167` - `expect(keyframe![1]).not.toMatch(/opacity/)`, `expect(keyframe![1]).toMatch(/translateY\(20px\)/)` | ✅ PASS |
| CONT-22: números "01", "02", "03" com contraste ≥ 3:1 contra o fundo | Razão calculada ≥ 3 contra cartão e página; números usam token novo | `src/app/globals.test.ts:192` - `expect(contrast(stepNumber!, cardBackground!)).toBeGreaterThanOrEqual(3)`; `:193` - `expect(contrast(stepNumber!, "#F8F7FC")).toBeGreaterThanOrEqual(3)`; `src/app/page.test.tsx:765-766` - `expect(number.className).toContain("var(--step-number)")`, `expect(number.className).not.toContain("var(--voice-tip)")` | ✅ PASS |

**Status**: ✅ All 22 ACs covered with spec-matching assertions; 0 spec-precision gaps remaining.

---

## Discrimination Sensor

Scratch git worktree `/private/var/folders/1z/znp3ftnd7xvcxpgf2gxmpsh40000gn/T/opencode/verifier-seo-conteudo-r2` at HEAD (`8cf8ed7`) with `node_modules` symlinked. Real worktree never mutated; no `git stash`. Each mutation reverted in scratch after the run. Scratch worktree removed after sensor completion; real worktree `git status --porcelain` matched pre-sensor baseline.

| Mutation | File:line | Description | Tests run | Killed? |
| -------- | --------- | ----------- | --------- | ------- |
| M1  | `src/lib/seo/faq.ts:32` | Free answer changed to omit "sem compromisso" | `faq.test.ts` | ✅ Killed (CONT-04) |
| M2  | `src/lib/seo/faq.ts:39` | FAQ link href `/metodologia` → `/metodologia-x` | `faq.test.ts`, `page.test.tsx` | ✅ Killed (CONT-05) |
| M3  | `src/lib/seo/structured-data.ts:28` | `offers.price` `"0"` → `"100"` | `structured-data.test.ts` | ✅ Killed (CONT-16) |
| M4  | `src/lib/seo/structured-data.ts:37` | Removed `<` escaping in `serializeJsonLd` | `structured-data.test.ts` | ✅ Killed (CONT-17) |
| M5  | `src/lib/seo/methodology-content.ts:14` | `dimensoes.slice(0, 9)` drops one dimension | `methodology-content.test.ts` | ✅ Killed (CONT-06) |
| M6  | `src/lib/seo/methodology-content.ts:23-26` | Added `min: f.min` to bands (leaks band limit) | `methodology-content.test.ts` | ✅ Killed (CONT-09) |
| M7  | `src/app/sitemap.ts:4` | Removed `/metodologia` from `PUBLIC_PATHS` | `sitemap.test.ts` | ✅ Killed (CONT-11) |
| M8  | `src/app/components/PageShell.tsx:112` | Footer link href `/metodologia` → `/metodologia-old` | `PageShell.test.tsx` | ✅ Killed (CONT-12) |
| M9  | `src/lib/seo/llms-txt.ts:15` | Added forbidden `/admin` link to llms.txt | `llms-txt.test.ts` | ✅ Killed (CONT-20) |
| M10 | `src/app/layout.tsx:34` (now `:35`) | `siteName` "Diagnos by Rhema Data" → "Diagnos" | `layout.test.tsx` | ✅ Killed (CONT-13) |
| M11 | `src/app/opengraph-image.tsx:4` | OG `size.height` 630 → 600 | `opengraph-image.test.tsx` | ✅ Killed (CONT-14) |
| M12 | `src/app/globals.css:166-171` | Restored `opacity: 0` in `@keyframes hero-rise` | `globals.test.ts` | ✅ Killed (CONT-21 guard) |
| M13 | `src/app/globals.css:73` | `--step-number` `#7b68a6` → `#c9bfe0` (contrast 1.75 < 3) | `globals.test.ts` | ✅ Killed (CONT-22) |
| M14 | `src/app/page.tsx:300-305` | Removed landing JSON-LD `<script>` | `page.test.tsx` | ✅ Killed (CONT-16 presence) |
| M15 | `src/app/page.tsx:303` | Landing JSON-LD built with origin `https://wrong.example` instead of `getSiteUrl()` (re-injected after `b94d11f`) | `page.test.tsx` | ✅ Killed (CONT-16 values/origin; 1 failed / 46 passed) |
| M16 | `src/app/page.tsx:303` | Landing uses `JSON.stringify(...)` instead of `serializeJsonLd(...)` (re-injected after `b94d11f`) | `page.test.tsx` | ✅ Killed (CONT-17 wiring; 1 failed / 46 passed) |
| M17 | `src/app/llms.txt/route.ts:7` | `buildLlmsTxt("https://wrong.example")` instead of `getSiteUrl()` | `llms.txt/route.test.ts` | ✅ Killed (CONT-18/19) |
| M18 | `src/app/metodologia/page.tsx:70` | Rendered numeric band limit `1,0–1,8` next to "Inicial" | `metodologia/page.test.tsx` | ✅ Killed (CONT-07/09) |
| M19 | `src/app/layout.tsx:41` | `openGraph.images[0].url` `${getSiteUrl()}/opengraph-image` → relative `/opengraph-image` | `layout.test.tsx` | ✅ Killed (CONT-13 absolute URL; 1 failed / 6 passed) |
| M20 | `src/app/layout.tsx:43` | `openGraph.images[0].height` `SHARE_IMAGE_SIZE.height` → 600 | `layout.test.tsx` | ✅ Killed (CONT-13 image dimensions; 1 failed / 6 passed) |

**Sensor depth**: lightweight expanded (20 targeted behavior-level mutations; re-verification re-ran M15/M16 plus new M19/M20 in a fresh scratch worktree)
**Result**: 20/20 killed - PASS ✅

Isolation check: `/private/var/folders/1z/znp3ftnd7xvcxpgf2gxmpsh40000gn/T/opencode/verifier-seo-conteudo-r2` removed; real worktree porcelain matched the recorded pre-sensor baseline before this report's file edits.

---

## Interactive UAT Results

Not performed (verifier read-only; no interactive UAT requested in this dispatch). Lighthouse evidence and raw JSON reports reviewed as the user-facing measurement artifact.

---

## Code Quality

| Principle        | Status |
| ---------------- | ------ |
| Minimum code     | ✅ |
| Surgical changes | ✅ |
| No scope creep   | ✅ (fixes only touched spec/layout/test/evidence; no unrelated edits) |
| Matches patterns | ✅ (content modules in `src/lib/seo/`, static pages follow `privacidade`/`creditos`, route handler pattern, test co-location) |
| Spec-anchored outcome check (asserted values match spec) | ✅ (`layout.test.tsx:58-66` asserts absolute `og:image` exactly; `page.test.tsx:779-790` asserts rendered JSON-LD equals `buildLandingJsonLd(getSiteUrl())` and serializer wiring) |
| Per-layer Coverage Expectation met (domain 1:1 ACs; routes happy+edge+error) | ✅ (domain content modules 1:1; landing integration layer now asserts values/serializer; metadata/route layers covered) |
| Every test maps to a spec requirement - no unclaimed tests | ✅ (new tests map to CONT-01..22; existing tests retain prior IDX/ANL/BRAND/HOW mappings) |
| Documented guidelines followed: `AGENTS.md` §7 (Testing), `docs/rules/development-workflow.md`, `tasks.md` Test Coverage Matrix | ✅ |

---

## Edge Cases

- [x] **Missing `NEXT_PUBLIC_APP_URL` fallback**: `src/lib/seo/site-url.test.ts:19-21` asserts `expect(getSiteUrl({})).toBe("https://diagnosdata.rhemadata.com")` (also empty/invalid at `:23-29`). Call sites use `getSiteUrl()`: `src/app/layout.tsx:28,36,41`, `src/app/page.tsx:303`, `src/app/llms.txt/route.ts:7`, `src/app/metodologia/page.tsx:17`. Build output with env unset contains `og:url` and JSON-LD/llms URLs at `https://diagnosdata.rhemadata.com`.
- [x] **Contract dimension change reflected by `/metodologia`**: `src/app/metodologia/page.tsx:40-45` maps `getPublicMethodology().dimensions`; `src/lib/seo/methodology-content.ts:14-18` maps `SCREENER_CONTRACT.dimensoes`; `src/app/metodologia/page.test.tsx:27-31` iterates `SCREENER_CONTRACT.dimensoes`; `src/lib/seo/methodology-content.test.ts:21-27` asserts full equality with the contract list. Note: `page.test.tsx:25` hardcodes `toHaveLength(10)`, so a future contract size change requires updating that test assertion (page code needs no change).
- [x] **CONT-13 absolute `og:image` with fallback origin**: `src/app/layout.tsx:39-47` uses `${getSiteUrl()}/opengraph-image` and `SHARE_IMAGE_SIZE`/`SHARE_IMAGE_ALT` from `opengraph-image.tsx`; `src/app/layout.test.tsx:58-66` asserts the exact absolute URL, 1200×630, alt and `image/png`. Build output emits absolute `og:image` (Next file convention adds hash query) and `twitter:image`.

---

## Gate Check

- **Gate command**: `npm run typecheck && npm run lint && npm run test && npm run build`
- **Result**: exit 0 - typecheck, lint, test and build all passed (0 failed)
- **Test files**: 172 passed | 3 skipped (175) after feature; 165 passed | 3 skipped (168) before feature (`origin/dev` `832d5f4` measured earlier in scratch worktree)
- **Tests**: 2375 passed | 5 skipped (2380) after feature; 2345 passed | 5 skipped (2350) before feature
- **Delta**: +7 test files, +30 passed tests (0 removed/weakened; same counts after fix commits because fixes strengthened existing tests)
- **Skipped tests**: pre-existing conditional smoke suites both before and after: `src/lib/report/arsenal-sample.smoke.test.ts` (`RUN_ARSENAL_SAMPLE`), `src/lib/service/smoke-e2e-flow.test.ts` (`RUN_SMOKE_E2E`), `src/lib/service/arsenal-smoke-flow.test.ts` (`RUN_ARSENAL_E2E`)
- **Failures**: none

**Test Integrity Check**: test count unchanged by fix commits (+30 vs pre-feature); assertions strengthened (`page.test.tsx` JSON-LD values/serializer; `layout.test.tsx` absolute OG image), no tests deleted.

---

## Fix Plans (if issues found)

None. All previously reported gaps are closed:
- CONT-16/CONT-17: `b94d11f` — rendered landing JSON-LD asserts values, origin, serializer call and no `<`; M15/M16 killed.
- CONT-13: `1ab6f57` — absolute `openGraph.images` declared/asserted; M19/M20 killed.
- CONT-17 wording: `89af435` — `spec.md:97` and `design.md:76` now specify `\u003c`.
- Lighthouse raw JSON: `8cf8ed7` — `evidence/lighthouse-mobile-{1,2,3}.json` committed and referenced in `lighthouse-lcp.txt`; median LCP 905.08 ms ≤ 2500 ms.

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status   |
| ----------- | --------------- | ------------ |
| CONT-01 | ✅ Verified | ✅ Verified |
| CONT-02 | ✅ Verified | ✅ Verified |
| CONT-03 | ✅ Verified | ✅ Verified |
| CONT-04 | ✅ Verified | ✅ Verified |
| CONT-05 | ✅ Verified | ✅ Verified |
| CONT-06 | ✅ Verified | ✅ Verified |
| CONT-07 | ✅ Verified | ✅ Verified |
| CONT-08 | ✅ Verified | ✅ Verified |
| CONT-09 | ✅ Verified | ✅ Verified |
| CONT-10 | ✅ Verified | ✅ Verified |
| CONT-11 | ✅ Verified | ✅ Verified |
| CONT-12 | ✅ Verified | ✅ Verified |
| CONT-13 | ❌ Failed | ✅ Verified |
| CONT-14 | ✅ Verified | ✅ Verified |
| CONT-15 | ✅ Verified | ✅ Verified |
| CONT-16 | ❌ Failed | ✅ Verified |
| CONT-17 | ❌ Failed | ✅ Verified |
| CONT-18 | ✅ Verified | ✅ Verified |
| CONT-19 | ✅ Verified | ✅ Verified |
| CONT-20 | ✅ Verified | ✅ Verified |
| CONT-21 | ✅ Verified | ✅ Verified |
| CONT-22 | ✅ Verified | ✅ Verified |

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 22/22 ACs matched spec outcome | 0 spec-precision gaps
**Sensor**: 20/20 mutations killed (M15, M16, M19, M20 re-run/killed in fresh scratch worktree)
**Gate**: 2375 passed, 0 failed, 5 skipped (same pre-existing conditional smoke skips)

**What works**: Landing hero label/definition, FAQ (6 Q/A + links), `/metodologia` content/metadata/canonical, sitemap, footer link, `/llms.txt` route/content/negative paths, OG image route (PNG 1200×630) and absolute layout OG/Twitter metadata, landing JSON-LD values/origin/sanitization, CSS LCP/contrast guards, contract-driven methodology modules. Evidence: `opengraph-image.txt` (200, image/png, 1200×630) and `lighthouse-mobile-{1,2,3}.json` + `lighthouse-lcp.txt` (median 905.1 ms ≤ 2500 ms).

**Issues found**: none.

**Next steps**: Feature validation complete. Existing lessons L-033..L-036 remain from the earlier round; no new lessons added for this clean pass. Ready for integration/PR to `dev`.
