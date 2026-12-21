# Monitor de Funil e Jornada (Umami) Design

**Spec**: `.specs/features/analytics-funil/spec.md`
**Status**: Draft

---

## Architecture Overview

O navegador carrega o tracker do Umami direto do domínio do Umami (cookieless). Uma guarda `before-send` cancela o envio em `/admin`, `/api`, `/r/` e para quem fez opt-out. Os eventos de conversão saem do servidor Next, depois do commit, por um emissor que nunca lança erro. Os dois lados usam o mesmo Distinct ID (`leadId`). Não há migration do Supabase nem rota HTTP nova; o Umami tem Postgres próprio.

```mermaid
graph TD
    V[Visitante] -->|pageview e eventos de etapa| T[Tracker Umami no navegador]
    T -->|before-send filtra| U[Umami /api/send]
    V --> L[layout.tsx: AnalyticsScript e LeadIdentity]
    L -->|identify leadId| T
    S[Services: lead, screen, analysis, portal] -->|emit fire-and-forget, 2 s| E[Emissor server.ts]
    E -->|POST id = leadId| U
    U --> P[(Postgres do Umami)]
    G[Gerente] -->|conta Umami| D[Dashboard Umami]
    A[Admin: ficha do lead] -->|leadId e link| D
```

Fronteiras:

- **Config** (`config.ts`, server-only) é o único ponto que lê as variáveis. Valida com Zod e devolve `null` por parte desligada.
- **Events** (`events.ts`, isomórfico) define os nomes e o schema `.strict()` de cada evento. `sanitizeEventData` descarta o que não está na allowlist.
- **Client** (`client.ts`) enfileira `track` e `identify` até `window.umami` existir.
- **Server** (`server.ts`) é o emissor. Recebe `fetch` e config por injeção, o que dá testes sem rede.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Padrão de fábrica com `deps` injetáveis | `src/lib/service/*-service.ts` (`createLeadService`, `createScreenService`, `createPortalService`, `createAnalysisService`) | Adicionar `analytics?: AnalyticsEmitter` opcional; sem injeção usa o singleton do módulo, que é no-op sem config |
| Leitura de `leadId` do `sessionStorage` | `src/lib/lead-storage.ts` (`readStoredLead`) | `LeadIdentity` lê `leadId` por ele |
| Layout raiz | `src/app/layout.tsx` | Monta `AnalyticsScript` e `LeadIdentity` |
| CSP em modo `Report-Only` | `next.config.mjs` (`cspDirectives`) | Acrescenta a origem do Umami em `script-src` e `connect-src` quando configurado |
| Rodapé | `src/app/components/PageShell.tsx` (`SiteFooter`) | Link "Privacidade" |
| DTO do portal do gerente | `src/lib/service/portal-service.ts` (`ManagerPortalDTO`, `getForManager`) | Novo campo `analytics` com `leadId` e URL do dashboard |
| Contrato do consentimento | `src/app/diagnostico/page.tsx` (`consentText: SCREENER_CONTRACT.meta.aviso_metodologico`) | Concatena a frase de medição |
| Cliente HTTP tipado | `src/lib/api/client.ts` (`submitLead`, `submitScreener`) | Ponto onde a landing e o wizard conhecem sucesso e status de erro |
| Gates e testes | `vitest.config.ts` (alias `server-only`, jsdom por arquivo) | Mesmo padrão dos testes de serviço e de componente |

### Integration Points

| System | Integration Method |
| --- | --- |
| Umami (navegador) | `<Script src=NEXT_PUBLIC_UMAMI_SCRIPT_URL data-website-id ...>`; `window.umami.track` e `window.umami.identify` |
| Umami (servidor) | `POST {UMAMI_HOST_URL}/api/send` com `User-Agent`, `type: "event"`, `payload.id = leadId` |
| Supabase | Nenhuma tabela, RPC ou migration |
| Coolify | Serviço Umami + Postgres, provisionado pelo dono com o runbook |

