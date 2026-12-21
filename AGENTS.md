# AGENTS.md — Diagnos Data App

This file is the **system prompt** for any code agent (OpenCode, Claude Code, Cursor, etc.) working on this repository. Read it fully before making changes. It defines the product, the architecture, and the conventions every agent must follow.

> **Dev-first rule:** every feature, fix and migration is branched from `dev`, merged into `dev`, and validated locally (Docker Supabase) before anything reaches `main` (production). Never push or merge to `main`. Details in section 13 and `docs/rules/git-workflow.md`.
>
> **Development workflow (MANDATORY):** before planning, implementing, reviewing, testing or integrating any feature or fix, read [`docs/rules/development-workflow.md`](docs/rules/development-workflow.md). It defines the stages, the model per stage, each agent's role and the Orca steps. The orchestrator and the planner **must load the `tlc-spec-driven` skill** before writing or updating any spec.

---

## 1. Project Overview

**Diagnos Data App** is a Next.js web application that runs a **data maturity diagnostic** used as a **lead-generation screener**.

The product flow is:

1. **Landing page** - the visitor fills the lead form (name, company, phone, email, role, país com bandeira, estado/província e cidade pesquisáveis para ~250 países) and is redirected straight to the screener. Duplicate emails reuse the existing pending lead; a completed email is rejected (409). O rodapé exibe a atribuição das localidades (ODbL) e `/creditos` lista as fontes (IBGE, dr5hn/ODbL, flag-icons).
2. **Multi-step form** - the lead answers a contract-driven questionnaire (company profile + 10 DAMA-DMBOK2 dimensions + 1 commercial question + consent). Na etapa de perfil o lead também descreve em uma frase o que vende e para quem (30–1500 caracteres), informa o site e, se a empresa for do Brasil, o CNPJ (opcional, numérico ou alfanumérico). Each dimension has 5 levels (1 Inicial · 2 Repetível · 3 Definido · 4 Gerenciado · 5 Otimizado).
3. **Deterministic scoring** - the answers are scored with a fixed formula (weighted aggregate), producing a score band and per-dimension levels. No LLM is involved in the screener.
4. **Persistence** - the lead (incluindo frase, site, CNPJ e estado/subdivisão), the raw answers, and the computed diagnostic are stored in **Supabase**. No PDF is generated at this point.
5. **Business profile (enrichment)** - before any report, the manager reviews a structured profile of the business (`/admin/leads/{leadId}/perfil`). It is generated from the lead's frase/site/CNPJ (BrasilAPI for CNPJ when present; without successful CNPJ data, Exa `search` fallback by company name + site + city/UF; Exa `getContents` for the site; one LLM call via `getStageLlmModel("profile")`) with a verified `identidade` (status, confiança, justificativa, alertas). O gerente edita, corrige site/CNPJ do lead, regera e confirma; lead legado (sem frase, site e CNPJ) fica `origem: legado`/`insuficiente` e pode ser preenchido à mão ou gerado sem perfil. O perfil confirmado é congelado em `business_profiles.perfil_confirmado` e anexado ao `AgentPayload` em memória pelo worker — nunca em `assessment_responses`.
6. **On-demand report** - the **commercial manager**, via the admin panel (`/admin`), clicks "Gerar relatório", which opens the profile review; only a confirmed profile (or an explicit "Gerar sem perfil") lets `generateReport` enqueue the job. The analysis pipeline (researcher + judge + analyst + writer + Arsenal comercial + PDF + email via Resend) runs in the background worker.

The questionnaire content is data-driven: it lives in `docs/snapshot-maturidade-dados.json` and is typed/loaded via a Zod-validated contract in `src/lib/screener/contract.ts`. Changing questions, weights, or score bands is a data change, not a redeploy.

---

## 2. Tech Stack

| Concern | Choice |
| --- | --- |
| Framework | **Next.js** (App Router) |
| Language | **TypeScript** (strict) |
| UI | React + Tailwind CSS |
| Form UI | Custom multi-step form (no heavy chatbot/metadata SDK) |
| Scoring | Deterministic engine (`src/lib/screener/scoring.ts`) from a JSON contract |
| Report generation | PDF (server-side) via **@react-pdf/renderer** |
| Database + Storage | **Supabase** (PostgreSQL gerenciado) |
| Email | **Resend** (envio do PDF ao time comercial) |
| Auth | **Supabase Auth** (painel admin do gerente) + **`INTERNAL_API_KEY`** para o proxy. Sem login de lead — cadastro direto na landing |

---

## 3. Repository Layout

