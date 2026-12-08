-- 0022_perfil_negocio.sql
-- Perfil do negócio: campos de identificação do negócio no lead, subdivisão de
-- qualquer país, tabela business_profiles e novos steps de log.
-- Re-executável (if not exists / drop constraint if exists).

-- 1. Campos do negócio no lead (formulario-perfil-negocio)
alter table public.leads
  add column if not exists business_description text,
  add column if not exists company_site text,
  add column if not exists cnpj text;
alter table public.leads drop constraint if exists leads_business_description_len_check;
alter table public.leads add constraint leads_business_description_len_check
  check (business_description is null or char_length(business_description) between 30 and 1500);
alter table public.leads drop constraint if exists leads_company_site_len_check;
alter table public.leads add constraint leads_company_site_len_check
  check (company_site is null or char_length(company_site) <= 300);
alter table public.leads drop constraint if exists leads_cnpj_format_check;
alter table public.leads add constraint leads_cnpj_format_check
  check (cnpj is null or cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$');

-- 2. Subdivisão de qualquer país (localizacao-formulario)
-- leads_state_uf_check (0018) restringia state às 27 UFs e impediria a
-- subdivisão de qualquer país; o check de formato abaixo a substitui.
alter table public.leads drop constraint if exists leads_state_uf_check;
alter table public.leads add column if not exists state_name text;
alter table public.leads drop constraint if exists leads_state_name_len_check;
alter table public.leads add constraint leads_state_name_len_check
  check (state_name is null or char_length(state_name) <= 120);
alter table public.leads drop constraint if exists leads_state_only_br_check;
alter table public.leads drop constraint if exists leads_state_format_check;
alter table public.leads add constraint leads_state_format_check
  check (state is null or state ~ '^[A-Z0-9]{1,10}$');

-- 3. Perfil do negócio (perfil-negocio / admin-revisao-perfil)
create table if not exists public.business_profiles (
  lead_id               uuid primary key references public.leads(id) on delete cascade,
  status                text not null check (status in ('gerando','gerado','confirmado','falha')),
  origem                text not null default 'llm' check (origem in ('llm','legado')),
  fontes                jsonb not null default '{}'::jsonb,
  perfil_gerado         jsonb,
  identidade            jsonb,
  perfil_editado        jsonb,
  editado_por           uuid,
  editado_por_email     text,
  editado_em            timestamptz,
  perfil_confirmado     jsonb,
  sem_perfil            boolean not null default false,
  confirmado_por        uuid,
  confirmado_por_email  text,
  confirmado_em         timestamptz,
  modelo                text,
  erro                  text,
  entradas_editadas_por       uuid,
  entradas_editadas_por_email text,
  entradas_editadas_em        timestamptz,
  geracao_iniciada_em   timestamptz,
  gerado_em             timestamptz,
  modelo_negocio        text,
  pais                  text,
  uf                    text,
  municipio             text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists business_profiles_reuse_idx
  on public.business_profiles (modelo_negocio, pais, uf) where status = 'confirmado';
alter table public.business_profiles enable row level security;
-- sem policies: só o service role lê/escreve (defesa em profundidade, AGENTS.md §8.6)

create or replace function public.business_profile_begin_generation(p_lead_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  insert into public.business_profiles (lead_id, status, geracao_iniciada_em, updated_at)
  values (p_lead_id, 'gerando', now(), now())
  on conflict (lead_id) do update
    set status = 'gerando', geracao_iniciada_em = now(), erro = null, updated_at = now()
    where public.business_profiles.status <> 'gerando'
       or public.business_profiles.geracao_iniciada_em < now() - interval '3 minutes'
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;
revoke all on function public.business_profile_begin_generation(uuid) from public, anon, authenticated;
grant execute on function public.business_profile_begin_generation(uuid) to service_role;

-- 5. Status do lead: corrige o defeito de 0008 (CHECK só tinha 'pendente','concluido').
--    Lista = todos os valores que o código grava ou lê em src/ (grep em 2026-12-08):
--    pendente (lead-repo.create), concluido (screen-service), analise_pendente (analysis-service),
--    analisado e falha (lidos em admin-service ENQUEUEABLE_STATUSES). Esta feature não cria status de lead.
alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check
  check (status in ('pendente','concluido','analise_pendente','analisado','falha'));

-- 4. Steps novos do log (preserva TODOS os steps atuais de 0021)
alter table public.analysis_job_logs drop constraint if exists analysis_job_logs_step_check;
alter table public.analysis_job_logs add constraint analysis_job_logs_step_check
  check (step in ('enqueued','started','researcher','analyst',
                  'writer','pdf','email','completed','failed',
                  'pdf_failed','email_failed','requeue',
                  'judge','research_retry',
                  'arsenal','arsenal_failed',
                  'perfil','perfil_falha','perfil_confirmado'));
