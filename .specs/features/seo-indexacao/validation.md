# Indexação controlada e base técnica de SEO Validation

**Date**: 2026-12-21
**Spec**: `.specs/features/seo-indexacao/spec.md`
**Diff range**: `9e23a40^..cf24a6e` (branch `feat/seo-indexacao`, stacked on `fix/seo-noindex-r`). Iteration 0 covered `..0ff245a`; fix iteration 1 is `cf24a6e`.
**Verifier**: independent sub-agent (author ≠ verifier)

**Verdict**: PASS ✅ (re-verified after fix iteration 1, `cf24a6e`)

**Iteration history**: iteration 0 (`..0ff245a`) was FAIL because mutant M27 (favicon deleted) survived and IDX-14 relied on curl only. Fix iteration 1 (`cf24a6e`) added `src/app/icon.test.ts` and an exact-source-set test in `src/app/seo-headers.test.ts`. A fresh scratch at `cf24a6e` now kills M27 and the new stray-tag and favicon mutants.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1 | ✅ Done | `51c1332` |
| T2 | ✅ Done | `f280c9a`; also `src/app/r/layout.tsx` gets `canonical: null`, as the spec's canonical assumption requires |
| T3 | ✅ Done | `ad93650` |
| T4 | ✅ Done | `8e34e72` |
| T5 | ✅ Done | `2c6b16d` |
| T6 | ✅ Done | `00c11e2`; NOIDX-04 assertion rewritten (see "NOIDX-04 rewrite" below) |
| T7 | ✅ Done | `1b11533` |
| T8 | ✅ Done | `b297923` |
| T9 | ✅ Done | `d0b1a18` |
| T10 | ✅ Done | `8131cd5` |
| T11 | ✅ Done | `0ff245a`, plus `cf24a6e` (`src/app/icon.test.ts`) |
| Fix 1 | ✅ Done | `cf24a6e`: favicon test, plus the exact set of X-Robots-Tag sources pinned |

---

## Spec-Anchored Acceptance Criteria

