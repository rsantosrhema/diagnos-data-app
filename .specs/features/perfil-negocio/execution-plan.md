# Plano de execução — Perfil do negócio e melhorias da pesquisa

Plano único para as 7 specs abaixo. Ele fixa o **contrato compartilhado** (definido uma vez aqui; as specs só o referenciam) e as **lanes** de execução com arquivos disjuntos.

| Spec | Pasta | Prefixo de requisito |
| --- | --- | --- |
| Campos do negócio no formulário | `.specs/features/formulario-perfil-negocio/` | `FORM-` |
| Perfil do negócio (enriquecimento) | `.specs/features/perfil-negocio/` | `PERF-` |
| Revisão do perfil no admin | `.specs/features/admin-revisao-perfil/` | `REV-` |
| Concorrentes por modelo de negócio | `.specs/features/concorrentes-modelo-negocio/` | `CONC-` |
| Pesquisa sobre o mercado do cliente | `.specs/features/pesquisa-mercado-cliente/` | `MERC-` |
| Modelos por etapa | `.specs/features/modelos-por-etapa/` | `MOD-` |
| Localização no formulário inicial | `.specs/features/localizacao-formulario/` | `LOC-` |

Task IDs são locais a cada `tasks.md`. Neste plano uma task é citada como `<PREFIXO>/T<n>` (ex.: `PERF/T6` = T6 de `perfil-negocio/tasks.md`).

---

## 0. Regras para quem executa (leia antes de qualquer lane)

1. Branch base: `feat/perfil-negocio` (criada de `origin/dev`). Cada lane trabalha numa worktree própria criada a partir do head atual de `feat/perfil-negocio`, numa branch `feat/perfil-negocio-<lane>` (ex.: `feat/perfil-negocio-e`). Ao terminar, a lane faz rebase sobre `feat/perfil-negocio` e o coordenador faz merge fast-forward. Nada de push para `main`; nada de PR para `main`.
2. **Uma lane só edita os arquivos listados em "Arquivos" da lane** (mais os arquivos de teste `*.test.ts(x)` ao lado deles). Precisa mexer em outro arquivo? Pare e reporte ao coordenador.
3. Leia `AGENTS.md`, o `spec.md` e o `design.md` da spec dona da task antes de codar. Use exatamente os nomes deste contrato (§1). Não invente campos.
4. Testes primeiro, a partir dos ACs. Nunca chame LLM, Exa, BrasilAPI, IBGE ou Supabase reais em teste (use `vi.fn()`, `fetchImpl` injetável e as injeções `generate`/`exa` já usadas no projeto).
5. Um commit por task, mensagem em Conventional Commits indicada na task, com a linha `Co-Authored-By` que o harness exigir. Marque os checkboxes da task no mesmo commit.
6. Limites numéricos da spec são asseridos como literais nos testes (lição L-014), com teste no limite exato (L-007) e acima do teto (L-008).
7. Gate de cada task: `npx vitest run <arquivos de teste da task> && npm run typecheck`. Gate de fim de lane: `npm run typecheck && npm run lint && npm run test`.
8. Migration: só a lane A escreve `supabase/migrations/0022_perfil_negocio.sql`. Ela é aplicada pelo dono no Supabase local (Docker) e depois no dev. Nunca em produção.

---

## 1. Contrato compartilhado

### 1.1 Migration `supabase/migrations/0022_perfil_negocio.sql` (lane A)

Re-executável (`if not exists` / `drop constraint if exists`). Conteúdo obrigatório:

```sql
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
```

O bloco 5 corrige o defeito de `leads_status_check` (0008 só aceitava `pendente`/`concluido`, confirmado no Supabase local pelo coordenador, mas `analysis-service` grava `analise_pendente`). Antes de aplicar no dev, conferir `select distinct status from leads` (só valores da lista). O estado do perfil continua em `business_profiles.status`; nenhuma lane cria status de lead novo. Os blocos são escritos na ordem 1, 2, 3, 5, 4 (o 5 vem antes do 4 no arquivo, como acima).

### 1.2 Módulo de contrato `src/lib/business-profile/schema.ts` (lane A)

Sem `server-only` (é importado pelo editor do admin no cliente). Exports exatos:

