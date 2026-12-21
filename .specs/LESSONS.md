# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Specify/Design)

Corroborated across multiple features. Safe to apply as guidance.

_none_

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-002 - When a spec says an external verdict can never raise a deterministic ceiling, assert it from the highest-risk starting state (provavel with sim), not only from the lowest state
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `agents` · harmful: 0
- features: deep-research
- evidence: mutant M2 identity.ts applyLlmVerdict (agents)
- last seen: 2026-12-07T21:54:59Z

### L-003 - Assert every numeric option the spec fixes on external search calls (numResults, maxCharacters) on the exact call, not only on the first call type
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `agents` · harmful: 0
- features: deep-research
- evidence: mutants M21,M22 researcher.ts roundOptions (agents)
- last seen: 2026-12-07T21:54:59Z

### L-004 - When an allowlist of citable URLs is built from every URL seen, exclude URLs already judged to belong to the wrong entity and test the homonym case end to end
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `agents` · harmful: 0
- features: deep-research
- evidence: spec Goal 2 vs AC11; researcher.ts:364 (agents)
- last seen: 2026-12-07T21:54:59Z

### L-005 - When the same guard is applied at several call sites, add a test per call site so removing one site fails a test
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `agents` · harmful: 0
- features: deep-research
- evidence: mutant N5 researcher.ts dropCompanyQuestions on novas_buscas (agents)
- last seen: 2026-12-07T22:05:09Z

### L-006 - Compute every worked numeric example with the real formula before writing it into design, tasks or test plans
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `specs` · harmful: 0
- features: agente-juiz
- evidence: .specs/features/agente-juiz/design.md:162 (specs)
- last seen: 2026-12-07T21:45:13Z

### L-007 - Test threshold comparisons with a value exactly at the boundary, not only below and above it
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: agente-juiz
- evidence: M11 src/lib/agents/research-feedback.ts:32 (tests)
- last seen: 2026-12-07T21:45:13Z

### L-008 - Test every input clamp or cap with a value beyond the cap, not only values inside the range
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: agente-juiz
- evidence: M22 src/lib/agents/orchestrator.ts:92 (tests)
- last seen: 2026-12-07T21:45:13Z

### L-009 - When a spec says an option goes on every external search call, assert it in one test per call type (identity, domain, base, rounds) with the LLM and corporate-domain paths enabled, not only on the default path
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `agents` · harmful: 0
- features: integracao-f1-f2-f3
- evidence: mutants M3,M4 researcher.ts userLocation (agents)
- last seen: 2026-12-07T22:22:57Z

### L-010 - Test fixed-page-count layout requirements with content at the schema maximum, not only typical content, or cap the schema to what the layout fits
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `report-pdf` · harmful: 0
- features: arsenal-comercial
- evidence: ARS-27/ARS-37 report-generator.test.ts:496; /tmp/arsenal-fix/worst.pdf pages=9 (report-pdf)
- last seen: 2026-11-24T21:14:46Z

### L-011 - When a derived value combines several data files, test the mixed-state case, not only the all-same case
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `catalog` · harmful: 0
- features: arsenal-comercial
- evidence: M15 src/lib/comercial/catalog.ts:94 (catalog)
- last seen: 2026-11-24T21:14:46Z

### L-012 - Every spec edge case needs a test at the layer that could skip the behavior, not only at the leaf unit
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `services` · harmful: 0
- features: arsenal-comercial
- evidence: M20 src/lib/service/analysis-service.ts:128 (services)
- last seen: 2026-11-24T21:14:46Z

### L-013 - Assert measured durations with fake timers or specify a minimum, not expect.any(Number)
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `services` · harmful: 0
- features: arsenal-comercial
- evidence: ARS-19 analysis-service.test.ts:691 (services)
- last seen: 2026-11-24T21:14:46Z

### L-014 - Assert spec-defined numeric limits as literals in tests, never by importing the constant under test
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `schemas` · harmful: 0
- features: arsenal-comercial
- evidence: N4a-N4h .. N4b agents/commercial-types.ts:9-11 (limits changed to old values survive full suite 889 passed) (schemas)
- last seen: 2026-11-24T21:44:18Z

### L-015 - Assert truncation lands on a word boundary with a multi-word input, not only that length and suffix are right
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `schemas` · harmful: 0
- features: arsenal-comercial
- evidence: N5 src/lib/agents/commercial-types.ts:25 (truncation without word boundary survives) (schemas)
- last seen: 2026-11-24T21:44:18Z

### L-016 - When a route injects an agent into the service through a dynamic import, add a route test that the injected function exists and builds the agent with the shared LLM, because the service skips a missing agent silently
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `src/app/api/analysis-worker` · harmful: 0
- features: arsenal-comercial
- evidence: M9 src/app/api/analysis-worker/route.ts:106 (src/app/api/analysis-worker)
- last seen: 2026-12-07T23:09:29Z

### L-017 - Assert a safety time budget with literal millisecond values and a cap below the queue visibility timeout, not by adding the exported constant under test
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `src/lib/service` · harmful: 0
- features: arsenal-comercial
- evidence: S2 src/lib/service/analysis-service.ts:41 (src/lib/service)
- last seen: 2026-12-07T23:15:53Z

### L-018 - When an AC lists several stop conditions joined by 'or', write one test per condition (viewport exit and hidden tab), not just the first
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `motion` · harmful: 0
- features: landing-redesign
- evidence: M11 HeroBackdrop.tsx:101 (motion)
- last seen: 2026-12-09T14:26:06Z

