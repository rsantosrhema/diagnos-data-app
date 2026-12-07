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

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