| Criterion | Spec-defined outcome | `file:line` + assertion / evidence | Result |
| --------- | -------------------- | ---------------------------------- | ------ |
| IDX-01 `/admin` HTML | meta robots `noindex, nofollow`, no canonical | `src/app/admin/layout.test.tsx:6` `expect(metadata.robots).toEqual({ index: false, follow: false })`; `:10` `expect(metadata.alternates).toEqual({ canonical: null })`; serialized HTML: `evidence/curl-local.txt:20-21` (`/admin`), `:26-27` (`/admin/fila`) | ✅ PASS |
| IDX-02 `/diagnostico` HTML | same | `src/app/diagnostico/layout.test.tsx:6`, `:10` (same expressions); `evidence/curl-local.txt:32-33` | ✅ PASS |
| IDX-03 `/brandkit` HTML | same | `src/app/brandkit/page.test.tsx:24`, `:25` (same expressions); `evidence/curl-local.txt:38-39` | ✅ PASS |
| IDX-04 X-Robots-Tag on `/admin/:path*`, `/diagnostico`, `/brandkit`, `/api/:path*` | header `noindex, nofollow` | `src/app/seo-headers.test.ts:22-25`, `expect(sources.sort()).toEqual(["/admin/:path*","/api/:path*","/brandkit","/diagnostico","/r/:path*"])` (exact source set); `src/app/seo-headers.test.ts:15-18`, `it.each(["/admin","/admin/leads/123/perfil","/diagnostico","/brandkit","/api/leads","/api/admin/analysis"])` → `expect(await robotsTagFor(pathname)).toEqual(["noindex, nofollow"])`, using Next's real `getPathMatch`; `evidence/curl-local.txt:19,25,31,37,49` | ✅ PASS |
| IDX-05 nothing on `/`, `/creditos`, `/privacidade` | no X-Robots-Tag, no meta robots | `src/app/seo-headers.test.ts:22-23` `expect(await robotsTagFor(pathname)).toEqual([])`; meta robots absent: `evidence/curl-local.txt:4,9,14` | ✅ PASS (meta-robots half is curl-only; root layout sets no `robots`) |
| IDX-06 robots.txt | single `*` group, `Allow: /`, `Disallow: /api/`, `Sitemap: <origem>/sitemap.xml` | `src/app/robots.test.ts:11` `expect(robots()).toEqual({ rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }], sitemap: "https://staging.exemplo.com/sitemap.xml" })`; `evidence/curl-local.txt:53-62` (200) | ✅ PASS |
| IDX-07 no Disallow for `/r`, `/admin`, `/brandkit`, `/diagnostico` | absent | `src/app/robots.test.ts:25` `expect(disallowed.some(...)).toBe(false)` per path | ✅ PASS |
| IDX-08 sitemap | exactly `<origem>/`, `/creditos`, `/privacidade` | `src/app/sitemap.test.ts:11` `toEqual([{url:".../"},{url:".../creditos"},{url:".../privacidade"}])`; `evidence/curl-local.txt:63-76` | ✅ PASS |
| IDX-09 env origin, no trailing slash | env value without `/` | `src/lib/seo/site-url.test.ts:8` (`"https://staging.exemplo.com"`), `:14` (`"http://localhost:3000/"` → `"http://localhost:3000"`); `src/app/robots.test.ts:11` (env with `/` → no `//sitemap.xml`); `src/app/layout.test.tsx:41` `metadataBase.href` equals `new URL(getSiteUrl()).href` | ✅ PASS |
| IDX-10 fallback | `https://diagnosdata.rhemadata.com` when absent, empty or not http(s) | `src/lib/seo/site-url.test.ts:20` (absent), `:24` (`"   "`), `:28` (`ftp://`) `toBe(FALLBACK)`; `src/app/robots.test.ts:19`; `src/app/sitemap.test.ts:20` | ✅ PASS |
| IDX-11 canonical `/` | `<link rel="canonical" href="<origem>">` | `src/app/layout.test.tsx:45` `expect(metadata.alternates?.canonical).toBe("/")`; `evidence/curl-local.txt:5` `href="https://diagnosdata.rhemadata.com"` | ✅ PASS |
| IDX-12 canonical `/creditos` | `<origem>/creditos` | `src/app/creditos/page.test.tsx:15` `toBe("/creditos")`; `evidence/curl-local.txt:10` | ✅ PASS |
| IDX-13 canonical `/privacidade` | `<origem>/privacidade` | `src/app/privacidade/page.test.tsx:14` `toBe("/privacidade")`; `evidence/curl-local.txt:15` | ✅ PASS |
| IDX-14 favicon | `<link rel="icon">` → SVG served with 200 | `src/app/icon.test.ts:9` `expect(existsSync(ICON)).toBe(true)`; `:14` `expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)`; `:15` `expect(svg.match(/<rect /g)).toHaveLength(5)`; serving: `evidence/curl-local.txt:6` (`<link rel="icon" ... type="image/svg+xml">`), `:77-78` (`HTTP 200 image/svg+xml`); build lists `○ /icon.svg` | ✅ PASS (the `<link>` and the 200 response are proven by curl and build output; the file contract is unit-tested) |

**Status**: ✅ all 14 ACs covered. IDX-05's meta-robots half and the serialized `noindex, nofollow` / missing `<link rel="canonical">` for IDX-01..03 are proven by curl over unit-level metadata objects. That is acceptable for Next's metadata serialization, but it is a precision note.

### NOIDX-04 rewrite (`src/app/r/robots-header.test.ts:42-45`)

Before T6, the test asserted that the set of sources carrying `X-Robots-Tag` was exactly `["/r/:path*"]`. IDX-04 makes that literal statement false on purpose, because the spec now requires the tag on the internal routes. The new test checks `/` and `/creditos`, the two examples NOIDX-04 names, with Next's real path matcher. Together with `src/app/seo-headers.test.ts:22` (`/privacidade`), every indexable page in the app (`src/app/{page,creditos/page,privacidade/page}.tsx`) is guarded. Mutants M21, M22 and M26 (tag on `/:path*`, on `/privacidade`, on `/creditos/:path*`) are all killed.

At iteration 0 the rewrite gave up one thing: nothing pinned the exact set of tagged sources, so a stray rule on another path would pass. Fix iteration 1 restored that. `src/app/seo-headers.test.ts:22-25` pins the exact sorted source set, and M28 (`/sitemap.xml`) and M31 (`/robots.txt`) are killed. The rewrite no longer weakens the earlier feature's guarantee: NOIDX-04's examples (`/`, `/creditos`) stay asserted directly, and any source outside the five intended ones fails.

