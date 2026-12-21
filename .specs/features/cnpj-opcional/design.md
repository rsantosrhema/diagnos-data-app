# CNPJ opcional com busca web de fallback — Design

**Spec**: `.specs/features/cnpj-opcional/spec.md`
**Status**: Approved

---

## Architecture Overview

```mermaid
graph TD
    A[/diagnostico sem CNPJ/] --> B[screenerSubmissionSchema cnpj opcional]
    B --> C[screenService.submitScreener]
    C --> D[(leads.cnpj null + agent_payload)]

    E[Gerente abre perfil] --> F[business-profile-service.generate]
    F --> G[BrasilAPI se houver CNPJ]
    F --> H[Exa getContents do site]
    F --> I{CNPJ lookup ok?}
    I -- sim --> J[fontes.web = nao_aplicavel]
    I -- nao --> K[Exa search: nome + site + cidade/UF]
    K --> L[fontes.web ok/vazio/indisponivel]
    G --> M[Prompt: lead + cnpj + site + resultados_web]
    H --> M
    J --> M
    L --> M
    M --> N[LLM perfil + identidade]
    N --> O[applyIdentityRules: insuficiente so sem cnpj, site e web]
    O --> P[(business_profiles)]
```

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Validação de CNPJ | `src/lib/validation/cnpj.ts` | Reusar `isValidCnpj`/`normalizeCnpj` no formulário; nada muda. |
| `normalizeCompanySite`/`siteHost` | `src/lib/validation/site-url.ts` | Extrair host do site para a query de busca. |
| `withDeadline` | `src/lib/agents/research-budget.ts` | Aplicar timeout de 10 s na chamada Exa, como em `site-content.ts`. |
| `stripControlChars` | `src/lib/agents/sanitize.ts` | Limpar títulos/textos dos resultados da busca. |
| `fetchSiteContent` | `src/lib/integrations/site-content.ts` | Mesmo padrão de integração Exa, resultado discriminado e degradação segura. |
| `sanitizeUntrusted`/`neutralizeTags` | `src/lib/agents/business-profile.ts` | Sanitizar e neutralizar tags do novo bloco `<resultados_web>`. |
| Agente de perfil e regras de identidade | `src/lib/agents/business-profile.ts` | Estender prompt/schema/regras com a fonte `web`. |
| Página de revisão do perfil | `src/app/admin/leads/[leadId]/perfil/page.tsx` | Adicionar a fonte "Busca web" na seção "Fontes consultadas". |

### Integration Points

| System | Integration Method |
| --- | --- |
| Exa (`exa-js`) | Novo `fetchCompanyWebSearch` usando `exa.search`; injeção em `_service.ts` com a mesma `EXA_API_KEY`. |
| BrasilAPI | Mantida; só é chamada quando há CNPJ em lead BR. |
| Supabase | Sem migration: `business_profiles.fontes` é `jsonb`; `web` é campo opcional no `profileSourcesSchema`. |

---

## Components

### `src/lib/integrations/company-web-search.ts` (novo)

- **Purpose**: Buscar na web informações da empresa quando não há dados de CNPJ.
- **Interfaces**:
  - `buildCompanySearchQuery(input: CompanyWebSearchInput): string | null` — monta a query sanitizada com nome entre aspas, host do site, cidade e estado, cortando em 200 caracteres; retorna `null` se não houver nome nem host.
  - `fetchCompanyWebSearch(input, deps: { exa: Pick<Exa, "search">; timeoutMs?: number; signal?: AbortSignal }): Promise<CompanyWebSearch>` — executa uma busca Exa e devolve `ok`/`vazio`/`indisponivel`.
- **Types**:
  - `CompanyWebSearchInput = { nome: string | null; site: string | null; cidade: string | null; estado: string | null; pais: string | null }`
  - `CompanyWebSearch = { status: "ok"; resultados: number; texto: string; caracteres: number } | { status: "vazio" | "indisponivel"; resultados: 0; texto: ""; caracteres: 0 }`
- **Dependencies**: `exa-js`, `withDeadline`, `stripControlChars`, `normalizeCompanySite`/`siteHost`.
- **Reuses**: padrão de `site-content.ts` (timeout, retorno discriminado, nunca lança).
- **Comportamento**: `userLocation` recebe `pais` quando `^[A-Z]{2}$`, senão omitido. Cada resultado textual é montado como `Título: ...\nURL: ...\nTexto: ...` separado por `\n---\n`, texto total limitado a 6000 caracteres. Resultados sem URL são descartados. Timeout padrão 10000 ms.

### `src/lib/business-profile/schema.ts`

- Adicionar `fontes_coerentes` com `"web"` (máx. 4).
- `profileSourcesSchema`: campo opcional `web`:
  - `{ status: "ok" | "vazio" | "indisponivel" | "ausente" | "nao_aplicavel", resultados: number, caracteres: number }` `.strict()`.
  - Opcional no objeto pai para compatibilidade com linhas antigas em `fontes`.

### `src/lib/agents/business-profile.ts`

