# seo-noindex-portal Validation

## Validation: seo-noindex-portal - PASS

**Date**: 2026-12-21
**Spec**: `.specs/features/seo-noindex-portal/spec.md`
**Diff range**: `4c77bb9^..51a6ae8` (4c77bb9, 075eae3, 0769ba1, 51a6ae8) on `fix/seo-noindex-r`
**Verifier**: independent sub-agent (author ≠ verifier)
**Iteration**: re-verification after fix iteration 1 (51a6ae8). Iteration 0 had 2 surviving mutants (g, j) on NOIDX-03, plus untracked evidence. Both are now fixed.

---

## Task Completion

No `tasks.md` exists for this feature (small fix; Tasks phase skipped). Delivery surface: `src/app/r/layout.tsx`, `src/app/r/layout.test.tsx`, `src/app/r/robots-header.test.ts`, `next.config.mjs`, `.specs/features/seo-noindex-portal/evidence/curl-local.txt`.

---

## Spec-Anchored Acceptance Criteria

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --------- | -------------------- | ----------------------- | ------ |
| NOIDX-01: HTML of any page under `/r` has the meta robots tag | `<meta name="robots" content="noindex, nofollow">` in `<head>` | `src/app/r/layout.test.tsx:6` - `expect(metadata.robots).toEqual({ index: false, follow: false })` (Metadata object). Rendered tag: `.specs/features/seo-noindex-portal/evidence/curl-local.txt:11` and `:21` - `<meta name="robots" content="noindex, nofollow"/>` (production build) | ✅ PASS (rendered string proven by manual evidence) |
| NOIDX-02: any path matching `/r/:path*` returns the header | `X-Robots-Tag: noindex, nofollow` | `src/app/r/robots-header.test.ts:17` - `expect(headerValue(portal, "X-Robots-Tag")).toBe("noindex, nofollow")`; runtime `curl-local.txt:10`, `:20` | ✅ PASS |
| NOIDX-03: existing security headers (`/:path*`) also on `/r/*` responses | the 6 headers of the `/:path*` rule present on `/r/*`, not overridden | `src/app/r/robots-header.test.ts:22` - `expect(all?.headers.map((h) => h.key).sort()).toEqual([...6 keys])`; `:30` XFO `toBe("DENY")`; `:31` HSTS exact value; `:38` - `expect(portal?.headers.map((h) => h.key)).toEqual(["X-Robots-Tag"])` (the `/r` rule cannot override). Runtime: `curl-local.txt:4-9`, `:14-19` (all 6 on `/r`) | ✅ PASS |
| NOIDX-04: no `X-Robots-Tag` outside `/r` (`/`, `/creditos`) | header absent | `src/app/r/robots-header.test.ts:43` - `expect(withTag.map((r) => r.source)).toEqual(["/r/:path*"])`; runtime `curl-local.txt:22-30`, `:31-39` (no X-Robots-Tag) | ✅ PASS |

**Status**: ✅ All ACs covered

---

## Discrimination Sensor

Fresh scratch at HEAD 51a6ae8: `git worktree add --detach /tmp/noidx-sensor2 HEAD` with `node_modules` symlinked. Ran `npx vitest run src/app/r` once per mutant and restored the originals between mutants.

| # | File:line | Description | Killed? |
| - | --------- | ----------- | ------- |
| a | `src/app/r/layout.tsx:5` | `index: false` → `index: true` | ✅ Killed |
| b | `src/app/r/layout.tsx:5` | `follow: false` → `follow: true` | ✅ Killed |
| c | `next.config.mjs:82` | X-Robots-Tag value → `"noindex"` | ✅ Killed |
| d | `next.config.mjs:81` | source `"/r/:path*"` → `"/:path*"` | ✅ Killed |
| e | `next.config.mjs:82` | X-Robots-Tag header removed | ✅ Killed |
| f | `next.config.mjs:69-78` | `/:path*` security-headers rule removed | ✅ Killed |
| g | `next.config.mjs:6` | `X-Content-Type-Options` removed | ✅ Killed (survived in iteration 0) |
| h | `next.config.mjs:70` | security rule re-scoped to exclude `/r/` + decoy `/:path*` rule | ✅ Killed |
| i | `src/app/r/layout.tsx:5` | `googleBot: { index: true, follow: true }` override | ✅ Killed |
| j | `next.config.mjs:82` | `/r` rule also sets `X-Frame-Options: SAMEORIGIN` | ✅ Killed (survived in iteration 0) |
| k | `next.config.mjs:8` | pre-existing Referrer-Policy value → `"unsafe-url"` (exploratory, outside the feature's new code) | ⚠️ Survived (advisory, see note) |

**Sensor depth**: lightweight+ (11 mutants)
**Isolation**: `git status --porcelain` before = after (scratch removed with `git worktree remove --force`; no stash used)
**Sensor verdict**: 10/10 required mutants on the feature's code and NOIDX-03 behavior were killed. Mutant k was exploratory.

**Note on k**: k changes the value of a global security header that this feature did not introduce or touch, and the change applies to every route alike. NOIDX-03 requires that `/r` keeps the existing headers. The tests at `:22` and `:38` now guarantee that key presence and non-override. Checking the value of every global header belongs to the general security-headers suite, not to this spec. This is an advisory and does not block the feature.

---

## Code Quality

| Principle | Status |
| --------- | ------ |
| Minimum code | ✅ |
| Surgical changes | ✅ |
| No scope creep | ✅ |
| Matches patterns | ✅ |
| Spec-anchored outcome check | ✅ (NOIDX-01 rendered tag via evidence) |
| Per-layer coverage | ✅ |
| Every test maps to a spec requirement | ✅ (each test tagged NOIDX-01..04) |
| Documented guidelines followed | ✅ AGENTS.md section 7 |

---

## Edge Cases

- [x] Invalid/expired token: same X-Robots-Tag, security headers and meta robots (`curl-local.txt:12-21`).

---

## Gate Check

- **Gate command**: `npx vitest run src/app/r` (no tasks.md; scoped to the diff surface)
- **Gate outcome**: 10 passed, 0 failed, 0 skipped (3 files)
- **Delta**: +5 new tests (layout.test.tsx: 1, robots-header.test.ts: 4)
- Evidence capture: build of 0769ba1; `next.config.mjs` and `src/app/r/layout.tsx` are unchanged between 0769ba1 and 51a6ae8 (`git diff --quiet`), so the evidence holds for HEAD.
- The Verifier did not re-run the full `npm run typecheck/lint/test/build`.

---

## Requirement Traceability Update

| Requirement | Previous Status | New Status |
| ----------- | --------------- | ---------- |
| NOIDX-01 | Implementing | ✅ Verified |
| NOIDX-02 | Implementing | ✅ Verified |
| NOIDX-03 | Needs Fix | ✅ Verified |
| NOIDX-04 | Implementing | ✅ Verified |

---

## Summary

**Overall**: ✅ Ready

**Spec-anchored check**: 4/4 ACs matched spec outcome
**Sensor**: 10/10 required mutants killed (+1 exploratory advisory, k)
**Gate**: 10 passed

**Advisories**: (1) NOIDX-01's exact rendered string relies on the manual curl evidence. (2) Values of global security headers other than XFO/HSTS are not pinned (mutant k). Out of scope here.