```
diagnos-data-app/
├── AGENTS.md                     # This file - agent system prompt
├── CLAUDE.md                     # Claude Code entry point (imports AGENTS.md)
├── .claude/settings.json         # Claude Code shared permissions (blocks pushes to main)
├── .opencode/                    # OpenCode configuration
│   ├── opencode.json             # OpenCode project config (permissions, MCP)
│   └── command/                  # /init (bootstrap/onboard), /pr (PR into dev)
├── docs/
│   ├── decisions/                # ADRs (Architecture Decision Records)
│   ├── rules/                    # Detailed development rules
│   │   ├── security.md           # Security rules (auth, env vars, Supabase)
│   │   ├── validation.md         # Validation rules (Zod patterns, boundaries)
│   │   ├── architecture.md       # Architecture rules (layers, server/client)
│   │   ├── git-workflow.md       # Dev-first branching, environments, migrations
│   │   └── development-workflow.md  # Development workflow: stages, models, roles, Orca steps (MANDATORY)
│   ├── comercial/                # Catálogo de serviços e grupos de objeção (dados versionados)
│   ├── snapshot-maturidade-dados.json  # Single source of truth for the questionnaire
│   ├── architecture.md           # High-level architecture notes
│   └── data-model.md             # Living schema reference (Supabase)
├── src/                          # Next.js application
│   ├── app/
│   │   ├── page.tsx              # Landing / lead registration (redirects to /diagnostico)
│   │   ├── creditos/             # Página de créditos e licenças (IBGE, dr5hn/ODbL, flag-icons)
│   │   ├── privacidade/          # Página pública de privacidade e retenção (LGPD)
│   │   ├── diagnostico/          # Multi-step screener form
│   │   │   ├── page.tsx
│   │   │   └── page.test.tsx
│   │   ├── r/[token]/            # Public, sanitized diagnostic portal (share link)
│   │   ├── admin/                # Manager panel (lead list, profile review, report generation)
│   │   │   └── leads/[leadId]/perfil/  # Revisão do perfil do negócio antes do relatório
│   │   └── api/
│   │       ├── leads/            # (internal) create lead
│   │       ├── localidades/      # (internal) subdivisões e cidades de qualquer país
│   │       ├── screener/         # (internal) screener submission
│   │       ├── analysis-worker/  # (internal) analysis queue worker (agents + PDF + email)
│   │       ├── public-proxy/     # proxy routes (screener, leads, localidades)
│   │       ├── admin/            # admin internal routes (analysis, scoring-config, business-profile)
│   │       └── admin-proxy/      # admin proxy routes (inclui business-profile)
│   ├── components/               # shared React components (logo, wave divider, admin editor)
│   │   └── analytics/            # tracker do Umami e identificação do lead (LeadIdentity)
│   ├── lib/
│   │   ├── agents/               # LLM agents (profile, research, analyst, writer, judge); commercial*.ts = Arsenal
│   │   ├── analytics/            # config, eventos, cliente, emissor e guarda before-send do Umami
│   │   ├── api/                  # typed client functions (submitLead, submitScreener, business profile, localidades)
│   │   ├── auth/                 # internal-key verification, proxy, manager guard
│   │   ├── business-profile/     # schema Zod do perfil e montagem da entrada dos agentes
│   │   ├── dto/                  # safe response shapes
│   │   ├── email/                # Resend email sending (report)
│   │   ├── geo/                  # lista de ~250 países (dados gerados + bandeiras)
│   │   ├── http/                 # client IP helpers, dispatch do worker
│   │   ├── integrations/         # BrasilAPI (CNPJ), conteúdo do site e busca web via Exa
│   │   ├── localidades/          # UFs brasileiras (IBGE é consultado pelo service)
│   │   ├── privacy/              # textos de medição, retenção e contato da privacidade
│   │   ├── report/               # concrete PDF generator (@react-pdf/renderer)
│   │   ├── repository/           # Supabase data access (lead, assessment, insights, queue, business profile)
│   │   ├── schemas/              # Zod schemas (boundaries)
│   │   ├── screener/             # contract type; scoring; agent payload builder
│   │   ├── service/              # business logic (lead, screen, admin, analysis, business profile, localidades)
│   │   ├── validation/           # validadores puros de CNPJ e site
│   │   └── supabase/             # server/client Supabase clients
│   └── middleware.ts             # rate limiting for public-proxy endpoints
├── supabase/                     # SQL migrations + validation scripts
├── .env.example                  # Environment variable template
├── package.json
└── tsconfig.json
```

---

## 4. The Screener Flow