```ts
import { z } from "zod";

export const MODELOS_NEGOCIO = [
  "industria", "distribuicao_atacado", "varejo_fisico", "ecommerce",
  "servicos_b2b", "servicos_b2c", "software_saas", "saude", "financeiro",
  "educacao", "agronegocio", "construcao_imobiliario", "logistica_transporte",
  "holding_grupo", "setor_publico", "outro",
] as const;
export type ModeloNegocio = (typeof MODELOS_NEGOCIO)[number];

export const PUBLICOS = ["B2B", "B2C", "B2B2C", "B2G", "misto"] as const;
export type Publico = (typeof PUBLICOS)[number];

export const BUSINESS_PROFILE_STATUSES = ["gerando", "gerado", "confirmado", "falha"] as const;
export type BusinessProfileStatus = (typeof BUSINESS_PROFILE_STATUSES)[number];

export const IDENTIDADE_PERFIL_STATUSES = ["confirmada", "provavel", "divergente", "insuficiente"] as const;

// Perfil editável. Usado para edição do gerente (400 em violação) e para o que é persistido.
export const businessProfileSchema = z.object({
  descricao_curta: z.string().trim().min(10).max(300),
  modelo_negocio: z.enum(MODELOS_NEGOCIO),
  modelo_negocio_detalhe: z.string().trim().min(3).max(200),
  o_que_vende: z.array(z.string().trim().min(2).max(120)).min(1).max(6),
  publico: z.enum(PUBLICOS),
  clientes_alvo: z.string().trim().min(3).max(200),
  canais: z.array(z.string().trim().min(2).max(80)).max(6),
  palavras_chave_mercado: z.array(z.string().trim().min(2).max(60)).min(1).max(10),
  tipos_concorrente: z.array(z.string().trim().min(2).max(120)).min(1).max(5),
}).strict();
export type BusinessProfile = z.infer<typeof businessProfileSchema>;

export const profileIdentitySchema = z.object({
  status: z.enum(IDENTIDADE_PERFIL_STATUSES),
  confianca: z.number().min(0).max(1),
  justificativa: z.string().max(500),
  fontes_coerentes: z.array(z.enum(["site", "cnpj", "frase"])).max(3),
  alertas: z.array(z.string().max(200)).max(5),
}).strict();
export type ProfileIdentity = z.infer<typeof profileIdentitySchema>;

export const cnpjDadosSchema = z.object({
  razao_social: z.string().max(200),
  nome_fantasia: z.string().max(200).nullable(),
  cnae_principal: z.object({ codigo: z.string().max(10), descricao: z.string().max(200) }).strict().nullable(),
  cnaes_secundarios: z.array(z.object({ codigo: z.string().max(10), descricao: z.string().max(200) }).strict()).max(20),
  municipio: z.string().max(120).nullable(),
  uf: z.string().max(2).nullable(),
  situacao_cadastral: z.string().max(60).nullable(),
  porte: z.string().max(60).nullable(),
  data_inicio_atividade: z.string().max(10).nullable(),
}).strict();
export type CnpjDados = z.infer<typeof cnpjDadosSchema>;

export const profileSourcesSchema = z.object({
  cnpj: z.object({
    status: z.enum(["ok", "nao_encontrado", "indisponivel", "invalido", "ausente", "nao_aplicavel"]),
    dados: cnpjDadosSchema.optional(),
  }).strict(),
  site: z.object({
    status: z.enum(["ok", "vazio", "indisponivel", "ausente"]),
    url: z.string().max(300).optional(),
    titulo: z.string().max(200).optional(),
    caracteres: z.number().int().min(0),
  }).strict(),
  frase: z.object({ status: z.enum(["ok", "ausente"]) }).strict(),
}).strict();
export type ProfileSources = z.infer<typeof profileSourcesSchema>;

// O que os agentes recebem em AgentPayload.perfil_negocio (anexado em memória pelo worker).
export const agentBusinessProfileSchema = z.object({
  perfil: businessProfileSchema,
  identidade: profileIdentitySchema,
  cnpj: cnpjDadosSchema.nullable(),
  site: z.string().max(300).nullable(),
  editado_pelo_gerente: z.boolean(),
  confirmado_em: z.string().min(1),
}).strict();
export type AgentBusinessProfile = z.infer<typeof agentBusinessProfileSchema>;
```

O schema de saída do LLM (`businessProfileLlmOutputSchema`, com clamp de tamanho e corte de listas) fica em `src/lib/agents/business-profile.ts` (lane E) e termina sempre num `BusinessProfile` válido.

### 1.3 `AgentPayload` (lane A: `src/lib/schemas/agent-payload.ts` e `src/lib/screener/agent-payload.ts`)

Campos novos, todos opcionais para aceitar payloads antigos:

