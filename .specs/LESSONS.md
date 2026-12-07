# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Specify/Design)

Corroborated across multiple features. Safe to apply as guidance.

_none_

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-002 - Compute every worked numeric example with the real formula before writing it into design, tasks or test plans
- signal: `spec_precision_gap` · recurrence: 1 feature(s) · scope: `specs` · harmful: 0
- features: agente-juiz
- evidence: .specs/features/agente-juiz/design.md:162 (specs)
- last seen: 2026-12-07T21:45:13Z

### L-003 - Test threshold comparisons with a value exactly at the boundary, not only below and above it
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: agente-juiz
- evidence: M11 src/lib/agents/research-feedback.ts:32 (tests)
- last seen: 2026-12-07T21:45:13Z

### L-004 - Test every input clamp or cap with a value beyond the cap, not only values inside the range
- signal: `surviving_mutant` · recurrence: 1 feature(s) · scope: `tests` · harmful: 0
- features: agente-juiz
- evidence: M22 src/lib/agents/orchestrator.ts:92 (tests)
- last seen: 2026-12-07T21:45:13Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