The screener is the heart of the system. It is fully deterministic and lives under `src/lib/screener/` + `src/app/diagnostico/`.

### 4.1 Contract-driven questionnaire

- **Source of truth:** `docs/snapshot-maturidade-dados.json`
- **Typed loading:** `src/lib/screener/contract.ts` validates it with Zod at module load (`screenerContractSchema`) and exports `SCREENER_CONTRACT`, `DIMENSION_IDS`, `CONTEXT_IDS`.
- Content: 2 context questions, 10 dimensions (each with `id`, `nome`, `peso`, `area_dmbok`, `pergunta`, 5 `opcoes`), 1 commercial question, and a scoring config with score bands.

### 4.2 Public entry (`src/app/diagnostico/page.tsx`)

- Multi-step wizard: info (company profile + frase do negócio, site e CNPJ opcional) → dimensions (10) → commercial (1) → consent.
- Lead identity (name/email/company/leadId/país) is hydrated from `sessionStorage` (`diagnos_lead`, written by the landing form via `src/lib/lead-storage.ts`); answers — including frase, site e CNPJ — are persisted to `localStorage` as draft (anti-abandonment).
- On submit it calls `submitScreener` (`src/lib/api/client.ts`) which POSTs to `/api/public-proxy/screener`.

### 4.3 Submission pipeline (`src/app/api/screener/route.ts` + `src/lib/service/screen-service.ts`)

```
client → /api/public-proxy/screener → (injects x-internal-api-key) → /api/screener
  → validate body (screenerSubmissionSchema, Zod: businessDescription 30–1500, companySite normalizado, cnpj opcional)
  → screenService.submitScreener:
      1. honeypot check   (website filled → silently ok)
      2. resolve lead (by leadId from sessionStorage, fallback by email)
      3. block resubmission (existing assessment → 409)
      4. CNPJ opcional no BR (400 se lead não-BR enviar CNPJ)
      5. compute scores (src/lib/screener/scoring.ts)
      6. build agent payload (src/lib/screener/agent-payload.ts)   [consumed later by analysis agents]
         empresa ganha descricao_negocio, site, cnpj e estado_nome (código em `estado`)
      7. persist business fields (leads.business_description/company_site/cnpj), assessment response
         + diagnostic (Supabase), lead → status `concluido`
      → { ok: true }   (no PDF, no email — report is generated on demand)
```

### 4.4 Report generation (on demand, manager-driven, in two steps)

- Manager logs into `/admin` (Supabase Auth). "Gerar relatório" (na lista ou no detalhe do lead) navega para `/admin/leads/{leadId}/perfil` e **não** enfileira o pipeline.
- **Passo 1 — perfil do negócio** (`src/lib/service/business-profile-service.ts`; rotas internas `/api/admin/business-profile/*`, proxies `/api/admin-proxy/business-profile/*`):
  - Abrir a página sem perfil dispara uma geração síncrona com orçamento de 60 s: BrasilAPI para o CNPJ quando presente (6 s; `qsa` é descartado), Exa `getContents` do site (15 s; persiste só título e contagem) e, quando não há dados de CNPJ (`ok`), busca web Exa por nome + site + cidade/UF (10 s; persiste `fontes.web` com status/resultados/caracteres), mais exatamente uma chamada de LLM `getStageLlmModel("profile")`.
  - Regras determinísticas limitam o que o LLM sugere: `identidade.status` (`confirmada`/`provavel`/`divergente`/`insuficiente`), `confirmada` exige ≥ 2 fontes coerentes (`site`, `cnpj`, `frase`, `web`), UF/município divergentes ou situação cadastral ≠ ATIVA viram alerta e teto `provavel`; o status só vira `insuficiente` (confiança ≤ 0,3) sem CNPJ `ok`, site `ok` e web `ok`; lead sem frase, site e CNPJ fica `origem: legado` com identidade `insuficiente` (sem chamadas externas).
  - O gerente edita todos os campos (`PUT .../[leadId]`), corrige site/CNPJ do lead (`PUT .../[leadId]/inputs`, inclusive em lead legado) e regera (`generate` com `regenerate: true`, que descarta edições). Geração concorrente responde 409.
  - `POST .../confirm` grava `perfil_confirmado` (editado ?? gerado), autoria, `modelo_negocio`/`pais`/`uf`/`municipio`, registra o log `perfil_confirmado` e chama `adminService.generateReport`.
