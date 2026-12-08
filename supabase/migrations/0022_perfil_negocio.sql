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
