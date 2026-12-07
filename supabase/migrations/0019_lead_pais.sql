-- 0019_lead_pais.sql
-- País da empresa (ISO 3166-1 alfa-2). Leads existentes vieram de um
-- formulário só brasileiro: o default 'BR' os cobre sem backfill.
alter table public.leads
  add column pais text not null default 'BR';

alter table public.leads
  add constraint leads_pais_format_check check (pais ~ '^[A-Z]{2}$');

alter table public.leads
  add constraint leads_state_only_br_check check (pais = 'BR' or state is null);