- `adminService.generateReport` recusa com 409 ("Confirme o perfil do negócio antes de gerar o relatório") qualquer lead sem perfil `confirmado` — inclusive quando chamado por `/api/admin/analysis/reprocess`. `sem_perfil = true` só existe quando o gerente escolhe "Gerar sem perfil". Com o perfil confirmado, valida status/diagnóstico e enfileira o job na pgmq `analysis_jobs`.
- The worker (`/api/analysis-worker`, triggered every 5 min by a **Coolify Scheduled Task** with `x-internal-api-key` or `Authorization: Bearer $CRON_SECRET` — see `supabase/migrations/0015_worker_cron.sql`; there is no Vercel cron) loga os IDs de modelo por etapa (`research`, `analyst`, `writer`, `commercial`, `judge`), anexa o perfil confirmado ao `AgentPayload.perfil_negocio` (só quando `status = confirmado` e `sem_perfil = false`; caso contrário segue no caminho legado), roda o pipeline (`src/lib/agents/`: researcher via Exa, judge (rubrica `docs/agents/skills/juiz-mercado.md`, até `LLM_JUDGE_MAX_RETRIES` refações), analyst + writer via LLM), persiste em `market_insights` (incluindo `research_review`), gera o PDF enriquecido (`src/lib/report/report-generator.ts`) e envia por email ao gerente (`src/lib/email/send-report.ts`, Resend). The researcher uses `resolveResearchLocale` (`src/lib/agents/research-locale.ts`) para buscar no idioma predominante e país da empresa do lead; o relatório permanece em pt-BR.
- O pesquisador roda a metodologia de deep research de `docs/agents/skills/deep-research.md` (com fallback embutido). Com perfil `confirmada`/`provavel`, a identidade vem do perfil (`origem: "perfil"`) e as buscas de identidade/domínio não rodam; a baseline são exatamente 3 buscas sobre o mercado do cliente (`mercado`, `uso_dados`, `indicadores`, montadas de `modelo_negocio_detalhe`, `clientes_alvo` e até 2 `palavras_chave_mercado`), nunca faturamento/porte. Concorrentes por perfil usam `concorrentesPerfil` + `findSimilar` quando o cliente Exa oferece.
- Limites fixos por execução do pesquisador: no máximo **14 buscas Exa**, **3 chamadas de LLM** e **120 s**. Estourar um limite degrada com segurança (`encerramento`: `completo`, `orcamento_esgotado`, `tempo_esgotado`, `falha_llm`) sem derrubar o pipeline.
- Achados chegam ao analista com fontes filtradas contra as URLs realmente devolvidas pelo Exa.
- O analista separa `contexto_concorrentes` (concorrentes diretos: mesmo modelo de negócio e público) de `referencias_mercado` (líderes/similares de outro porte, região ou modelo adjacente), removendo o próprio lead das duas listas; PDF e portal mostram os dois grupos ("Concorrentes diretos" e "Referências de mercado").
- Depois do redator, o worker roda o agente comercial (`src/lib/agents/commercial.ts`, skill SPIN + catálogo) e persiste em `market_insights.arsenal`; o PDF leva 3 páginas extras de Arsenal Comercial após o diagnóstico. Se o agente comercial falhar, o relatório sai sem as páginas do Arsenal.

---

## 5. Domain Model (DAMA-DMBOK2)

**DAMA-DMBOK2, cap. 15 (Data Management Maturity Assessment) is the single methodological reference** for the diagnostic. Contract, PDF, and portal cite no other maturity model.

Maturity is assessed across **10 dimensions** defined in `docs/snapshot-maturidade-dados.json`, each mapped to a DMBOK2 knowledge area in its `area_dmbok` field:

| Dimension | DMBOK2 knowledge area (`area_dmbok`) |
| --- | --- |
| Governança e Responsabilidade | Data Governance |
| Patrocínio Executivo e Business Case | Data Governance (Data Strategy) |
| Arquitetura e Integração | Data Architecture / Data Integration |
| Qualidade de Dados | Data Quality |
| Metadados e Rastreabilidade | Metadata Management |
| Dados Mestres e Cadastros | Reference & Master Data |
| Segurança e Conformidade (LGPD) | Data Security |
| Consumo e Autonomia Analítica | Data Warehousing & BI |
| IA, Modelos e Analytics Avançado | Big Data & Data Science |
| Time e Capacidade | Data Management Organization & Role Expectations |