---

## Components

### AnalyticsConfig

- **Purpose**: Ler e validar as variáveis da feature e decidir o que está ligado.
- **Location**: `src/lib/analytics/config.ts` (`import "server-only"`)
- **Interfaces**:
  - `getAnalyticsConfig(env?: NodeJS.ProcessEnv): AnalyticsConfig` — nunca lança; variável inválida desliga a parte afetada.
  - `AnalyticsConfig = { tracker: { scriptUrl: string; websiteId: string; domain: string; origin: string } | null; server: { endpoint: string; websiteId: string; hostname: string } | null; dashboardUrl: string | null }`
- **Dependencies**: `zod`.
- **Reuses**: o padrão de `src/lib/env.ts` (schema + cache), sem fazer parte do `EnvSchema` obrigatório, para a ausência não derrubar o boot (ANL-38).

### AnalyticsEvents

- **Purpose**: Catálogo de eventos e allowlist de dados.
- **Location**: `src/lib/analytics/events.ts`
- **Interfaces**:
  - `ANALYTICS_EVENTS` — mapa `nome → schema Zod .strict()`.
  - `type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS`
  - `sanitizeEventData(name, data): Record<string, string | number> | undefined` — descarta chaves fora do schema; devolve `undefined` se o evento é desconhecido.
- **Dependencies**: `zod`.

| Evento | Origem | Dados permitidos |
| --- | --- | --- |
| `landing_cta_click` | navegador | — |
| `lead_form_started` | navegador | — |
| `lead_form_error` | navegador | `status` (400 ou 409) |
| `wizard_step_viewed` | navegador | `step`, `index` |
| `wizard_step_completed` | navegador | `step`, `index`, `durationMs` |
| `wizard_draft_resumed` | navegador | `index` |
| `wizard_submit_error` | navegador | `status` |
| `lead_created` | servidor | `pais` |
| `screener_submitted` | servidor | `faixa` |
| `report_generated` | servidor | — |
| `report_email_sent` | servidor | — |
| `report_opened` | servidor | — |

### BeforeSendGuard

- **Purpose**: Cancelar envio em rotas internas e para quem fez opt-out.
- **Location**: `src/lib/analytics/before-send.ts`
- **Interfaces**:
  - `BEFORE_SEND_SOURCE: string` — fonte JS da função `window.diagnosAnalyticsBeforeSend(type, payload)`; é a única definição, injetada inline antes do tracker.
  - `createBeforeSend(storage: Pick<Storage, "getItem">): (type: string, payload: { url?: string }) => unknown` — compila `BEFORE_SEND_SOURCE` para os testes.
- **Reuses**: nada; função pura.
- **Nota**: o Umami exige a função em `window` antes do script (docs.umami.is, `data-before-send`). Uma string-fonte evita `Function.prototype.toString` sobre código transformado pelo bundler.

### AnalyticsClient

- **Purpose**: `track` e `identify` seguros no navegador.
- **Location**: `src/lib/analytics/client.ts`
- **Interfaces**:
  - `track(name: AnalyticsEventName, data?: object): void` — sanitiza e enfileira.
  - `identifyLead(leadId: string): void` — ignora o que não é UUID.
  - `resetAnalyticsClientForTests(): void`
- **Dependencies**: `events.ts`.
- **Comportamento**: fila em memória de até 20 operações em ordem; consulta `window.umami` a cada 250 ms por até 5000 ms; ao encontrar, descarrega a fila; ao estourar, descarta. Sem `window`, é no-op.

### AnalyticsEmitter

