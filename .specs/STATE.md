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
| AD-015 | Pesquisador com identidade determinística da empresa (nome + segmento + localização; LLM só rebaixa) e deep research limitado (14 buscas Exa, 3 chamadas de LLM, 120 s), degradando sem falhar; domínio do e-mail só como sinal fraco, nunca termo de busca | active | 2026-12-07 | Feature deep-research (registrada na integração F1+F2+F3, como pede o design da F2): homônimas contaminavam concorrentes e achados; limites fixos mantêm custo e latência previsíveis |
| AD-016 | O Arsenal Comercial é material interno do gerente: aparece só no PDF (download do admin e e-mail ao comercial); nunca no portal `/r`, em `portal-service` nem em rota pública | active | 2026-11-24 | Contém estratégia de venda e objeções prováveis; versão cliente do PDF e worker em outro container ficam fora de escopo (feature arsenal-comercial) |
| AD-017 | O Arsenal é gerado por uma etapa do worker depois do writer e persistido em `market_insights.arsenal` (jsonb); falha do agente comercial é isolada (log `arsenal_failed`, `arsenal = null`, PDF sai sem Arsenal, sem retry de job); o `GeneratePdfInput` nasce de um único `buildPdfInput` | active | 2026-11-24 | PDF é gerado em dois pontos (worker e download); persistir garante o mesmo conteúdo e evita LLM a cada "Exportar PDF"; o Arsenal é extra e não pode derrubar o relatório |

## Handoff

- **Feature**: arsenal-comercial (.specs/features/arsenal-comercial) atualizada sobre a `dev` com F1 `pais-idioma`, F2 `deep-research` e F3 `agente-juiz` (merge de `origin/dev` 7b13389) — **gate verde; smoke real pendente**
- **Branch**: `rsantosrhema/arsenal-renumera` (head do PR #5 `feat/arsenal-comercial` → `dev`); sem push
- **Completed**:
  - Arsenal (T1–T27, F1–F8): Verifier independente, iteração 3 (2026-11-24): PASS, 46/46 ACs.
  - Merge com a `dev`: o worker roda o loop pesquisador→juiz da F3 e, depois do writer, a etapa do Arsenal; o log por etapa registra `researcher`/`judge`/`research_retry` e `arsenal`/`arsenal_failed`; `market_insights` grava `research_review` e `arsenal`.
  - Migration do Arsenal renumerada de `0019_market_insights_arsenal` para `0021_market_insights_arsenal`; o CHECK de `analysis_job_logs.step` recriado contém os steps da `0020_agent_judge` (`judge`, `research_retry`) mais `arsenal`/`arsenal_failed`.
  - ADs do Arsenal renumeradas de AD-013/AD-014 para AD-016/AD-017; lessons do Arsenal renumeradas de L-002..L-007 para L-010..L-015 (união com L-002..L-009 da dev).
- **Next step**: aplicar 0019, 0020 e 0021 no Supabase local/dev; smoke real com Exa + LLM (casos da integração F1+F2+F3 e um relatório com as 3 páginas do Arsenal); depois push e atualização do PR #5.
- **Blockers**: none
- **Uncommitted files**: none
