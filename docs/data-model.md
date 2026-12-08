# Modelo de Dados — Diagnos Data App

Documento **vivo** do modelo de dados (Supabase/PostgreSQL). Este é o ponto único de referência para o schema. **Sempre que o schema mudar, atualize este documento no mesmo commit da migration** (ver [Como manter atualizado](#como-manter-atualizado)).

## Diagrama (Mermaid ER)

```mermaid
erDiagram
    leads ||--o| diagnostics : "tem"
    leads ||--o| assessment_responses : "tem"
    leads ||--o| market_insights : "tem"

    leads {
        uuid id PK
        text name
        text company "nullable"
        text phone "nullable"
        citext email UK
        text role
        text status "pendente | concluido"
        boolean consent
        timestamptz consent_at "nullable"
        timestamptz created_at
        text city "nullable"
        text state "nullable, check 27 UFs"
        text pais "default BR, ISO alfa-2"
    }
    diagnostics {
        uuid id PK
        uuid lead_id FK UK
        numeric overall_score
        smallint overall_level
        jsonb dimension_scores
        jsonb narrative
        jsonb chart_data
        text pdf_path "nullable, nao usado no codigo"
        timestamptz created_at
    }
    assessment_responses {
        uuid id PK
        uuid lead_id FK UK
        jsonb context
        jsonb answers
        jsonb commercial_answer
        jsonb consent
        jsonb agent_payload
        timestamptz created_at
    }
    market_insights {
        uuid id PK
        uuid lead_id FK UK
        jsonb research
        jsonb analysis
        jsonb insights
        jsonb sources
        text status
        text error
        jsonb research_review "nullable, veredito do juiz"
        timestamptz created_at
        timestamptz updated_at
        timestamptz queued_at
        timestamptz processing_started_at
        timestamptz completed_at
        integer attempts
        jsonb arsenal "nullable, Arsenal Comercial"
    }
    leads ||--o| analysis_job_logs : "registra"
    analysis_job_logs {
        uuid id PK
        uuid lead_id FK
        text step
        text message
        integer duration_ms
        timestamptz created_at
    }
    leads ||--o{ share_tokens : "compartilha"
    share_tokens {
        uuid id PK
        uuid lead_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at "nullable"
        uuid created_by "nullable"
        timestamptz created_at
    }
```

## Visão Geral

O modelo gira em torno de **`leads`** (o cliente). Cada lead pode ter:

- **Um `assessment_response`** — respostas completas da autoavaliação + `agent_payload` consumido pelos agentes de análise (1:1).
- **Um `diagnostic`** — resultado do diagnóstico (1:1).
- **Um `market_insights`** — resultado do pipeline de agentes (research, analysis, insights + fontes) por lead (1:1), preenchido em background pelo worker de análise quando o gerente clica em "Gerar relatório".

> As tabelas `access_tokens`, `sessions` e `session_drafts` do fluxo antigo de token foram removidas na migration `0008_remove_token_flow` (junto com a RPC `mark_expired_tokens` e o status `token_gerado` de leads).

Todas as tabelas têm **RLS habilitado sem policies** para `anon`/`authenticated` — o acesso é feito apenas via **service-role** (server-side). Gerentes são gerenciados pelo **Supabase Auth** (`auth.users`), sem tabela própria.

---

## Referência das Tabelas

### `leads`

| Coluna | Tipo | Constraints |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `name` | `text` | not null |
| `company` | `text` | nullable |
| `phone` | `text` | nullable |
| `email` | `citext` | not null, **unique** (case-insensitive) |
| `role` | `text` | not null |
| `status` | `text` | not null, default `'pendente'`, **check** in (`pendente`,`concluido`) |
| `consent` | `boolean` | not null, default `false` |
| `consent_at` | `timestamptz` | nullable |
| `created_at` | `timestamptz` | not null, default `now()` |
| `city` | `text` | nullable (cidade da empresa) |
| `state` | `text` | nullable, **check** nas 27 UFs (`leads_state_uf_check`) |
| `pais` | `text` | not null, default `'BR'`, **check** `^[A-Z]{2}$` (`leads_pais_format_check`) e `pais = 'BR' or state is null` (`leads_state_only_br_check`) |

**Ciclo de status**: `pendente` (cadastro na landing) → `concluido` (submit do screener). Leads `pendente` podem ser reutilizados por novo cadastro do mesmo email; leads `concluido` são bloqueados (409).

**Localização**: `city` e `state` vêm do cadastro da landing (obrigatórios na aplicação) e alimentam o contexto de busca de concorrentes. São **nullable** porque leads antigos não têm localização e não há backfill. `state` guarda a sigla da UF e tem **check** (`leads_state_uf_check`) restrito às 27 UFs. Migration: `0018_lead_location`.

**País**: `pais` guarda o código ISO 3166-1 alfa-2 da empresa (default `'BR'`, que cobre os leads antigos). É obrigatório na aplicação e validado contra a lista de `src/lib/geo/countries.ts`; o idioma predominante é **derivado** dessa lista (não há coluna `idioma` em `leads`) e vai como snapshot no `agent_payload`. `state` é nulo quando `pais` é diferente de `BR`. Migration: `0019_lead_pais`.

**RLS**: habilitado, sem policies (service-role only).

### `diagnostics`

| Coluna | Tipo | Constraints |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `lead_id` | `uuid` | not null, **FK** → `leads(id)` `on delete cascade`, **unique** (1:1) |
| `overall_score` | `numeric(3,2)` | not null, **check** 0–5 |
| `overall_level` | `smallint` | not null, **check** 0–5 |
| `dimension_scores` | `jsonb` | not null, default `'[]'` |
| `narrative` | `jsonb` | not null, default `'{}'` |
| `chart_data` | `jsonb` | not null, default `'{}'` |
| `pdf_path` | `text` | nullable (não usado no código) |
| `created_at` | `timestamptz` | not null, default `now()` |

**Índices**: `diagnostics_lead_id_idx`.

**RLS**: habilitado, sem policies (service-role only).

### `assessment_responses`

| Coluna | Tipo | Constraints |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `lead_id` | `uuid` | not null, **FK** → `leads(id)` `on delete cascade`, **unique** (1:1) |
| `context` | `jsonb` | not null |
| `answers` | `jsonb` | not null |
| `commercial_answer` | `jsonb` | not null |
| `consent` | `jsonb` | not null |
| `agent_payload` | `jsonb` | not null (lido pelo worker de análise) |
| `created_at` | `timestamptz` | not null, default `now()` |

**Índices**: `assessment_responses_lead_id_idx`.

**RLS**: habilitado, sem policies (service-role only).

**`agent_payload.empresa.dominio_email`** (campo novo no `jsonb`, sem migration):

| Campo | Tipo | Valores / observações |
| --- | --- | --- |
| `empresa.dominio_email` | `text` nullable / opcional | domínio corporativo extraído do e-mail do lead, sempre em **minúsculas** (ex.: `gruposilva.com.br`). `null` quando o e-mail usa um provedor genérico — gmail, hotmail, outlook, yahoo, yahoo.com.br, icloud, live, msn, bol, uol, terra, ig, protonmail, proton, aol, gmx, zoho, yandex (**18 provedores**, `src/lib/agents/email-domain.ts`). **Ausente** (`undefined`) em leads gravados antes do campo existir. |

Sinal **fraco**: serve apenas para desambiguar a identidade da empresa no researcher e **nunca** vira termo de busca (`query`). Como vive dentro do `jsonb`, leads antigos permanecem válidos sem backfill nem migration.

### `market_insights`

| Coluna | Tipo | Constraints |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `lead_id` | `uuid` | not null, **FK** → `leads(id)` `on delete cascade`, **unique** (1:1) |
| `research` | `jsonb` | not null, default `'{}'` |
| `analysis` | `jsonb` | not null, default `'{}'` |
| `insights` | `jsonb` | not null, default `'[]'` |
| `sources` | `jsonb` | not null, default `'[]'` |
| `status` | `text` | not null, default `'pendente'`, **check** in (`pendente`,`processando`,`analisado`,`falha`) |
| `error` | `text` | nullable |
| `created_at` | `timestamptz` | not null, default `now()` |
| `updated_at` | `timestamptz` | not null, default `now()` |
| `queued_at` | `timestamptz` | nullable (preenchido no enqueue) |
| `processing_started_at` | `timestamptz` | nullable (preenchido no `read` da fila) |
| `completed_at` | `timestamptz` | nullable (preenchido no ack de sucesso) |
| `attempts` | `integer` | not null, default `0` (incrementado a cada `read`) |
| `arsenal` | `jsonb` | nullable (Arsenal Comercial gerado pelo agente; `null` quando o agente falha) |
| `research_review` | `jsonb` | nullable (veredito do agente juiz: status, score, notas, histórico; migration `0020_agent_judge`) |

**Índices**: `market_insights_lead_id_idx`.

**Arsenal Comercial**: a coluna `arsenal` guarda o material interno da reunião de venda gerado pelo agente comercial no worker (pontos-chave, serviço ideal, objeções e perguntas SPIN). É sempre sobrescrita no `upsert` (valor novo ou `null`); `null` significa que o agente falhou e o PDF saiu sem o Arsenal. Nunca é exposta no portal. Migration: `0021_market_insights_arsenal`.

**RLS**: habilitado, sem policies (service-role only).

**Fila**: os jobs de análise são enfileirados na fila `analysis_jobs` (extensão `pgmq`) via wrappers `security definer` `analysis_queue_enqueue(uuid)` / `analysis_queue_read()` / `analysis_queue_ack(...)` / `analysis_queue_requeue(...)` / `analysis_queue_stats()` / `analysis_queue_cancel(uuid)`, chamados pelo service-role através de `supabase.rpc`. Semântica **read + ack/archive** (ADR-010): `read` usa visibility timeout de 600s (a mensagem não é apagada ao ler; se o worker cair, ela volta à fila), e `ack` arquiva a mensagem em `pgmq_archived` preservando histórico. `analysis_queue_cancel` (migration `0017_analysis_queue_cancel`) marca o insight como `falha` com `error = 'Cancelado pelo gerente'` e arquiva as mensagens pendentes do lead, liberando o reprocessamento. A fila é independente do PostgREST (não exposta a `anon`/`authenticated`).

**`research.identidade`** (objeto novo, opcional no `jsonb`) — quem é a empresa, antes de atribuir qualquer fato a ela:

| Campo | Tipo | Valores / observações |
| --- | --- | --- |
| `status` | `text` | `confirmada` \| `provavel` \| `nao_encontrada` |
| `nome_pesquisado` | `text` | nome da empresa usado na busca de identidade |
| `pontuacao` | `number` | 0–1 (força dos sinais que conferiram) |
| `sinais` | `text[]` | subconjunto de `nome`, `nome_parcial`, `segmento`, `cidade`, `estado`, `dominio_email` |
| `site` | `text` | opcional |
| `descricao` | `text` | opcional |
| `fontes` | `text[]` | URLs que sustentam a identidade |
| `verificacao_llm` | `text` | `sim` \| `nao` \| `incerto` \| `nao_executada` |
| `dominio_email.uso` | `text` | `ausente` \| `ignorado_generico` \| `ignorado_divergente` \| `sem_resultado` \| `confirmou` |
| `dominio_email.dominio` | `text` | opcional; presente só quando o domínio foi aproveitado |

**`research.aprofundamento`** (objeto novo, opcional no `jsonb`) — rodadas extras de deep research sobre os temas que ficaram abertos:

| Campo | Tipo | Valores / observações |
| --- | --- | --- |
| `metodologia` | `text` | `deep-research@N` (versão da skill em `docs/agents/skills/deep-research.md`) ou `fallback` |
| `rodadas` | `integer` | 0–2 |
| `consultas` | `jsonb[]` | `rodada` (1 ou 2), `tema`, `query`, `status` (`ok`/`erro`), `resultados`, `error` (opcional) |
| `achados` | `jsonb[]` | `tema`, `pergunta`, `achado`, `fontes` — `fontes` com **ao menos 1 URL** |
| `lacunas` | `text[]` | perguntas que ficaram sem fonte |
| `encerramento` | `text` | `completo` \| `orcamento_esgotado` \| `tempo_esgotado` \| `falha_llm` |
| `feedback_aplicado` | `boolean` | `true` quando um feedback do juiz (F3) foi recebido e entrou nos prompts do pesquisador |
| `idioma` | `text` | idioma das buscas (ex.: `pt-BR`) |

Ambos são **opcionais** no `jsonb`: registros criados antes da feature continuam válidos e **nenhuma migration é necessária**.

### `analysis_job_logs`

| Coluna | Tipo | Constraints |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `lead_id` | `uuid` | not null, **FK** → `leads(id)` `on delete cascade` |
| `step` | `text` | not null, **check** in (`enqueued`,`started`,`researcher`,`analyst`,`writer`,`pdf`,`email`,`completed`,`failed`,`pdf_failed`,`email_failed`,`requeue`,`judge`,`research_retry`,`arsenal`,`arsenal_failed`) |
| `message` | `text` | nullable (ex.: mensagem de erro no `failed`) |
| `duration_ms` | `integer` | nullable (duração da etapa, quando aplicável) |
| `created_at` | `timestamptz` | not null, default `now()` |

**Índices**: `analysis_job_logs_lead_created_idx`, `analysis_job_logs_created_idx`.

**RLS**: habilitado, sem policies (service-role only).

**Ciclo de eventos**: `enqueued` (no enqueue) → `started`/`researcher`/`judge`/`research_retry`/`analyst`/`writer`/`arsenal`/`pdf`/`email` (durante o processamento) → `completed` (sucesso) ou `failed` (falha, com a mensagem de erro). O juiz registra um step `judge` por tentativa avaliada (inclusive `erro: ...`) e `research_retry` a cada refação pedida. Uma falha do agente comercial não interrompe o job: registra `arsenal_failed` com a mensagem e o fluxo segue para `pdf`/`email`.

### `share_tokens`

| Coluna | Tipo | Constraints |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `lead_id` | `uuid` | not null, **FK** → `leads(id)` `on delete cascade` |
| `token_hash` | `text` | not null, **unique** (persistido apenas o hash SHA-256 do token) |
| `expires_at` | `timestamptz` | not null (TTL de 90 dias) |
| `revoked_at` | `timestamptz` | nullable (setado na revogação) |
| `created_by` | `uuid` | nullable |
| `created_at` | `timestamptz` | not null, default `now()` |

**Índices**: `share_tokens_lead_id_idx`.

**Relacionamento**: `leads 1—0..1` token ativo por lead; histórico preservado com `revoked_at`/`expires_at`. Um novo token invalida o anterior ativo.

**RLS**: habilitado, sem policies (service-role only). Migration: `0016_portal_share_tokens`.

---

## Como manter atualizado

Este documento é a fonte de verdade do schema. A cada mudança de schema (nova tabela, coluna, constraint, índice ou RLS), **atualize este documento no mesmo commit da migration**:

1. **Diagrama Mermaid** — adicione/altere a entidade e o relacionamento no bloco `erDiagram`.
2. **Referência das tabelas** — atualize a tabela correspondente (colunas, tipos, constraints).
3. **Visão Geral** — ajuste a descrição dos relacionamentos se necessário.
4. **Migration** — a migration SQL e este doc devem ser commitados juntos, para que o histórico de git reflita o schema.

> Regra: **nenhuma migration sem a atualização correspondente deste documento.**

---

## Validação

O script `supabase/scripts/validate_data_model.sql` valida relacionamentos (FK) e constraints (unique, check, cascade) com um lead temporário autossuficiente. Ver `.specs/features/data-model/spec.md` para os critérios de aceite.