- **Purpose**: Emitir eventos de conversão do servidor sem nunca afetar o fluxo.
- **Location**: `src/lib/analytics/server.ts` (`import "server-only"`)
- **Interfaces**:
  - `createAnalyticsEmitter(deps?: { fetch?: typeof fetch; config?: () => AnalyticsConfig; timeoutMs?: number; warn?: (msg: string) => void }): AnalyticsEmitter`
  - `AnalyticsEmitter = { emit(name: ServerEventName, input: { leadId: string; data?: object }): Promise<void> }` — a promessa nunca rejeita.
  - `analyticsEmitter` — singleton usado como default pelos services.
- **Dependencies**: `config.ts`, `events.ts`.
- **Comportamento**: sem `server` na config, retorna sem rede; com ela, `AbortController` de 2000 ms; falha vira `warn("[analytics] envio falhou")` sem `leadId`.

### AnalyticsScript

- **Purpose**: Renderizar a guarda e o tracker no layout.
- **Location**: `src/components/analytics/AnalyticsScript.tsx` (Server Component)
- **Interfaces**: `AnalyticsScript(): JSX.Element | null`
- **Comportamento**: `getAnalyticsConfig().tracker === null` → `null`. Caso contrário, `<Script id="diagnos-analytics-guard" strategy="beforeInteractive">` com `BEFORE_SEND_SOURCE`, depois `<Script src data-website-id data-domains data-exclude-search="true" data-do-not-track="true" data-before-send="diagnosAnalyticsBeforeSend" strategy="afterInteractive" />`.

### LeadIdentity

- **Purpose**: Ligar a sessão ao `leadId` quando ele existe.
- **Location**: `src/components/analytics/LeadIdentity.tsx` (`"use client"`)
- **Interfaces**: `LeadIdentity(): null`
- **Reuses**: `readStoredLead`, `identifyLead`.

### PrivacyCopy e página

- **Purpose**: Texto de medição, retenção e contato em um lugar só; página pública.
- **Location**: `src/lib/privacy/copy.ts`, `src/app/privacidade/page.tsx`
- **Interfaces**: `ANALYTICS_CONSENT_SENTENCE: string`, `PRIVACY_CONTACT_EMAIL: string`, `RETENTION_IDENTIFIED_MONTHS = 12`, `RETENTION_ANONYMOUS_MONTHS = 24`.
- **Reuses**: `PageShell` (`Toolbar`, `SiteFooter`) e os papéis de cor da AD-035.

### Pontos de emissão nos services

| Service | Onde | Evento |
| --- | --- | --- |
| `lead-service.createLead` | depois do insert de lead novo, antes do `return` | `lead_created` |
| `screen-service.submitScreener` | depois de `updateStatus(leadId, "concluido")` | `screener_submitted` |
| `analysis-service` | depois do log `pdf` e do log `email` | `report_generated`, `report_email_sent` |
| `portal-service.getByToken` | depois de `findByHash` válido e antes do `loadAndBuild` | `report_opened` |
| `portal-service.getForManager` | monta o campo `analytics` do DTO | — |

---

## Data Models

Nenhuma tabela do Supabase. O DTO do gerente ganha um campo opcional:

```typescript
interface ManagerAnalyticsInfo {
  leadId: string
  dashboardUrl: string | null
}
```

