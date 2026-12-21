# Arquitetura — Diagnos Data App

Visão de alto nível da aplicação de Diagnóstico de Maturidade de Dados. Este documento descreve o fluxo, as camadas, o modelo de dados e as decisões arquiteturais. Decisões detalhadas estão registradas como ADRs em `docs/decisions/`.

## Visão Geral

A aplicação é um **Next.js** (App Router) que executa um diagnóstico de maturidade de dados como **triagem de lead-gen**. O fluxo é:

1. **Landing page** — o visitante se cadastra (nome, empresa, telefone, email, cargo, país com bandeira, estado/província e cidade pesquisáveis para ~250 países) e é redirecionado direto para o formulário. Emails duplicados reutilizam o lead pendente; email já concluído é rejeitado (409). O rodapé traz a atribuição ODbL das localidades e `/creditos` lista IBGE, Countries States Cities Database (dr5hn, ODbL 1.0) e flag-icons (MIT).
2. **Formulário** — o lead responde o questionário (perfil da empresa + 10 dimensões DAMA-DMBOK + 1 pergunta comercial + consentimento). Na etapa de perfil ele também descreve em uma frase o que vende e para quem (30–1500), informa o site e, se for do Brasil, o CNPJ opcional (numérico ou alfanumérico).
3. **Scoring determinístico** — as respostas são pontuadas com fórmula fixa (contrato JSON), sem LLM.
4. **Persistência** — lead (incluindo frase, site, CNPJ e estado/subdivisão), respostas e diagnóstico são salvos no Supabase. Nenhum PDF é gerado neste ponto.
5. **Perfil do negócio** — antes de qualquer relatório, o gerente revisa um perfil estruturado do negócio em `/admin/leads/{leadId}/perfil`: frase, CNPJ (BrasilAPI, quando houver), conteúdo do site (Exa `getContents`) e, sem dados de CNPJ, resultados de uma busca web (Exa `search` por nome + site + cidade/UF) alimentam uma chamada de LLM que devolve perfil + identidade verificada (`confirmada`/`provavel`/`divergente`/`insuficiente`). O gerente edita, corrige site/CNPJ do lead, regera e confirma.
6. **Relatório sob demanda** — só um perfil confirmado (ou "Gerar sem perfil" explícito) permite enfileirar o pipeline no worker, que gera o PDF (`@react-pdf/renderer`) e envia por email (Resend).

## Camadas

```
┌────────────────────────────────────────────────────────────────┐
│ Next.js (src/) — App Router                                    │
│ Landing · /creditos · /diagnostico · /admin (+ perfil)         │
│ /api/public-proxy/* → (injeta INTERNAL_API_KEY) → /api/*       │
│ /api/admin-proxy/*  → (injeta INTERNAL_API_KEY) → /api/admin/* │
│ /api/localidades → subdivisões/cidades (IBGE + dr5hn)          │
│ src/lib/agents/ → perfil, pesquisa, análise e Arsenal          │
│                   (Exa + LLM)                                  │
│ src/lib/integrations/ → BrasilAPI + Exa getContents/search     │
│ src/lib/report/ → gerador PDF (@react-pdf/renderer)            │
│ src/lib/email/  → envio via Resend                             │
│ Supabase client → leads, business_profiles, assessments,       │
│                   diagnostics, insights                        │
└────────────────────────────────────────────────────────────────┘
```

- **Routes** (thin): auth/`INTERNAL_API_KEY`, validação Zod, mapeamento de erro.
- **Services** (`src/lib/service/`): lógica de negócio (lead, screen, admin, analysis); lançam erros tipados.
- **Repositories** (`src/lib/repository/`): acesso a dados via Supabase, seleção explícita de colunas.
- **DTOs** (`src/lib/dto/`): formatos seguros retornados ao cliente.

## Fluxo de Processo

```
Cliente → Landing (cadastro + país/estado/cidade) → cria/reutiliza lead (Supabase) → /diagnostico
Submit → POST /api/public-proxy/screener → /api/screener
       → screenService.submitScreener:
           honeypot → resolve lead (leadId da sessionStorage ou email)
           → bloqueia reenvio (409) → CNPJ opcional no BR (400 para CNPJ em lead não-BR)
           → computa scores (contrato JSON)
           → persiste frase/site/CNPJ no lead + assessment_responses + diagnostics
           → lead.status = concluido
       → tela de sucesso (sem PDF, sem email)

Gerente → /admin (login Supabase Auth) → "Gerar relatório" → /admin/leads/{leadId}/perfil
        → perfil do negócio (passo 1):
            BrasilAPI (CNPJ, 6 s; qsa descartado) + Exa getContents (site, 15 s)
            + Exa search (nome + site + cidade/UF, 10 s) quando não há CNPJ ok
            + 1 chamada LLM getStageLlmModel("profile") — orçamento total 60 s
            → business_profiles.status = gerado (+ identidade e fontes)
        → gerente edita, corrige site/CNPJ (PUT .../inputs) e regera se quiser
        → "Confirmar e gerar" → POST .../confirm → status = confirmado
        → adminService.generateReport → enfileira job (pgmq analysis_jobs)
Worker (cron 5min) → loga modelos por etapa e anexa o perfil confirmado ao payload
        → researcher (Exa; baseline mercado/uso_dados/indicadores; perfil) + juiz
        → analyst (diretos × referências) + writer + Arsenal comercial
        → market_insights.status = analisado → PDF enriquecido → email ao gerente (Resend)
```

`generateReport` responde 409 quando o perfil não está `confirmado` (inclusive via `/api/admin/analysis/reprocess`).

## Modelo de Dados (Supabase/PostgreSQL)