- **Levels** per dimension (1–5, DMBOK2 cap. 15 scale): 1 Inicial · 2 Repetível · 3 Definido · 4 Gerenciado · 5 Otimizado (labels in `meta.escala_niveis`; the per-question descriptions are in the JSON).
- **Score**: `score_final = Σ(nivel_dimensão × peso_dimensão) / 100` (weights in the JSON).
- **Bands**: always the limits of `scoring.faixas`, the same for every segment - Inicial [1.0,1.8), Emergente [1.8,2.6), Estruturado [2.6,3.4), Gerenciado [3.4,4.2), Otimizado [4.2,5.0]. `recalibrated_bands` limits are never used for classification.
- **Sector specificity** comes only from the segment/porte weight multipliers in `docs/scoring-calibration.json`. The sector texts stay as the stage descriptions (`descricao` of the band with the same `rotulo`), never as different limits.
- **Method positioning** (verbatim, `meta.referencia`): "Índice proprietário da Rhema Data, estruturado sobre as áreas de conhecimento do DAMA-DMBOK2 e sua abordagem de avaliação de maturidade (cap. 15), com pesos ajustados ao segmento e ao porte da empresa. Instrumento de triagem por autoavaliação; não é certificação."
- **User-facing texts** (index label, scale legend, method note, weight and score formats) come from `src/lib/maturity/methodology.ts`. PDF and portal consume that module and never hardcode the strings.
- **Reporting rules**: report the band not a precise decimal; highlight the lowest dimension as the top risk; flag imbalance when >3 levels separate max vs min; flag C-level optimism internally.
- **Arsenal Comercial**: material interno do gerente, gerado pelo agente comercial e entregue só no PDF (download do admin e e-mail ao comercial); nunca aparece no portal `/r` nem em rota pública.

---

## 6. Environment Variables

See `.env.example`. Key variables:

```
# Supabase (secrets only in server-side modules)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Resend
RESEND_API_KEY=
RESEND_FROM_EMAIL=Diagnos <no-reply@your-domain.com>
MANAGER_NOTIFICATION_EMAIL=comercial@example.com

# Comma-separated allowlist of manager emails for /admin. Required: empty/missing denies everyone (fail-closed).
MANAGER_EMAILS=

# Internal key (server-only) used by the proxy to authenticate internal calls. 32+ random chars. NEVER expose to client.
INTERNAL_API_KEY=

# Fixed app origin (required in production). Used by the proxy and worker dispatch — NEVER derive from Host/x-forwarded-* headers.
NEXT_PUBLIC_APP_URL=

# LLM provider (OpenAI-compatible, Command Code) and Exa market research. Validated in src/lib/env.ts.
LLM_BASE_URL=
LLM_API_KEY=
EXA_API_KEY=

# Alternative worker auth (Authorization: Bearer $CRON_SECRET) for the scheduler calling /api/analysis-worker.
CRON_SECRET=

# Pipeline de agentes: um modelo por etapa (Command Code; mesmo LLM_BASE_URL/LLM_API_KEY).
# Vazia ou ausente cai em LLM_MODEL (default deepseek/deepseek-v4.1-flash).
LLM_MODEL=deepseek/deepseek-v4.1-flash
LLM_PROFILE_MODEL=deepseek/deepseek-v4.1-flash
LLM_RESEARCH_MODEL=deepseek/deepseek-v4.1-flash
LLM_ANALYST_MODEL=minimax/minimax-m4
LLM_WRITER_MODEL=deepseek/deepseek-v4.1-flash

# Agente juiz da pesquisa (server-only). Esforço padrão high; refações padrão 1.
LLM_JUDGE_MODEL=meta/muse-ember
LLM_JUDGE_REASONING_EFFORT=high
LLM_JUDGE_MAX_RETRIES=1
LLM_JUDGE_ENABLED=true

# Analytics (Umami) — todas opcionais, vazias por padrão (desligado).
# Sem essas variáveis, nenhum script é renderizado e nenhuma chamada de rede é feita.
NEXT_PUBLIC_UMAMI_SCRIPT_URL=
NEXT_PUBLIC_UMAMI_WEBSITE_ID=
UMAMI_HOST_URL=
UMAMI_WEBSITE_ID=
UMAMI_DASHBOARD_URL=
ANALYTICS_SERVER_ENABLED=
```

Modelo por etapa (`src/lib/agents/llm.ts`: `getStageModelId(stage)` / `getStageLlmModel(stage)`):

| Etapa (`stage`) | Variável | Default | Recomendado |
| --- | --- | --- | --- |
| `profile` | `LLM_PROFILE_MODEL` | `LLM_MODEL` | `deepseek/deepseek-v4.1-flash` |
| `research` | `LLM_RESEARCH_MODEL` | `LLM_MODEL` | `deepseek/deepseek-v4.1-flash` |
| `analyst` | `LLM_ANALYST_MODEL` | `LLM_MODEL` | `minimax/minimax-m4` |
| `writer` | `LLM_WRITER_MODEL` | `LLM_MODEL` | `deepseek/deepseek-v4.1-flash` |
| `judge` | `LLM_JUDGE_MODEL` | `LLM_MODEL` | `meta/muse-ember` |
| `commercial` | — (usa `LLM_MODEL`) | `deepseek/deepseek-v4.1-flash` | `deepseek/deepseek-v4.1-flash` |