`ManagerPortalDTO.analytics: ManagerAnalyticsInfo` (sempre presente, com `dashboardUrl: null` quando não configurado).

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Umami fora do ar ou lento | Emissor aborta em 2000 ms, `warn` genérico, fluxo segue | Nenhum; só o evento se perde |
| `window.umami` não carrega (adblock) | Fila descarta após 5000 ms | Nenhum; conversão segue pelo servidor |
| Variável da feature inválida | `getAnalyticsConfig` desliga a parte afetada | App idêntico ao de hoje |
| `leadId` fora do formato UUID | `identifyLead` ignora | Sessão fica anônima |
| Dado fora da allowlist em `track` | `sanitizeEventData` descarta a chave | Nenhum |
| Exceção dentro do `before-send` | Guarda envolve em `try/catch` e retorna `false` | Evento perdido, página intacta |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| A junção navegador/servidor por Distinct ID no self-hosted não foi provada | — | Jornada quebrada em duas sessões | VAL-04 no smoke local; fallback registrado na spec (consulta pelo Distinct ID) |
| `NEXT_PUBLIC_*` é inlined no build (AGENTS §13.1) | `src/app/layout.tsx` | Variável nova em produção não vale sem rebuild | Runbook manda definir como variável de build e runtime e redeploy; flag nasce desligada |
| `layout.tsx` é compartilhado e já tem teste | `src/app/layout.test.tsx` | Regressão visual ou de teste | A lane A altera o layout uma única vez e atualiza o teste na mesma task |
| CSP está em `Report-Only` | `next.config.mjs:22` | Quando virar enforce, o Umami seria bloqueado se a origem faltar | ANL-35 já inclui a origem; teste de unidade cobre a string |
| Services são instanciados por rota, não em raiz de composição | `src/app/api/leads/route.ts:34`, `screener/route.ts:35`, `portal/[token]/route.ts:27`, `analysis-worker/route.ts:111` | Esquecer um ponto deixaria evento sem emitir | Default no singleton dentro de cada service; nenhuma rota muda |
| Worker é at-least-once | `src/lib/service/analysis-service.ts` | `report_generated` duplicado | Assumido na spec; dashboard conta sessões distintas |
| Spam no `/api/send` público do Umami | — | Ruído nos números | Aceito (spec); `data-domains` filtra o tracker legítimo; revisar se o ruído aparecer |
| Texto jurídico não revisado | `src/lib/privacy/copy.ts` | Risco legal em `main` | Rascunho marcado; dono revisa antes do merge em `main` (Assumptions) |
| Nomes das tabelas do Umami para retenção | `docs/runbooks/analytics-umami.md` | SQL errado apagaria dado errado | Runbook exige conferir o schema da versão instalada; SQL em transação com `SELECT` de contagem antes |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| --- | --- | --- |
| Guarda de rota | `data-before-send` com função inline em `window` | Cobre navegação client-side (`/` → `/admin`), que um carregamento condicional do script não cobre |
| Fonte da guarda | String-fonte única compilada nos testes | `toString()` sobre código bundlado é frágil |
| Eventos do servidor | `void emit()` sem `await` nos services | O fluxo do lead nunca espera o Umami; o teto de 2000 ms limita o recurso preso |
| Config fora do `EnvSchema` obrigatório | `getAnalyticsConfig()` próprio, nunca lança | `getEnv()` exige LLM e Exa; analytics ausente não pode derrubar nada |
| Allowlist por evento | Schema Zod `.strict()` por evento | Cumpre a decisão do dono (Q2) por construção, não por revisão |
| Fila do cliente | Até 20 operações, 5000 ms | O script carrega depois do React; sem fila, `wizard_step_viewed` da primeira etapa se perde |
| `leadId` como único Distinct ID | UUID já existente | Opaco; o join com nome e empresa acontece só no Supabase |
| Retenção | Dois estágios (12 e 24 meses) por job SQL do dono | O Umami não tem retenção nativa |

> **Project-level decisions** a registrar em `.specs/STATE.md` no fechamento (orquestrador, com `tlc-spec-driven`):
> - **AD-037** — Umami self-hosted é a ferramenta de analytics; Distinct ID é só o `leadId`; allowlist de dados por evento; nenhuma PII na ferramenta.
> - **AD-038** — Eventos de conversão saem do servidor, depois do commit, em fire-and-forget com teto de 2000 ms; falha do analytics nunca altera o fluxo.
> - **AD-039** — Analytics é opcional e desligado por padrão; sem variáveis, nenhum script e nenhuma chamada de rede.
> - ADR `docs/decisions/013-analytics-umami.md` registra o contexto e as alternativas (Plausible, Matomo, Rybbit, OpenPanel, PostHog).