> **Documento vivo:** o modelo completo, com diagrama Mermaid e referência de todas as tabelas, está em [data-model.md](data-model.md). Atualize-o no mesmo commit de qualquer mudança de schema.

- **leads** — `id`, `name`, `email`, `company`, `role`, `status` (`pendente`|`concluido`|`analise_pendente`|`analisado`|`falha`), `city`, `state` (código da subdivisão de qualquer país, sem prefixo), `state_name`, `pais` (ISO 3166-1 alfa-2, default `BR`), `business_description`, `company_site`, `cnpj`, `created_at`
- **business_profiles** — perfil do negócio 1:1 com o lead: `status` (`gerando`|`gerado`|`confirmado`|`falha`), `origem` (`llm`|`legado`), `fontes` (CNPJ/site/frase/web opcional), `perfil_gerado`, `identidade`, `perfil_editado`, `perfil_confirmado`, autoria de edição/confirmação, `sem_perfil`, `modelo`, `erro` e `modelo_negocio`/`pais`/`uf`/`municipio` para reuso futuro. RLS ligado, sem policies (service role). O `qsa` da BrasilAPI nunca é persistido nem vai ao LLM.
- **assessment_responses** — respostas do screener + payload do agente (`agent_payload.empresa` inclui `descricao_negocio`, `site`, `cnpj` e `estado_nome`), `lead_id` (1:1). O `perfil_negocio` **não** é gravado aqui: o worker o anexa em memória.
- **diagnostics** — `id`, `lead_id`, `overall_score`, `overall_level`, `dimension_scores` (jsonb), `narrative` (jsonb), `chart_data` (jsonb), `created_at` (1:1)
- **market_insights** — resultado do pipeline de agentes (research, analysis, insights, fontes, status), `lead_id` (1:1)

> A migration `0022_perfil_negocio` cria os campos novos de `leads`, a tabela `business_profiles`, a RPC `business_profile_begin_generation`, os steps de log do perfil e recria `leads_status_check` para aceitar todos os valores que o código grava. As tabelas `access_tokens`, `sessions` e `session_drafts` (fluxo antigo de token) foram removidas na migration `0008_remove_token_flow`.

## Integrações

| Integração | Tecnologia | ADR |
| --- | --- | --- |
| Banco de dados + Storage | Supabase (PostgreSQL gerenciado) | [ADR-001](decisions/001-usar-supabase-como-datastore.md) |
| Email (PDF) | Resend | [ADR-002](decisions/002-usar-resend-para-email.md) |
| ~~Token de acesso único~~ (superseded — cadastro direto) | — | [ADR-003](decisions/003-usar-token-de-acesso-unico.md) |
| Relatório PDF | @react-pdf/renderer | [ADR-004](decisions/004-usar-react-pdf-renderer.md) |
| Triagem (scoring) | Contrato JSON determinístico (sem LLM) | [ADR-008](decisions/008-diagnostico-maturidade-dados-como-lead-gen.md) |
| Pipeline de agentes + fila | pgmq + Exa + LLM (modelo por etapa) | [ADR-009](decisions/009-pipeline-agentes-insights-de-mercado.md) |
| CNPJ | BrasilAPI (`/api/cnpj/v1/{cnpj}`, 6 s; `qsa` descartado) | — |
| Conteúdo do site | Exa `getContents` (15 s; só título e contagem persistidos) | [ADR-009](decisions/009-pipeline-agentes-insights-de-mercado.md) |
| Busca web da empresa | Exa `search` (10 s, até 5 resultados; só status/contagem/caracteres persistidos) quando não há CNPJ `ok` | — |
| Localidades (país/estado/cidade) | IBGE (BR) + `@countrystatecity/countries`/dr5hn (ODbL 1.0, server-only) | — |
| Bandeiras | flag-icons 7.6.0 (MIT, SVGs locais em `public/flags`) | — |

**Modelos por etapa:** `LLM_PROFILE_MODEL`, `LLM_RESEARCH_MODEL`, `LLM_ANALYST_MODEL`, `LLM_WRITER_MODEL`, `LLM_JUDGE_MODEL`; Arsenal usa `LLM_MODEL`. Variável vazia cai em `LLM_MODEL` (default `deepseek/deepseek-v4.1-flash`). `src/lib/agents/llm.ts` expõe `getStageModelId`/`getStageLlmModel`; o worker loga os IDs no início de cada execução.

## Roadmap Futuro

- **IA / agente LLM** no diagnóstico pago (Diagnóstico 360°), consumindo o `agent_payload` já montado no screener.
- **RAG com pgvector** no Supabase para personalizar as análises por cliente, aproveitando diagnósticos anteriores. Ver [ADR-006](decisions/006-adotar-rag-com-pgvector.md).

## Índice de ADRs

- [ADR-001: Usar Supabase como datastore](decisions/001-usar-supabase-como-datastore.md)
- [ADR-002: Usar Resend para envio de email](decisions/002-usar-resend-para-email.md)
- [ADR-003: Usar token de acesso único](decisions/003-usar-token-de-acesso-unico.md) *(superseded)*
- [ADR-004: Usar @react-pdf/renderer para o relatório PDF](decisions/004-usar-react-pdf-renderer.md)
- [ADR-006: Adotar RAG com pgvector](decisions/006-adotar-rag-com-pgvector.md)
- [ADR-007: Arquitetura em camadas no backend](decisions/007-arquitetura-em-camadas-backend.md)
- [ADR-008: Diagnóstico de maturidade de dados como lead-gen](decisions/008-diagnostico-maturidade-dados-como-lead-gen.md)
- [ADR-009: Pipeline de agentes e insights de mercado](decisions/009-pipeline-agentes-insights-de-mercado.md)