String vazia conta como ausente. O worker loga `research=… analyst=… writer=… commercial=… judge=…` no início de cada execução; a geração do perfil grava o modelo usado em `business_profiles.modelo`.

`NEXT_PUBLIC_*` vars are bundled into client JS — NEVER put secrets there.

Analytics é opcional e desligado por padrão: sem as seis variáveis acima, nenhum script do Umami é renderizado e nenhuma chamada de rede é feita. No Coolify, `NEXT_PUBLIC_*` precisam ser definidas como variável de build e de runtime, com redeploy.

---

## 7. Conventions

### Code style
- **TypeScript strict mode.** No `any` unless explicitly justified.
- **No comments unless they explain *why*.** Prefer self-documenting code.
- Use **named exports** for functions/types; default exports only for React pages/components.
- Use `import type` for type-only imports.
- Prefer `satisfies` over type assertions.
- Follow existing patterns in the file you are editing.

### Layered backend (ADR-007)
- **Route (thin)** → **Service (logic)** → **Repository (data)** → **DTO (safe shape)**.
- Routes: auth, validation, error mapping only. No business logic.
- Services: business logic, orchestration, throw typed errors.
- Repositories: Supabase data access with explicit column selection.
- DTOs: safe shapes returned to client. Never raw DB rows.

### Validation
- Use **Zod** for all runtime validation (request bodies, config, contract).
- Validate at the boundary: API route → service input.
- Use `.strict()` on all boundary Zod schemas to reject unknown keys.
- Prefer `safeParse` over `parse` at boundaries (you control the HTTP response).
- Infer types from schemas (`z.infer<typeof schema>`), never define types manually that should come from a schema.

### Errors
- Services throw typed errors (e.g. `AdminServiceError`, `ScreenServiceError`, `LeadServiceError`) carrying an HTTP status.
- Map errors to proper HTTP status codes in the API route.
- Never leak stack traces or internal messages to the client — return generic messages (`{ error: "Erro interno" }`).

### Testing
- Unit tests for services, scoring, contract, schemas in `*.test.ts`.
- Component tests for the screener page in `*.test.tsx` (Vitest + Testing Library).
- Mock external calls (Supabase, email) in tests — never hit real services.
- Run tests with `npm run test` (Vitest).

### Commands
- `npm run dev` — start Next.js dev server.
- `npm run build` — production build.
- `npm run lint` — lint.
- `npm run test` — run tests.
- `npm run typecheck` — run `tsc --noEmit`.
- `npm run test:smoke` / `npm run test:smoke:arsenal` — end-to-end smoke flows (local Supabase only, never production).
- `npm run pdf:sample` — generate a sample report PDF.

---

## 8. Security Rules

> Full details: `docs/rules/security.md`

### 8.1 Auth Verification — Every Route, Every Action

Every API route and Server Action MUST verify authentication before any operation. Never rely solely on middleware/proxy.ts for auth — re-verify at the data boundary (middleware can be bypassed: GHSA-267c-6grr-h53f, CVE-2025-29927).

```typescript
// ✅ GOOD
export async function POST(req: Request) {
  const session = await verifySession(req);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = CreateSchema.safeParse(await req.json());
  if (!result.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  // ... proceed
}

// ❌ BAD: no auth check
export async function POST(req: Request) {
  const body = await req.json();
  await db.insert(body);
}
```

### 8.2 Secret Comparison & Rotation

- Use `crypto.timingSafeEqual` for comparing secret values (internal key, cron secret). Never use `===`.
- Hash both values before comparison to handle different lengths (see `src/lib/auth/internal-key.ts`).
- If a future feature needs one-time tokens or secrets, hash with SHA-256 before storage and never persist plaintext.

### 8.3 Frontend Never Handles Auth Directly

- Frontend calls ONLY proxy routes (`/api/public-proxy/*`, `/api/admin-proxy/*`).
- Frontend NEVER stores, reads, or manipulates `INTERNAL_API_KEY`.
- Frontend NEVER calls internal `/api/*` routes directly.
- The proxy injects the internal key server-side.

### 8.4 Environment Variables