---

## Discrimination Sensor

Scratch (iteration 1): a fresh `git worktree add --detach /tmp/idx-sensor cf24a6e` (node_modules symlinked to `seo-noindex-r`). Command per mutant: `npx vitest run src/lib/seo src/app/robots.test.ts src/app/sitemap.test.ts src/app/layout.test.tsx src/app/admin/layout.test.tsx src/app/diagnostico/layout.test.tsx src/app/brandkit src/app/r src/app/seo-headers.test.ts src/app/creditos src/app/privacidade src/app/icon.test.ts`. The unmutated baseline passes. All 27 original mutants were re-run, plus 4 new ones. Results are for iteration 1.

| Mutation | File:line | Description | Killed? |
| -------- | --------- | ----------- | ------- |
| M1 | `src/lib/seo/site-url.ts:3` | Fallback becomes `https://rhemadata.com` | ✅ Killed |
| M2 | `src/lib/seo/site-url.ts:18` | Trailing slash no longer stripped | ✅ Killed |
| M3 | `src/lib/seo/site-url.ts:9` | Protocol check accepts any scheme (`ftp://`) | ✅ Killed |
| M4 | `src/lib/seo/site-url.ts:7` | `.trim()` removed | ⚪ Survived; equivalent for the spec (whitespace-only input still falls back via `.url()`; the spec says nothing about padded URLs) |
| M5 | `src/app/robots.ts:7` | Disallow adds `/diagnostico` | ✅ Killed |
| M6 | `src/app/robots.ts:7` | Disallow `/` | ✅ Killed |
| M7 | `src/app/robots.ts:7` | `Allow: /` dropped | ✅ Killed |
| M8 | `src/app/sitemap.ts:4` | `/privacidade` missing | ✅ Killed |
| M9 | `src/app/sitemap.ts:4` | Extra `/diagnostico` | ✅ Killed |
| M10 | `src/app/layout.tsx:24` | Root canonical becomes `/diagnostico` | ✅ Killed |
| M11 | `src/app/layout.tsx:23` | `metadataBase` hardcoded to localhost | ✅ Killed |
| M12 | `src/app/admin/layout.tsx:5` | `index: true` | ✅ Killed |
| M13 | `src/app/admin/layout.tsx:6` | `canonical: null` removed | ✅ Killed |
| M14 | `src/app/diagnostico/layout.tsx:5` | `follow: true` | ✅ Killed |
| M15 | `src/app/diagnostico/layout.tsx:6` | `canonical: null` removed | ✅ Killed |
| M16 | `src/app/brandkit/page.tsx:7` | `index: true` | ✅ Killed |
| M17 | `src/app/brandkit/page.tsx:8` | Canonical set to `/brandkit` | ✅ Killed |
| M18 | `src/app/r/layout.tsx:6` | `/r` `canonical: null` removed | ✅ Killed |
| M19 | `next.config.mjs:85` | X-Robots-Tag rule for `/brandkit` removed | ✅ Killed |
| M20 | `next.config.mjs:85` | `/admin/:path*` → `/admin` (subpages lose the tag) | ✅ Killed |
| M21 | `next.config.mjs:85` | Tag applied to `/:path*` | ✅ Killed |
| M22 | `next.config.mjs:85` | Tag added on `/privacidade` | ✅ Killed |
| M23 | `next.config.mjs:87` | Internal tag value becomes `noindex` only | ✅ Killed |
| M24 | `src/app/creditos/page.tsx:5` | Canonical becomes `/` | ✅ Killed |
| M25 | `src/app/privacidade/page.tsx:10` | Canonical becomes `/creditos` | ✅ Killed |
| M26 | `next.config.mjs:85` | Tag added on `/creditos/:path*` (NOIDX-04 probe) | ✅ Killed |
| M27 | `src/app/icon.svg` | Favicon file deleted | ✅ Killed (survived at iteration 0 → Fix 1) |
| M28 | `next.config.mjs:85` | Stray X-Robots-Tag rule on `/sitemap.xml` | ✅ Killed |
| M29 | `src/app/icon.svg:12` | One bar `<rect>` line deleted (4 bars). The first attempt commented the line out, which left `<rect ` in the comment and was not a valid mutant; redone as a deletion | ✅ Killed |
| M30 | `src/app/icon.svg:1` | `xmlns` removed from the SVG root | ✅ Killed |
| M31 | `next.config.mjs:85` | Stray X-Robots-Tag rule on `/robots.txt` | ✅ Killed |