```ts
empresa: {
  // ...campos atuais
  estado_nome?: string | null;        // nome da subdivisão (LOC); `estado` continua sendo o código
  descricao_negocio?: string | null;  // frase do lead, ≤ 1500 (FORM)
  site?: string | null;               // URL normalizada, ≤ 300 (FORM)
  cnpj?: string | null;               // 14 chars normalizados, só BR (FORM)
}
perfil_negocio?: AgentBusinessProfile; // NUNCA persistido em assessment_responses; anexado pelo worker (PERF/REV)
```

Zod: `estado_nome: z.string().max(120).nullable().optional()`, `descricao_negocio: z.string().max(1500).nullable().optional()`, `site: z.string().max(300).nullable().optional()`, `cnpj: z.string().regex(/^[0-9A-Z]{12}[0-9]{2}$/).nullable().optional()`, `perfil_negocio: agentBusinessProfileSchema.optional()`.

`buildAgentPayload` (`AgentPayloadInput`) ganha: `location.estadoNome?: string | null` e `business?: { descricao: string; site: string; cnpj: string | null }`.

### 1.4 Repositório de leads (lane A: `src/lib/repository/lead-repo.ts`)

- `LeadRow` ganha `state_name: string | null`, `business_description: string | null`, `company_site: string | null`, `cnpj: string | null`; os `select` de `findById`/`findByEmail` incluem essas colunas.
- `create(...)` e `updateLocation(...)` aceitam `stateName?: string | null` → coluna `state_name`.
- Novo: `updateBusinessInfo(id: string, info: { businessDescription: string; companySite: string; cnpj: string | null }): Promise<void>`.
- Novo: `updateCompanyIdentifiers(id: string, info: { companySite: string; cnpj: string | null }): Promise<void>` (correção do gerente no admin; não mexe em `business_description`).

### 1.5 Tipos de pesquisa e análise (lane A: `src/lib/agents/types.ts`)

- `researchSectionSchema.key`: `z.enum(["segmento", "faturamento", "porte", "concorrentes", "mercado", "uso_dados", "indicadores", "concorrentes_similares"])`. `faturamento`/`porte` ficam só para ler pesquisas antigas; código novo nunca os gera.
- `identidadeEmpresaSchema.sinais`: acrescentar `"site"`, `"cnpj"`, `"perfil"`. Novo campo `origem: z.enum(["perfil", "busca"]).optional()`.
- `marketAnalysisSchema`: novo `referencias_mercado: z.array(competitorContextSchema).max(4).optional()`. `contexto_concorrentes` passa a significar **concorrentes diretos** (nome mantido por compatibilidade com análises gravadas).

### 1.6 Steps de log (lane A: `src/lib/repository/market-insights-repo.ts`)

`AnalysisJobLogStep` ganha `"perfil" | "perfil_falha" | "perfil_confirmado"`.

### 1.7 Env e modelos (lane B: `src/lib/env.ts`, `src/lib/agents/llm.ts`)

| Variável | Etapa | Default se ausente |
| --- | --- | --- |
| `LLM_MODEL` | default geral e Arsenal comercial | `deepseek/deepseek-v4.1-flash` |
| `LLM_PROFILE_MODEL` | perfil do negócio | `LLM_MODEL` |
| `LLM_RESEARCH_MODEL` | pesquisador (planejamento, lacunas, síntese) | `LLM_MODEL` |
| `LLM_ANALYST_MODEL` | analista | `LLM_MODEL` |
| `LLM_WRITER_MODEL` | redator | `LLM_MODEL` |
| `LLM_JUDGE_MODEL` | juiz (já existe) | `LLM_MODEL` |

Valores recomendados (em `.env.example` e nas apps Coolify dev/prod): `LLM_MODEL=deepseek/deepseek-v4.1-flash`, `LLM_PROFILE_MODEL=deepseek/deepseek-v4.1-flash`, `LLM_RESEARCH_MODEL=deepseek/deepseek-v4.1-flash`, `LLM_ANALYST_MODEL=minimax/minimax-m4`, `LLM_WRITER_MODEL=deepseek/deepseek-v4.1-flash`, `LLM_JUDGE_MODEL=meta/muse-ember`.

```ts
// src/lib/agents/llm.ts
export type LlmStage = "profile" | "research" | "analyst" | "writer" | "commercial" | "judge";
export function getStageModelId(stage: LlmStage): string;
export function getStageLlmModel(stage: LlmStage): LanguageModel;
// getLlmModel(), getJudgeLlmModel(), getJudgeSettings() continuam existindo
```

### 1.8 Validadores (lane B, puros, sem `server-only`)

