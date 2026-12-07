# STATE.md — Project Memory

## Decisions

| ID | Decision | Status | Date | Rationale |
|----|----------|--------|------|-----------|
| AD-001 | Hybrid calibration config (JSON seed + Supabase runtime) | active | 2025-08-25 | Hotfix capability without redeploy; reproducible seed; graceful fallback if Supabase down |
| AD-002 | Weight normalization via largest-remainder (Hamilton) method | active | 2025-08-25 | Guarantees integer weights summing exactly to 100; avoids rounding drift |
| AD-003 | Module-level cache with 60s TTL for active calibration | active | 2025-08-25 | Avoids Supabase hit on every submission; acceptable staleness window |
| AD-004 | `computeContextualScores` wraps existing `computeScores` | active | 2025-08-25 | Preserves backward compatibility; new function is additive, not replacement |
| AD-005 | LLM/Exa providers configurados via env server-side (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, EXA_API_KEY); nunca em cliente | active | 2026-08-29 | Pipeline de agentes (ADR-009); credenciais nunca no bundle |
| AD-006 | Radar de aranha no PDF desenhado com SVG nativo do @react-pdf/renderer (sem lib extra); reprocessamento de análise via enfileiramento reutilizando analysis-service.enqueue | active | 2026-08-30 | Fatia 3 (ADR-009): radar + admin reprocessar |
| AD-007 | Reprocessamento admin aceita somente leads com diagnóstico E status analisado/falha/analise_pendente | active | 2026-08-30 | ADR-009 fallback/reprocessamento; evita reprocessar leads sem pipeline |
| AD-008 | Observabilidade do pipeline de relatórios: fila pgmq com read()+ack/archive (VT 600s) e log por etapa em analysis_job_logs | active | 2026-08-31 | Relatórios assíncronos invisíveis; fila com pop() perdia jobs; painel admin ganha Fila + Log |
| AD-009 | Relatório sob demanda (sem cron): endpoint de reprocess enfileira e dispara fire-and-forget `POST /api/analysis-worker` com `x-internal-api-key`; resposta imediata `{ok,queued}`; sem depender de agendador externo | active | 2026-08-31 | Cron Hobby da Vercel bloqueado/removido; pipeline dos agentes (~50s) roda em background no clique do gerente |

| AD-009 | Relatório sob demanda (sem cron): endpoint de reprocess enfileira e dispara fire-and-forget `POST /api/analysis-worker` com `x-internal-api-key`; resposta imediata `{ok,queued}`; sem depender de agendador externo | active | 2026-08-31 | Cron Hobby da Vercel bloqueado/removido; pipeline dos agentes (~50s) roda em background no clique do gerente |
| AD-010 | Links públicos compartilháveis usam token opaco 256-bit com somente hash SHA-256 persistido, TTL 90 dias, um ativo por lead (novo invalida anterior), comparação com timingSafeEqual e 404 genérico idêntico para inválido/expirado/revogado | active | 2026-10-08 | Portal-analise: link do cliente /r/[token]; não distinguir motivo evita enumeração; revogação é delete lógico |
| AD-011 | Portal do diagnóstico renderizado por um único componente (`DiagnosticPortal`) com `mode: public \| manager`; as rotas mantêm só fetch, estados e ações do gerente | active | 2026-11-13 | As duas telas já compartilhavam DTO e componentes, mas duplicavam ~200 linhas de layout; unificar evita divergência visual e correção em dobro |
| AD-012 | DAMA-DMBOK2 (cap. 15) como base metodológica única; faixas de estágio sempre as do contrato (1.8 / 2.6 / 3.4 / 4.2) para todo segmento, com diferenciação setorial só pelos pesos da calibração | active | 2026-11-24 | Híbrido DMBOK + DCAM + "CMMI-like" e faixas por segmento contradiziam o score no portal; decisão detalhada no ADR-011 |
| AD-013 | País do lead em ISO 3166-1 alfa-2 (`leads.pais`, default 'BR'); idioma BCP-47 derivado de `src/lib/geo/countries.ts` (não persistido no lead, gravado no `agent_payload`); locale de pesquisa via `src/lib/agents/research-locale.ts`; relatório sempre em pt-BR | active | 2026-12-07 | Feature pais-idioma: pesquisa de mercado no idioma do país para multinacionais; contrato compartilhado com deep-research e agente-juiz |
| AD-014 | Pesquisa de mercado passa por agente juiz com rubrica versionada (`juiz-mercado@N`), decisão determinística no código (score ≥ 70 e eliminatórios), até `LLM_JUDGE_MAX_RETRIES` refações, nunca bloqueia o relatório; veredito em `market_insights.research_review` | active | 2026-12-07 | Pesquisa errada (caso "Grupo Silva") contaminava o relatório; o juiz melhora a evidência sem impedir a entrega do PDF |

## Handoff

- **Feature**: agente-juiz (.specs/features/agente-juiz) — **verificada, PASS (escopo T1–T22)**
- **Phase / Task**: T1–T22 e correções B1, B2, I1–I10 commitadas em `rsantosrhema/feat-agente-juiz` (HEAD 42ba8a9); re-verificação independente em 2026-12-07: gate verde (872 testes), sensor 13/13 mortos
- **Completed**: loop pesquisador→juiz, rubrica `juiz-mercado@1`, feedback sanitizado, log por etapa, `research_review` validado, painel, alerta ao analista, migration `0020`, docs e AD-014 (registrada como AD-013 na branch; renumerada na integração F1+F2+F3)
- **Next step**: T23–T25 depois da mescla com F1/F2 (locale do juiz, reconciliar `researcher.ts`, renumerar migration) e smoke com serviços reais (`reasoning_effort`, tempo < 600 s, caso "Grupo Silva")
- **Blockers**: none
- **Uncommitted files**: none
- **Branch**: rsantosrhema/feat-agente-juiz