- `NEXT_PUBLIC_*` vars are bundled into client JS — NEVER put secrets there.
- Read server secrets through `src/lib/env.ts` or `src/lib/supabase/server.ts`. Direct `process.env` access is limited to existing auth helpers (`src/lib/auth/*`), the worker route and the email sender; don't spread it further.
- Validate env vars with Zod (fail fast if misconfigured).
- `MANAGER_EMAILS` is fail-closed: an empty or missing allowlist denies every admin request.

### 8.5 Error Handling — Never Leak Internals

- NEVER return stack traces, internal error messages, or `String(err)` to the client.
- Log detailed errors server-side with correlation IDs.
- Return generic messages: `{ error: "Erro interno" }`.
- Map typed errors to HTTP status codes (→ 400, 401, 409, 500, 502, …).

### 8.6 Supabase Security

- Service role client ONLY in server-side modules. Add `import "server-only"` to enforce.
- Use `supabase.auth.getUser()` (server-verified), NEVER `supabase.auth.getSession()` (client-parsed).
- Never use user-provided IDs as privileged query params — always use the session's userId.
- RLS enabled on all tables as defense-in-depth.

### 8.7 Analytics

- **Nenhum dado pessoal em eventos de analytics:** só o `leadId` (UUID opaco) como Distinct ID, sempre via `sanitizeEventData`. Nome, e-mail, telefone, empresa, cargo, site, CNPJ, frase do negócio e respostas do questionário nunca vão a `track`, `identify` nem ao emissor do servidor.
- O tracker do navegador não envia eventos de `/admin`, `/api` ou `/r/`; `report_opened` sai só do servidor.

---

## 9. Data Validation Rules

> Full details: `docs/rules/validation.md`

### 9.1 Zod at Every Trust Boundary

Every point where untrusted data enters the application MUST be validated with Zod:

- API route bodies → `safeParse` before any logic.
- Config/contract JSON → `parse` at module load (fail fast).
- Environment variables → `parse` at module load (fail fast).
- External API responses → `safeParse` before consuming.

### 9.2 Schema Conventions

- Define schemas in `src/lib/schemas/` (app) or in `src/lib/screener/contract.ts` (contract).
- Infer types from schemas: `type MyType = z.infer<typeof mySchema>;`
- Use `.strict()` on all boundary schemas to reject unknown keys (prevents mass-assignment).
- Use `safeParse` (returns result) not `parse` (throws) at boundaries.

### 9.3 Validation Error Responses

- Return 400 for validation failures with structured errors.
- Format: `{ error: "Dados inválidos", issues: { field: [...] } }`
- Use `error.flatten()` or `error.issues` for structured output.
- Never expose raw `ZodError` to client — flatten first.

---

## 10. Architecture Enforcement

> Full details: `docs/rules/architecture.md`

### 10.1 Layered Backend (ADR-007)

```
Route (thin) → Service (logic) → Repository (data) → DTO (safe shape)
```

- **Routes**: auth, validation, error mapping only. No business logic.
- **Services**: business logic, orchestration. Throw typed errors.
- **Repositories**: data access via Supabase client. Explicit column selection.
- **DTOs**: safe data shapes returned to client. Never raw DB rows.

### 10.2 Server/Client Boundary

- Default: Server Component. Add `"use client"` only for interactivity/hooks/browser APIs.
- Never import server-only modules (`supabase/server.ts`, `process.env` secrets) into client components.
- Use `import "server-only"` on modules that must never reach the browser.
- Props passed to Client Components must be serializable — no functions, no secrets.

### 10.3 Proxy Pattern (ADR-007)

- Client → `/api/public-proxy/*` → (injects `INTERNAL_API_KEY`) → `/api/*`
- Manager → `/api/admin-proxy/*` → (Supabase session + `MANAGER_EMAILS` check, injects `INTERNAL_API_KEY`) → `/api/admin/*` (which re-verifies).
- Adding a new endpoint: internal route → proxy route → client function → rate limiting (add the path to `RATE_LIMITED_PATHS`/`RATE_LIMITS` in `src/middleware.ts`).

---

## 11. Working with OpenCode

- OpenCode config lives in `.opencode/opencode.json`.
- The `/init` command (`.opencode/command/init.md`) bootstraps and onboards the project. Run it when starting fresh.
- The `/pr` command (`.opencode/command/pr.md`) runs lint/typecheck/test/build, pushes the branch and opens a PR into `dev`.
- Project skills live in `.opencode/skills/` (create-adr, frontend-design, grill-with-docs, harness-eval, tlc-spec-driven).
- `.opencode/opencode.json` loads `AGENTS.md` and `docs/rules/development-workflow.md` as instructions.
- After editing any `.opencode/**` file, **restart OpenCode** for changes to take effect.
- Claude Code reads `CLAUDE.md` (which imports this file and `docs/rules/development-workflow.md`) and `.claude/settings.json`. Orca uses `origin/dev` as the default base ref for new worktrees (section 13).