```ts
// src/lib/validation/cnpj.ts
export function normalizeCnpj(input: string): string;   // remove . / - e espaços, maiúsculas
export function isValidCnpj(input: string): boolean;    // numérico ou alfanumérico (IN RFB 2.229/2024)
export function formatCnpj(normalized: string): string; // "12.ABC.345/01DE-35"

// src/lib/validation/site-url.ts
export type SiteUrlResult = { ok: true; url: string; host: string } | { ok: false; reason: "vazio" | "formato" | "protocolo" | "host" | "tamanho" };
export function normalizeCompanySite(input: string): SiteUrlResult;
export function siteHost(url: string): string | null; // host sem "www."
```

### 1.9 Localidades (lane C)

- Rota interna `GET /api/localidades` (proxy pública `GET /api/public-proxy/localidades`, já com rate limit 60/min):
  - `?uf=SP` (legado, BR) → `{ municipios: string[] }` (inalterado).
  - `?pais=AR` → `{ subdivisoes: { codigo: string; nome: string }[] }`.
  - `?pais=AR&estado=B` → `{ cidades: string[] }`.
- Serviço `src/lib/service/localidades-service.ts`: `listSubdivisions(pais: PaisCode): Promise<Subdivision[]>`, `listCities(pais: PaisCode, codigo: string): Promise<string[]>`, `listMunicipios(uf)` mantido. `export interface Subdivision { codigo: string; nome: string }`. BR usa `ESTADOS` + IBGE; demais usam `@countrystatecity/countries@3.0.1` (server-side).
- Formato persistido: `leads.state` = código da subdivisão **sem** prefixo do país, maiúsculo (`SP`, `B`, `CA`); `leads.state_name` = nome. `agent_payload.empresa.estado` = código; `estado_nome` = nome.
- Países: `src/lib/geo/countries.ts` passa a expor ~250 países a partir de `src/lib/geo/countries-data.ts` (gerado por `scripts/generate-countries.mjs` com `@countrystatecity/countries` + `countries-list@3.4.1`); os 76 países atuais mantêm nome e idioma (AD-013). A API pública do módulo (`COUNTRIES`, `PAIS_CODES`, `PaisCode`, `getCountry`, `isPaisCode`, `searchCountries`, `idiomaNome`) não muda de assinatura.
- Bandeiras: `public/flags/4x3/{code minúsculo}.svg` (flag-icons 7.6.0, MIT).
- `leadSchema` (lane G) aceita `state` `^[A-Z0-9]{1,10}$`, `stateName?` e `cityManual?: true`; `LeadInput` (cliente, lane A) recebe `stateName?` e `cityManual?: true`.

### 1.10 Formulário `/diagnostico` → `/api/screener` (lane A no cliente, lane D no servidor)

`screenerSubmissionSchema` ganha (o campo `website` continua sendo o **honeypot**; não reutilize esse nome):

```ts
businessDescription: z.string().trim().min(30).max(1500).transform(sanitizeText),
companySite: z.string().trim().min(1).max(300),     // normalizado/validado no superRefine via normalizeCompanySite
cnpj: z.string().trim().max(32).optional(),          // obrigatório só quando o lead é BR (verificado no service)
```

`ScreenerInput` (cliente, `src/lib/api/client.ts`) recebe os mesmos três campos.

### 1.11 API do admin para o perfil (lane H; cliente na lane I)

Todas as internas: `verifyInternalApiKey` + `requireManager` + Zod `.strict()` + erros tipados. Proxies em `/api/admin-proxy/business-profile/...` via `proxyToInternal`, com rate limit no `middleware.ts`.