### L-019 - Assert CSS-only behavior (timing, distance, wrapper use) by reading the rule text; component logic tests do not protect stylesheet values
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `css` · harmful: 0
- features: landing-redesign
- evidence: M17-M19 globals.css:196-202 (css)
- last seen: 2026-12-09T14:26:06Z

### L-020 - Every visual AC needs either a CSS-rule assertion or a captured file in evidence/; a design-system gate must not leave stateful styles (selected, contrast) unasserted
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `ui` · harmful: 0
- features: landing-redesign
- evidence: WIZ-02, ADM-02 (ui)
- last seen: 2026-12-09T14:26:06Z

### L-021 - Define 'first viewport' ACs as a measurable element and viewport size (e.g. submit button bottom <= 800px), not just that the form stays in it
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `spec` · harmful: 0
- features: landing-redesign
- evidence: PREC-1 HERO-07 (spec)
- last seen: 2026-12-09T14:26:06Z

### L-022 - When a CSS rule keys on a data attribute, also assert the component sets that attribute with the exact value
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `ui` · harmful: 0
- features: landing-redesign
- evidence: M12 diagnostico/page.tsx:434 (WIZ-02) (ui)
- last seen: 2026-12-09T14:41:52Z

### L-023 - Assert that each section holds its own visual (scoped with within), not just that all visuals exist somewhere on the page
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `ui` · harmful: 0
- features: landing-redesign
- evidence: M02 ReportPreview.tsx:70 (PREV-03) (ui)
- last seen: 2026-12-09T14:41:52Z

### L-024 - When an AC pins a format (size, color token, separator), assert those literals in a test or the AC has no guard
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `ui` · harmful: 0
- features: landing-redesign
- evidence: M21 page.tsx:49 (HOW-02/03) (ui)
- last seen: 2026-12-09T14:41:52Z

### L-025 - A table-driven contrast test must fail when it finds fewer pairs than the stylesheet defines, so unmatched variants cannot slip out
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `css` · harmful: 0
- features: landing-redesign
- evidence: M23 globals.test.ts:137 (ADM-02) (css)
- last seen: 2026-12-09T14:41:52Z

### L-026 - Open and inspect each evidence image against its README caption; a capture that does not show the claimed state is no evidence
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `evidence` · harmful: 0
- features: landing-redesign
- evidence: evidence/landing-1280-lista-pais.png (SEL-01) (evidence)
- last seen: 2026-12-09T14:41:52Z

### L-027 - Assert the exact placement rule (which items go on which row) and the declared font size, not just that neighbouring items differ
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `motion` · harmful: 0
- features: landing-redesign
- evidence: M19/M20 MaturityWave.test.tsx:104-125 (motion)
- last seen: 2026-12-09T14:50:16Z

### L-028 - Test the page-level wiring of data-driven props, not only the component fed with the contract directly
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `landing` · harmful: 0
- features: landing-redesign
- evidence: M45 app/page.tsx:21 (landing)
- last seen: 2026-12-09T14:50:17Z

### L-029 - When a spec caps a visual property, assert it on every draw call that sets it (fill and text), not only one
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `motion` · harmful: 0
- features: landing-redesign
- evidence: M29 HeroBackdrop.test.tsx:16-23 (motion)
- last seen: 2026-12-09T14:50:17Z

### L-030 - When a spec says existing headers must be kept, assert the full header key/value set, not a sample of it
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `next-config-headers` · harmful: 0
- features: seo-noindex-portal
- evidence: src/app/r/robots-header.test.ts:22 (mutant g) (next-config-headers)
- last seen: 2026-12-21T16:04:25Z

### L-031 - For a path-scoped headers rule, assert it sets only its own keys so it cannot override global security headers
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `next-config-headers` · harmful: 0
- features: seo-noindex-portal
- evidence: next.config.mjs:82 (mutant j) (next-config-headers)
- last seen: 2026-12-21T16:04:25Z

### L-032 - Back every file-convention asset AC (icon, robots, sitemap) with a unit test that reads the file, not only curl evidence
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `app-metadata` · harmful: 0
- features: seo-indexacao
- evidence: M27 src/app/icon.svg (IDX-14) (app-metadata)
- last seen: 2026-12-21T16:42:51Z

### L-033 - Assert rendered structured-data values and origin from the page output, not only the @graph node types
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `seo/landing` · harmful: 0
- features: seo-conteudo
- evidence: M15 src/app/page.test.tsx:758-770 (seo/landing)
- last seen: 2026-12-21T18:30:27Z

### L-034 - Assert integration wiring calls the spec-required sanitizer, not just that the sanitizer passes in isolation
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `seo/landing` · harmful: 0
- features: seo-conteudo
- evidence: M16 src/app/page.tsx:303 (seo/landing)
- last seen: 2026-12-21T18:30:27Z

### L-035 - Assert every metadata field named in the AC, including og:image absolute URL generated by framework file conventions
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `seo/metadata` · harmful: 0
- features: seo-conteudo
- evidence: CONT-13 src/app/layout.test.tsx:48-59 (seo/metadata)
- last seen: 2026-12-21T18:30:27Z

### L-036 - Write escaped JSON tokens explicitly as \u003c in specs so the test asserts the intended outcome, not a no-op replacement
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `specs` · harmful: 0
- features: seo-conteudo
- evidence: CONT-17 spec.md:97, design.md:76 (specs)
- last seen: 2026-12-21T18:30:27Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
