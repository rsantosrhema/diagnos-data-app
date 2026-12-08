-- 0020_agent_judge.sql
-- Agente juiz da pesquisa de mercado (F3).
--
--  1. analysis_job_logs.step ganha os valores 'judge' e 'research_retry'.
--  2. market_insights ganha research_review jsonb com o veredito do juiz.
--
-- Re-executável (drop constraint if exists / add column if not exists).

alter table public.analysis_job_logs
  drop constraint if exists analysis_job_logs_step_check;

-- 'arsenal'/'arsenal_failed' preservam os steps da feature arsenal-comercial
-- (migration própria ainda não mesclada), para não quebrar bancos que já a têm.
alter table public.analysis_job_logs
  add constraint analysis_job_logs_step_check
  check (step in ('enqueued','started','researcher','analyst',
                  'writer','pdf','email','completed','failed',
                  'pdf_failed','email_failed','requeue',
                  'judge','research_retry',
                  'arsenal','arsenal_failed'));

alter table public.market_insights
  add column if not exists research_review jsonb;

comment on column public.market_insights.research_review is
  'Veredito do agente juiz sobre a pesquisa de mercado (researchReviewSchema, rubrica versionada).';