| Método | Interna | Proxy | Corpo | Resposta 200 |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/business-profile/[leadId]` | `/api/admin-proxy/business-profile/[leadId]` | - | `{ profile: BusinessProfileDTO \| null }` |
| POST | `/api/admin/business-profile/generate` | `/api/admin-proxy/business-profile/generate` | `{ leadId, regenerate?: boolean }` | `{ profile: BusinessProfileDTO }` |
| PUT | `/api/admin/business-profile/[leadId]` | `/api/admin-proxy/business-profile/[leadId]` | `{ perfil: BusinessProfile }` | `{ profile: BusinessProfileDTO }` |
| PUT | `/api/admin/business-profile/[leadId]/inputs` | `/api/admin-proxy/business-profile/[leadId]/inputs` | `{ companySite: string, cnpj?: string \| null }` | `{ profile: BusinessProfileDTO }` |
| POST | `/api/admin/business-profile/confirm` | `/api/admin-proxy/business-profile/confirm` | `{ leadId, perfil?: BusinessProfile, semPerfil?: boolean }` | `{ ok: true, queued: true }` |

```ts
// src/lib/dto/business-profile.ts (lane E)
export interface BusinessProfileDTO {
  leadId: string;
  status: BusinessProfileStatus;
  origem: "llm" | "legado";
  perfil: BusinessProfile | null;        // perfil_editado ?? perfil_gerado
  perfilGerado: BusinessProfile | null;
  editado: boolean;
  identidade: ProfileIdentity | null;
  fontes: ProfileSources | null;
  entradas: { descricao: string | null; site: string | null; cnpj: string | null };
  semPerfil: boolean;
  modelo: string | null;
  erro: string | null;                   // mensagem genérica, nunca stack
  geradoEm: string | null;
  editadoEm: string | null;
  editadoPorEmail: string | null;
  confirmadoEm: string | null;
  confirmadoPorEmail: string | null;
  entradasEditadasEm: string | null;      // site/CNPJ corrigidos pelo gerente
  entradasEditadasPorEmail: string | null;
}
```

`entradas` do DTO e as entradas da geração vêm das colunas de `leads` (`business_description`, `company_site`, `cnpj`) com fallback para `agent_payload.empresa`, para que o site/CNPJ corrigidos pelo gerente valham na regeração.

Rate limits novos (`middleware.ts`): `generate` 10/min, `confirm` 10/min, `/api/admin-proxy/business-profile` (GET/PUT, inclusive `/inputs`) 60/min. Atenção: o `for` do middleware para no primeiro prefixo que casa; liste `generate` e `confirm` **antes** do prefixo genérico.

---

## 2. Ondas e lanes

```
Onda 1 (paralela):  A contrato | B validadores+modelos | C localidades-api
Onda 2 (paralela):  D formulario-diagnostico | E perfil-nucleo | F pesquisa-builders | G landing-localizacao
Onda 3 (paralela):  H perfil-admin-api | I admin-ui | J pesquisador | K analise-agentes
Onda 4 (paralela):  L worker | M saida-pdf-portal
Onda 5 (serial):    N integracao (docs, gate completo, smoke, verificadores)
```

Dependências entre lanes (uma onda só começa quando as lanes de que depende estão mescladas em `feat/perfil-negocio`):

| Lane | Depende de |
| --- | --- |
| A, B, C | nada |
| D | A, B |
| E | A, B (só `site-url.ts`) |
| F | A |
| G | A, C (lista de países e API) |
| H | A, E |
| I | A, E (tipo `BusinessProfileDTO`) |
| J | A, F |
| K | A |
| L | B, E, H, J |
| M | A |
| N | todas |

Arquivos novos sem dono anterior também são exclusivos da lane que os cria. Nenhum arquivo aparece em duas lanes.

### Lane A — contrato (onda 1)

- **Objetivo**: criar o contrato do §1 (migration, schemas, tipos, repo de leads, cliente) para as demais lanes compilarem contra ele.
- **Arquivos**: `supabase/migrations/0022_perfil_negocio.sql` (novo), `src/lib/business-profile/schema.ts` (novo), `src/lib/schemas/agent-payload.ts`, `src/lib/screener/agent-payload.ts`, `src/lib/agents/types.ts`, `src/lib/repository/lead-repo.ts`, `src/lib/repository/market-insights-repo.ts`, `src/lib/api/client.ts`, `src/lib/lead-storage.ts`, `docs/data-model.md`, testes ao lado.
- **Tasks, nesta ordem**: `FORM/T3`, `LOC/T5`, `PERF/T2` (os três escrevem a mesma migration, em sequência), `PERF/T16` (bloco 5, status do lead), `PERF/T1`, `FORM/T4`, `LOC/T7`, `PERF/T4`, `PERF/T5`, `MERC/T1`, `CONC/T1`, `PERF/T3`, `FORM/T5`, `LOC/T6`, `REV/T14`, `FORM/T6`, `PERF/T13`.
- **Verificação**: `npx vitest run src/lib/business-profile src/lib/schemas/agent-payload.test.ts src/lib/screener src/lib/agents/types.test.ts src/lib/repository/lead-repo.test.ts src/lib/repository/market-insights-repo.test.ts src/lib/lead-storage.test.ts && npm run typecheck && npm run lint`.
- **Pronto quando**: todos os exports do §1.2–§1.6 e §1.10 (lado cliente) existem com os nomes exatos; payloads antigos (sem campos novos) continuam válidos em `agentPayloadSchema` (teste com fixture atual); a migration roda duas vezes seguidas sem erro no Supabase local (comando no `validation.md` de `perfil-negocio`).

### Lane B — validadores e modelos (onda 1)

- **Objetivo**: funções puras de CNPJ/URL e a seleção de modelo por etapa.
- **Arquivos**: `src/lib/validation/cnpj.ts` (novo), `src/lib/validation/site-url.ts` (novo), `src/lib/env.ts`, `src/lib/agents/llm.ts`, `.env.example`, testes ao lado.
- **Tasks**: `FORM/T1`, `FORM/T2`, `MOD/T1`, `MOD/T2`, `MOD/T3`.
- **Verificação**: `npx vitest run src/lib/validation src/lib/env.test.ts src/lib/agents/llm.test.ts && npm run typecheck && npm run lint`.
- **Pronto quando**: §1.7 e §1.8 implementados; CNPJ válido de exemplo numérico `11.222.333/0001-81` e alfanumérico `12.ABC.345/01DE-35` aceitos; `getStageModelId("analyst")` cai em `LLM_MODEL` quando `LLM_ANALYST_MODEL` não existe.

### Lane C — localidades API (onda 1)

- **Objetivo**: subdivisões e cidades de qualquer país servidas pelo backend; bandeiras SVG locais.
- **Arquivos**: `package.json`, `package-lock.json`, `next.config.js`, `scripts/generate-countries.mjs` (novo), `src/lib/geo/countries.ts`, `src/lib/geo/countries-data.ts` (novo, gerado), `public/flags/**` (novo), `src/lib/service/localidades-service.ts`, `src/app/api/localidades/route.ts`, testes ao lado.
- **Tasks, nesta ordem**: `LOC/T1`, `LOC/T19`, `LOC/T2`, `LOC/T3`, `LOC/T4`.
- **Verificação**: `npx vitest run src/lib/geo src/lib/service/localidades-service.test.ts src/app/api/localidades && npm run typecheck && npm run lint && npm run test && npm run build`.
- **Pronto quando**: §1.9 implementado; `npm run build` passa; o dataset não entra no bundle do cliente (conferir que nenhum arquivo em `src/app/**` client importa `@countrystatecity/countries`).

### Lane D — formulário do diagnóstico (onda 2)

- **Objetivo**: os três campos novos na tela de perfil do `/diagnostico`, validados no cliente e no servidor e gravados no lead e no `agent_payload`.
- **Arquivos**: `src/lib/schemas/screener.ts`, `src/lib/service/screen-service.ts`, `src/app/diagnostico/page.tsx`, testes ao lado.
- **Tasks**: `FORM/T7`, `FORM/T8`, `LOC/T15`, `FORM/T9`.
- **Verificação**: `npx vitest run src/lib/schemas/screener.test.ts src/lib/service/screen-service.test.ts src/app/diagnostico && npm run typecheck && npm run lint`.
- **Pronto quando**: ACs FORM-01..FORM-17 e LOC-24 (lado do diagnóstico) cobertos por teste.

### Lane E — núcleo do perfil (onda 2)

- **Objetivo**: fontes (BrasilAPI, site), agente de perfil, repositório e DTO.
- **Arquivos**: `src/lib/integrations/brasilapi.ts` (novo), `src/lib/integrations/site-content.ts` (novo), `src/lib/agents/business-profile.ts` (novo), `src/lib/repository/business-profile-repo.ts` (novo), `src/lib/business-profile/agent-input.ts` (novo), `src/lib/dto/business-profile.ts` (novo), testes ao lado.
- **Tasks**: `PERF/T6`, `PERF/T7`, `PERF/T8`, `PERF/T9`, `REV/T15`, `PERF/T10`, `PERF/T11`.
- **Verificação**: `npx vitest run src/lib/integrations src/lib/agents/business-profile.test.ts src/lib/repository/business-profile-repo.test.ts src/lib/business-profile src/lib/dto && npm run typecheck && npm run lint`.
- **Pronto quando**: nenhum teste toca rede; o teste de BrasilAPI prova que `qsa` nunca sai do módulo.

### Lane F — construtores da pesquisa (onda 2)

- **Objetivo**: consultas de mercado e de concorrentes a partir do perfil, prompts com o perfil, identidade vinda do perfil, estado fora do BR na identidade lexical.
- **Arquivos**: `src/lib/agents/research-queries.ts` (novo), `src/lib/agents/research-query-templates.ts`, `src/lib/agents/research-prompts.ts`, `src/lib/agents/profile-identity.ts` (novo), `src/lib/agents/identity.ts`, testes ao lado (inclui `__snapshots__` desses testes).
- **Tasks**: `MERC/T2`, `CONC/T2`, `MERC/T3`, `MERC/T4`, `LOC/T16`.
- **Verificação**: `npx vitest run src/lib/agents/research-queries.test.ts src/lib/agents/research-query-templates.test.ts src/lib/agents/research-prompts.test.ts src/lib/agents/profile-identity.test.ts src/lib/agents/identity.test.ts && npm run typecheck && npm run lint`.
- **Pronto quando**: `research-queries.ts` exporta `sanitizeQueryPart`, `usableProfile`, `buildMarketQueries`, `buildProfileCompetitorsQuery`; os templates `segmento`/`faturamento`/`porte` continuam existindo marcados `@deprecated` (o `researcher.ts` ainda os usa até a lane J; a remoção é `MERC/T8` na lane N); `researcher.ts` compila sem mudança.

### Lane G — landing com localização (onda 2)

- **Objetivo**: País (bandeira) e Estado lado a lado, Cidade embaixo, comboboxes pesquisáveis, validação no servidor.
- **Arquivos**: `src/app/page.tsx`, `src/app/creditos/page.tsx` (novo), `src/app/components/CountrySelect.tsx`, `src/app/components/SearchableCombobox.tsx` (novo), `src/app/components/PageShell.tsx`, `src/lib/api/localidades-client.ts` (novo), `src/lib/schemas/lead.ts`, `src/lib/service/lead-service.ts`, `src/app/api/leads/route.ts`, testes ao lado.
- **Tasks**: `LOC/T8`, `LOC/T9`, `LOC/T10`, `LOC/T11`, `LOC/T12`, `LOC/T13`, `LOC/T14`, `LOC/T20`.
- **Verificação**: `npx vitest run src/app/components src/app/creditos src/app/page.test.tsx src/lib/schemas/lead.test.ts src/lib/service/lead-service.test.ts src/app/api/leads src/lib/api && npm run typecheck && npm run lint`.
- **Pronto quando**: ACs LOC-01..LOC-12, LOC-19..LOC-23, LOC-28 e LOC-29 cobertos por teste.

### Lane H — API do perfil no admin (onda 3)

- **Objetivo**: serviço do perfil (gerar, ler, editar, corrigir site/CNPJ do lead, confirmar), guarda no `generateReport`, rotas internas e proxies.
- **Arquivos**: `src/lib/service/business-profile-service.ts` (novo), `src/lib/service/admin-service.ts`, `src/lib/schemas/business-profile-admin.ts` (novo), `src/lib/http/dispatch-worker.ts` (novo), `src/app/api/admin/analysis/reprocess/route.ts`, `src/app/api/admin/business-profile/**` (novo), `src/app/api/admin-proxy/business-profile/**` (novo), `src/middleware.ts`, testes ao lado.
- **Tasks**: `PERF/T12`, `REV/T1`, `REV/T2`, `REV/T16`, `REV/T3`, `REV/T4`, `REV/T5`, `REV/T6`, `REV/T7`, `REV/T17`, `REV/T8`.
- **Verificação**: `npx vitest run src/lib/service/business-profile-service.test.ts src/lib/service/admin-service.test.ts src/lib/schemas/business-profile-admin.test.ts src/lib/http src/app/api/admin src/app/api/admin-proxy && npm run typecheck && npm run lint`.
- **Pronto quando**: PERF-06, PERF-18..24 e REV-06, 07, 11..14, 17..21, 25, 26, 28..31 cobertos por teste.

### Lane I — UI do admin (onda 3)

- **Objetivo**: tela de revisão do perfil (com correção de site/CNPJ e regeração) e botões "Gerar relatório" levando a ela.
- **Arquivos**: `src/lib/api/business-profile-client.ts` (novo), `src/components/admin/BusinessProfileEditor.tsx` (novo), `src/app/admin/leads/[leadId]/perfil/page.tsx` (novo), `src/app/admin/page.tsx`, `src/app/admin/leads/[leadId]/page.tsx`, `src/app/admin/components.tsx`, testes ao lado.
- **Tasks**: `REV/T9`, `REV/T10`, `REV/T11`, `REV/T18`, `REV/T12`, `REV/T13`.
- **Verificação**: `npx vitest run src/lib/api src/components/admin src/app/admin && npm run typecheck && npm run lint`.
- **Pronto quando**: REV-01..05, 08..10, 15, 16, 22..24, 27, 32 e 33 cobertos (cliente mockado; não depende da lane H estar mesclada).

### Lane J — pesquisador (onda 3)

- **Objetivo**: ligar o pesquisador ao perfil (identidade, baseline de mercado, concorrentes por perfil + `findSimilar`) e ao nome do estado.
- **Arquivos**: `src/lib/agents/researcher.ts` e seus testes (`researcher.test.ts`, `researcher.feedback.test.ts`). Importa `sanitizeQueryPart`/`buildMarketQueries`/`buildProfileCompetitorsQuery`/`usableProfile` de `research-queries.ts`, `identityFromProfile` de `profile-identity.ts` e `siteHost` de `src/lib/validation/site-url.ts`.
- **Tasks**: `MERC/T5`, `CONC/T3`, `LOC/T17`.
- **Verificação**: `npx vitest run src/lib/agents/researcher.test.ts src/lib/agents/researcher.feedback.test.ts && npm run typecheck && npm run lint`.
- **Pronto quando**: orçamento de 14 buscas preservado (teste com literal 14); nenhuma busca de faturamento/porte.

### Lane K — analista, redator, comercial e juiz (onda 3)

- **Objetivo**: os agentes recebem o perfil; analista separa diretos de referências; juiz avalia aderência ao modelo de negócio.
- **Arquivos**: `src/lib/agents/analyst.ts`, `src/lib/agents/writer.ts`, `src/lib/agents/commercial.ts`, `src/lib/agents/judge.ts`, `src/lib/agents/judge-rubric.ts`, `docs/agents/skills/juiz-mercado.md`, testes ao lado (inclui `__snapshots__`).
- **Tasks**: `MERC/T6`, `CONC/T4`, `CONC/T5`, `LOC/T18`, `MERC/T7`.
- **Verificação**: `npx vitest run src/lib/agents/analyst.test.ts src/lib/agents/writer.test.ts src/lib/agents/commercial.test.ts src/lib/agents/judge.test.ts src/lib/agents/judge-rubric.test.ts src/lib/agents/judge-skill.test.ts && npm run typecheck && npm run lint`.

### Lane L — worker (onda 4)

- **Objetivo**: modelos por etapa no worker, `findSimilar` disponível ao pesquisador, perfil confirmado anexado ao payload.
- **Arquivos**: `src/app/api/analysis-worker/route.ts` e `route.test.ts`.
- **Tasks**: `MOD/T4`, `PERF/T14`.
- **Verificação**: `npx vitest run src/app/api/analysis-worker && npm run typecheck && npm run lint`.

### Lane M — PDF e portal (onda 4)

- **Objetivo**: concorrentes diretos e referências de mercado separados no PDF e no portal.
- **Arquivos**: `src/lib/report/report-generator.ts`, `src/components/portal/CompetitorsGrid.tsx`, `src/components/portal/DiagnosticPortal.tsx`, testes ao lado.
- **Tasks**: `CONC/T6`, `CONC/T7`.
- **Verificação**: `npx vitest run src/lib/report src/components/portal && npm run typecheck && npm run lint`.

### Lane N — integração (onda 5)

- **Objetivo**: docs, gate completo, smoke real, verificação independente por spec.
- **Arquivos**: `AGENTS.md`, `docs/architecture.md`, `src/lib/agents/research-query-templates.ts` (só a limpeza de `MERC/T8`), `.specs/**`.
- **Tasks**: `MERC/T8`, `PERF/T15`, depois o roteiro de cada `validation.md` (Verifier independente por spec, sensor de discriminação, `validate_state.py`).
- **Verificação**: `npm run typecheck && npm run lint && npm run test && npm run build`; smoke de `perfil-negocio/validation.md` §Smoke.

---

## 3. Riscos conhecidos (registrados para o executor)

| Risco | Mitigação |
| --- | --- |
| `exa.findSimilar` está marcado como deprecated no `exa-js@2.19.0` | O pesquisador chama `findSimilar` só se existir no cliente e trata erro como seção `erro`; a lane J testa os dois casos. |
| BrasilAPI pode não suportar CNPJ alfanumérico | Para CNPJ alfanumérico, qualquer resposta ≠ 200 (inclusive 400 e 404) vira `indisponivel`; o perfil segue com site + frase (PERF-29). |
| `@countrystatecity/countries` lê arquivos do disco (65 MB desempacotado) | Só servidor; `outputFileTracingIncludes` na rota `/api/localidades`; build standalone conferido no smoke. |
| Geração síncrona do perfil (até 60 s) dentro do proxy | O proxy não tem timeout próprio; o serviço tem orçamento fixo de 60 s e degrada. |
| Prompt injection pela frase do lead e pelo site | Sanitização (`sanitizeUntrusted`), tags de dado e regra explícita de ignorar instruções, como nos agentes atuais. |