---

## 12. Definition of Done

A task is done when:
- [ ] Code follows the conventions in section 7.
- [ ] Inputs and config are validated with Zod at the boundary.
- [ ] Zod schemas use `.strict()` at boundaries.
- [ ] Types inferred from schemas, not manually duplicated.
- [ ] Business logic lives in services behind the layered backend (Route → Service → Repository → DTO).
- [ ] Errors are typed and mapped to HTTP status codes.
- [ ] Error responses never leak stack traces or internal details.
- [ ] Auth/`INTERNAL_API_KEY` verified in every API route (per section 8.1).
- [ ] No `NEXT_PUBLIC_*` prefix on secret env vars.
- [ ] Rate limiting on new public-facing endpoints.
- [ ] `import "server-only"` on server-only modules.
- [ ] The questionnaire source of truth (`docs/snapshot-maturidade-dados.json`) + contract are in sync.
- [ ] Tests pass (if tests exist for the touched area).
- [ ] `npm run lint` and `npm run build` pass.
- [ ] No secrets are committed; env vars are documented in `.env.example`.
- [ ] Work was branched from `origin/dev`, the PR targets `dev`, and the change was verified locally against the Docker Supabase (section 13).
- [ ] Nothing was pushed or merged to `main`; migrations were applied to the local database only.
- [ ] Spec `verification.md`, `.specs/STATE.md` and affected ADRs are updated (`docs/rules/development-workflow.md`), when applicable — docs-only changes may skip the spec files.


---

## 13. Git Workflow, Development Workflow & Deployment

> Full details: `docs/rules/git-workflow.md` (branches, migrations, env vars) and **`docs/rules/development-workflow.md` (mandatory development workflow)**.

| | Branch | Where it runs | Deploy |
| --- | --- | --- | --- |
| **dev** (integration) | `dev` | Locally, on each developer's machine (`npm run dev` + Docker Supabase) | No hosted environment |
| **prod** | `main` | https://diagnosdata.rhemadata.com (Coolify) | Automático via webhook no push/merge para `main`; confirme o deployment no Coolify |

### 13.1 Rules

- All work (feature, fix, refactor, migration, docs) branches from `origin/dev` as `feat/<slug>` or `fix/<slug>`, and is merged into `dev` through a PR with base `dev` (`/pr`).
- Before calling a change done, test it locally against the Docker Supabase (gate + smoke).
- `dev` → `main` is a separate promotion PR, opened and merged only when the owner asks. Merging to `main` triggers the Coolify deployment via GitHub webhook; confirm the deployment finished before calling it published.
- **Never** commit, push, merge or force-push to `main`. Never open a PR with base `main` on your own initiative.
- **Never** deploy, restart, roll back or change env vars on the prod Coolify app, or run SQL/migrations on the prod database, without explicit instruction in the current conversation.
- Migrations must apply on an empty database, are applied to the local Supabase first, and to production only as part of a promotion the owner asked for — **before** `main` is deployed to production.
- New env vars go to `.env.example` and to the prod Coolify app. Local `.env.local` points at the local Supabase, never prod.
- Production builds run on Coolify with Nixpacks. `NEXT_PUBLIC_*` are inlined at build time: set them in the Coolify app and redeploy after changing them.
- No tokens or passwords in tracked files; reference env vars instead.

### 13.2 Development workflow — **read `docs/rules/development-workflow.md`**

> **MANDATORY:** before planning, implementing, reviewing, testing or integrating any feature or fix, read [`docs/rules/development-workflow.md`](docs/rules/development-workflow.md). It defines the stages (plan → execute → review → test → integrate → close), the model used in each stage, your role, and the Orca/opencode operational steps.

Summary (the doc is authoritative): one orchestrator runs everything via Orca `/orchestration`; **every change is one spec**; the orchestrator and the planner **must load the `tlc-spec-driven` skill** before writing or updating any spec (Claude Code: `/tlc-spec-driven`; OpenCode: `.opencode/skills/tlc-spec-driven/`); work lands in `dev` via PR; the owner promotes `dev` to `main`.

### 13.3 Typical sequence

```bash
git fetch origin && git switch -c feat/<slug> origin/dev
# ...work, then
npm run lint && npm run typecheck && npm run test && npm run build
git push -u origin feat/<slug>
gh pr create --base dev
```