- System prompt: incluir `<resultados_web>` na regra de conteúdo não confiável e `"web"` na lista de `fontes_coerentes`.
- Schema de saída e hint JSON: enum `["site","cnpj","frase","web"]`, `maxItems: 4`.
- `buildBusinessProfilePrompt`: novo bloco `<resultados_web>não informado/indisponível ou conteúdo sanitizado</resultados_web>`; `neutralizeTags` já cobre `<`/`>` (inclui `</resultados_web>`).
- `applyIdentityRules`: `webOk = fontes.web?.status === "ok"`; condição de `insuficiente` passa a `!cnpjOk && site.status !== "ok" && !webOk`.
- `run` recebe `web: CompanyWebSearch | null`.

### `src/lib/service/business-profile-service.ts` e `_service.ts`

- Nova dependência `fetchWeb: (input: CompanyWebSearchInput, signal: AbortSignal) => Promise<CompanyWebSearch>`.
- Orquestração:
  - `cnpjP = isBrazil && entradas.cnpj ? fetchCnpj(...) : Promise.resolve(null)`
  - `siteP = entradas.site ? fetchSite(...) : Promise.resolve(null)`
  - Quando existe lookup de CNPJ, encadear `cnpjP.then(c => c?.status === "ok" ? null : fetchWeb(...))` para iniciar a busca web assim que o CNPJ resolver, em paralelo ao site. Sem lookup de CNPJ, iniciar a busca web imediatamente em paralelo ao site.
  - `buildSources` inclui `web`: `nao_aplicavel` quando não chamada, `ok` com contagem/caracteres, ou o status de degradação.
  - `logMessage`: `identidade <status> (<confianca>); cnpj <status>; site <status>; web <status>`.
- `_service.ts`: passa `fetchWeb` usando `new Exa(getEnv().EXA_API_KEY)` e `fetchCompanyWebSearch`.

### `src/app/diagnostico/page.tsx`

- Rótulo "CNPJ (opcional)".
- `validateInfo`: erro de CNPJ só quando `isBrazil && form.cnpj.trim() !== "" && !isValidCnpj(form.cnpj)`.
- `handleSubmit`: enviar `cnpj` apenas quando BR e preenchido; caso contrário omitir a chave.

### `src/app/admin/leads/[leadId]/perfil/page.tsx`

- Mapa `WEB_STATUS_LABEL` e linha "Busca web" em "Fontes consultadas": status, resultados e caracteres; ausência de `fontes.web` mostra "Não realizada".

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| CNPJ vazio no formulário BR | Permitido | Lead avança e envia sem `cnpj` |
| CNPJ preenchido inválido | Bloqueia avanço com "Informe um CNPJ válido" | Corrige ou limpa o campo |
| Exa lança erro na busca web | Retorna `indisponivel`, geração segue | Perfil gerado com site + frase |
| Busca web > 10000 ms | `indisponivel`, geração segue | Perfil gerado com site + frase |
| Busca web sem resultados | `vazio`, geração segue | Perfil gerado com site + frase |
| Geração total > 60000 ms | Comportamento existente: marca falha | Mensagem genérica de falha |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Prompt injection em resultados web | `src/lib/agents/business-profile.ts` | Texto de terceiros pode tentar comando | Sanitizar + neutralizar tags + declarar bloco como dado no system prompt; testes de injeção. |
| Regressão de schema em perfis antigos | `src/lib/business-profile/schema.ts` | `fontes` antigo sem `web` invalidaria DTO | Campo `web` opcional; teste de parse sem `web`. |
| Latência somada ao orçamento de 60 s | `src/lib/service/business-profile-service.ts` | Geração poderia estourar | Busca web em paralelo ao site/CNPJ e timeout de 10 s; teste de orçamento existente mantido. |
| Custo Exa em casos com CNPJ | `src/lib/service/business-profile-service.ts` | Chamada extra desnecessária | Só chamar quando lookup não for `ok`; teste garante `not.toHaveBeenCalled()` com CNPJ `ok`. |
| Testes antigos de CNPJ obrigatório | `screen-service.test.ts`, `diagnostico/page.test.tsx` | Contradizem a nova spec | Atualizar casos para a nova regra (CNPJ-02/05/06) mantendo os de CNPJ inválido/não-BR. |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Nova fonte no schema | `fontes.web` opcional com status/resultados/caracteres | Metadados suficientes para auditoria no admin sem persistir conteúdo de terceiros. |
| Condição de disparo | `cnpj?.status !== "ok"` (ausência ou falha da BrasilAPI) | Mantém valor do CNPJ quando funciona e cobre indisponibilidade. |
| Persistência do texto web | Só em memória no prompt | Consistente com `site` (guarda título/contagem, não o texto). |
| Ordem de chamadas | Web em paralelo ao site/CNPJ | Preserva o orçamento de 60 s. |
| Identidade | `insuficiente` só sem CNPJ, sem site e sem web | Permite fallback web ou site+frase sem forçar insuficiência. |