**Sensor depth**: expanded (27 mutants; one or more per AC)
**Result**: 30/31 killed. The only survivor is M4, which changes nothing the spec defines. PASS ✅

Isolation: in both iterations the real worktree's `git status --porcelain` was the same before and after the sensor (`diff` matched), and the scratch worktree was removed and pruned.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ |
| Surgical changes | ✅ (the `r/layout.tsx` touch is required by the spec's canonical assumption) |
| No scope creep | ✅ |
| Matches patterns | ✅ (Zod for env parsing; metadata file conventions) |
| Spec-anchored outcome check (asserted values match spec) | ✅ |
| Per-layer Coverage Expectation met | ✅ |
| Every test maps to a spec requirement | ✅ (every new test is tagged IDX-xx or NOIDX-04) |
| Documented guidelines followed: `AGENTS.md` §7, §9 | ✅ |

---

## Edge Cases

- [x] `NEXT_PUBLIC_APP_URL` ends with `/`: stripped (`src/lib/seo/site-url.test.ts:14`, `src/app/robots.test.ts:11`)
- [x] `ftp://` protocol: fallback (`src/lib/seo/site-url.test.ts:28`, `src/app/sitemap.test.ts:20`)
- Note: an env value with a path (`https://x.com/app`) is accepted with the path kept. The spec does not cover it, and production uses a bare origin.

---

## Gate Check

- **Gate command**: `npm run typecheck && npm run lint && npm run test && npm run build`
- **Result (iteration 1, `cf24a6e`)**: exit 0. Tests: 2345 passed, 0 failed, 5 skipped (165 files passed, 3 skipped). The build lists `○ /icon.svg`, `○ /robots.txt`, `○ /sitemap.xml`.
- **Test count before feature**: 2312 (derived)
- **Test count after feature**: 2345
- **Delta**: +33 (+30 in `..0ff245a`, +3 in `cf24a6e`). The single NOIDX-04 test became 2 `it.each` cases. No test was deleted.
- **Skipped tests**: 5 (they predate this feature and are not in the diff)
- **Failures**: none

---

## Fix Plans

### Fix 1: IDX-14 has no regression test (M27): ✅ resolved in `cf24a6e`

- **Root cause**: T11's Done-when accepted only curl evidence, so deleting `src/app/icon.svg`, or breaking it, keeps the suite green.
- **Fix task**: add `src/app/icon.test.ts` that reads `src/app/icon.svg` and asserts it exists, starts with `<svg`, declares `xmlns="http://www.w3.org/2000/svg"`, and contains the 5 `<rect` bars of the Diagnos mark. Tag the test `(IDX-14)`.
- **Verify**: `npx vitest run src/app/icon.test.ts`. Re-run the sensor's M27 (delete `icon.svg`); it must now be killed.
- **Priority**: Minor

### Optional hardening: ✅ done in `cf24a6e` (exact X-Robots-Tag source set pinned; M28 and M31 killed)

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| IDX-01..IDX-14 | Implementing | ✅ Verified |

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 14/14 ACs matched the spec outcome
**Sensor**: 30/31 killed (M4 changes nothing the spec defines)
**Gate**: 2345 passed, 0 failed; typecheck, lint and build exit 0

**What works**: origin helper and fallback, robots.txt, sitemap.xml, canonicals for `/`, `/creditos` and `/privacidade`, noindex plus `canonical: null` for `/admin`, `/diagnostico`, `/brandkit` and `/r`, and X-Robots-Tag on the internal routes and the API. Real-matcher tests kill every header mutant.

**Issues found**: none remaining. M27 from iteration 0 was fixed in `cf24a6e`.

**Next steps**: integrate. Lesson L-032 (from iteration 0) stays a candidate.
