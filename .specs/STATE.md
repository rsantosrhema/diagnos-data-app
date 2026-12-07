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

## Handoff

- **Feature**: integração F1 `pais-idioma` + F2 `deep-research` + F3 `agente-juiz` (.specs/features/{pais-idioma,deep-research,agente-juiz}) — **integradas e com gate verde; smoke real pendente**
- **Branch**: `rsantosrhema/feat-pais-research-juiz` (a partir de `origin/dev` 7b26653), mescladas na ordem F1 → F2 → F3 com `--no-ff`; sem push
- **Completed**:
  - Pesquisador: estrutura da F2 (identidade, 2 rodadas, orçamento) + F1 (ramo BR idêntico, templates por idioma fora do BR nas buscas base, `userLocation` em toda busca, `locale` no `MarketResearch`, `buildResearchLanguageInstruction` nos prompts de planejamento/lacunas) + F3 (`options.feedback` validado com `researchFeedbackSchema`, troca de query por `key`, `descartar_fontes` filtrado em toda busca).
  - Concorrentes fora do BR: `concorrentes` dos templates sem o termo "análise de dados" (achado DR-05 da F2) e `empresasLideres` sem o nome quando a identidade é `nao_encontrada`; no BR as strings da F2.
  - Juiz: recebe `locale` (`paisNome`, `idiomaNome`) do orquestrador em toda tentativa (T23); logs do juiz e da refação sem o objeto de erro do AI SDK.
  - T23, T24 e T25 da F3 concluídas (smoke de T25 pendente); AD-013 da F3 renumerada para AD-014; AD-015 registra a decisão da F2; lessons unidas (L-002..L-008).
  - Migrations: `0019_lead_pais` (F1) e `0020_agent_judge` (F3), sem colisão; nenhuma aplicada.
  - Gate: `typecheck`, `lint`, `test` (1150 passam, 1 skip), `build` e `NEXT_OUTPUT=standalone build` (copia `docs/agents/skills/{deep-research,juiz-mercado}.md` e `segmentos/*`).
- **Next step**: aplicar 0019 e 0020 no Supabase local/dev; smoke real com Exa + LLM: lead BR (queries iguais às de hoje, caso "Grupo Silva"), lead estrangeiro (CA/MX: queries no idioma, `userLocation`, identidade com nome em inglês do país), refação do juiz com feedback (query sugerida e fonte descartada), `category: "company"` + `userLocation` aceitos pelo Exa, duração total < 600 s e `metodologia = deep-research@1` no Docker; depois PR para `dev`.
- **Blockers**: a branch não mesclada `feat/arsenal-comercial` também usa o número `0019` (`0019_market_insights_arsenal.sql`) e recria `analysis_job_logs_step_check`; ao ser mesclada depois desta, precisa renumerar a migration dela (próximo livre após `0020`) e manter `judge`/`research_retry` no CHECK. A `0020_agent_judge` já preserva `arsenal`/`arsenal_failed` (bancos locais com o arsenal aplicado quebravam na 0020).
- **Uncommitted files**: none
