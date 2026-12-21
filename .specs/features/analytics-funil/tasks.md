# Monitor de Funil e Jornada (Umami) Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras do projeto que valem para toda task: `AGENTS.md` (convenções, segurança, Definition of Done), `docs/rules/development-workflow.md` (lanes, modelos, evidências) e `execution-plan.md` desta feature (contratos compartilhados e lanes). Nada de push, PR ou ação em produção dentro das tasks.

---

**Design**: `.specs/features/analytics-funil/design.md`
**Spec**: `.specs/features/analytics-funil/spec.md`
**Status**: Draft

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md` (§7 Testing, §12 Definition of Done), `docs/rules/development-workflow.md`, `vitest.config.ts` (alias `server-only`, ambiente `node`, jsdom por arquivo), `package.json` scripts.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Módulos `src/lib/analytics/*` (config, events, before-send, client, server) | unit | Todos os ramos; 1:1 com os ACs da task; cada edge case listado tem teste | `src/lib/analytics/*.test.ts(x)` | `npx vitest run <arquivo>` |
| Services (`lead`, `screen`, `analysis`, `portal`) | unit | Todos os ramos tocados; um teste por AC (emite, não emite, falha do emissor não altera o resultado) com emissor falso injetado | `src/lib/service/*.test.ts` | `npx vitest run <arquivo>` |
| Componentes e páginas client (`LeadIdentity`, landing, wizard, admin, `/privacidade`, `SiteFooter`) | unit (Testing Library, `// @vitest-environment jsdom`) | Cada AC da task assertado com texto e valor literais da spec; eventos assertados com nome e dados exatos | `src/**/*.test.tsx` | `npx vitest run <arquivo>` |
| Layout e script (`AnalyticsScript`, `layout.tsx`) | unit | Ligado e desligado; atributos exatos do `<script>` | `src/**/*.test.tsx` | `npx vitest run <arquivo>` |
| Config de build (`next.config.mjs`) | unit | A string CSP com e sem a origem do Umami | `src/lib/analytics/csp.test.ts` | `npx vitest run src/lib/analytics/csp.test.ts` |
| Constantes de texto, `.env.example`, compose, runbook, ADR, docs | none | - (gate de build; compose validado por `docker compose config`) | - | gate de build |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Depois de task com testes unitários | `npx vitest run <arquivo(s) de teste da task> && npm run typecheck` |
| Full | Fim de lane e depois de task que toca layout, página ou service compartilhado | `npm run typecheck && npm run lint && npm run test` |
| Build | Depois de fase, config ou task sem teste | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

As fases rodam em ordem. A fase 1 (lane A) entrega os contratos compartilhados. As fases 2, 3 e 4 (lanes B, C e D) tocam arquivos disjuntos e rodam em paralelo no Orca depois da fase 1. A fase 5 é do orquestrador e do testador.

### Phase 1: Fundação (lane A)

T6, T11 e T12 não dependem de nenhuma outra task.

```
T1 → T4
T2 → T4
T2 → T5 → T8 → T9
T1 → T7 → T9
T3 → T7
T1 → T10
```

### Phase 2: Eventos do navegador (lane B)

```
T13
T14 → T15
```

### Phase 3: Eventos do servidor e ficha do lead (lane C)

```
T16
T17
T18
T19 → T20 → T21
```

### Phase 4: Privacidade, operação e docs (lane D)

T22 a T26 não dependem entre si.

```
T22
T23
T24
T25
T26
```

### Phase 5: Integração e fechamento (orquestrador e testador)

```
T27 → T28
```

---

## Task Breakdown

### Phase 1: Fundação (lane A)

#### T1: Config do analytics

**What**: Criar `getAnalyticsConfig` que lê, valida com Zod e devolve `tracker`, `server` e `dashboardUrl`, nunca lançando.
**Where**: `src/lib/analytics/config.ts`
**Depends on**: None
**Reuses**: Padrão de schema e cache de `src/lib/env.ts`
**Requirement**: ANL-01, ANL-02, ANL-19, ANL-38

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `import "server-only"` no topo; sem variáveis, `tracker`, `server` e `dashboardUrl` são `null`
- [x] `tracker` só existe com `NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (UUID) e `NEXT_PUBLIC_APP_URL` válidas; `domain` é o hostname de `NEXT_PUBLIC_APP_URL` e `origin` é a origem de `scriptUrl`
- [x] `server` só existe com `ANALYTICS_SERVER_ENABLED=true`, `UMAMI_HOST_URL` e `UMAMI_WEBSITE_ID`; `endpoint` termina em `/api/send`
- [x] URL malformada desliga só a parte afetada e não lança (ANL-38)
- [x] Gate check passes: `npx vitest run src/lib/analytics/config.test.ts && npm run typecheck`
- [x] Test count: ≥ 8 testes passam (ausente, completo, URL inválida, flag diferente de `true`, UUID inválido, `APP_URL` ausente, dashboard opcional, sem lançar)

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): config validada do umami`

---

#### T2: Catálogo de eventos e allowlist

**What**: Criar `ANALYTICS_EVENTS` (schema `.strict()` por evento) e `sanitizeEventData`.
**Where**: `src/lib/analytics/events.ts`
**Depends on**: None
**Reuses**: `DIMENSION_IDS` de `src/lib/screener/contract.ts` para validar `step`
**Requirement**: ANL-05, ANL-06, ANL-07, ANL-08, ANL-09, ANL-10, ANL-23

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Os 12 eventos do design existem com os dados permitidos da tabela de `design.md`
- [x] `sanitizeEventData` descarta `name`, `email`, `phone`, `company`, `site`, `cnpj`, `businessDescription` e `answers` em todos os eventos
- [x] Evento desconhecido devolve `undefined`; `step` fora de `info`, `commercial`, `consent` e `DIMENSION_IDS` é descartado
- [x] Teste garante que todo schema do catálogo é `.strict()`
- [x] Gate check passes: `npx vitest run src/lib/analytics/events.test.ts && npm run typecheck`
- [x] Test count: ≥ 12 testes passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): catalogo de eventos com allowlist`

---

#### T3: Guarda before-send

**What**: Criar `BEFORE_SEND_SOURCE` e `createBeforeSend` que cancela envio em `/admin`, `/api`, `/r/` e com opt-out.
**Where**: `src/lib/analytics/before-send.ts`
**Depends on**: None
**Reuses**: Nada (função pura)
**Requirement**: ANL-03, ANL-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Payload com `url` iniciada em `/admin`, `/api` ou `/r/` retorna `false`; `/`, `/diagnostico` e `/privacidade` retornam o payload
- [x] `getItem("diagnos.analytics.optout")` não vazio cancela qualquer envio
- [x] Exceção em `getItem` ou payload sem `url` não lança: retorna `false` em exceção e o payload sem `url`
- [x] `BEFORE_SEND_SOURCE` define `window.diagnosAnalyticsBeforeSend` e não referencia nenhum identificador do bundle
- [x] Gate check passes: `npx vitest run src/lib/analytics/before-send.test.ts && npm run typecheck`
- [x] Test count: ≥ 9 testes passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): guarda before-send para rotas internas e opt-out`

---

#### T4: Emissor do servidor

**What**: Criar `createAnalyticsEmitter` e o singleton `analyticsEmitter`.
**Where**: `src/lib/analytics/server.ts`
**Depends on**: T1, T2
**Reuses**: `getAnalyticsConfig`, `sanitizeEventData`
**Requirement**: ANL-17, ANL-18, ANL-19

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `import "server-only"`; sem `server` na config, `fetch` não é chamado
- [x] `POST` para `endpoint` com `User-Agent: DiagnosServer/1.0`, corpo `{ type: "event", payload: { website, hostname, url: "/_server/<evento>", name, id: leadId, data } }`
- [x] Timeout de 2000 ms por `AbortController`, resposta fora de 2xx e `fetch` que rejeita resolvem sem lançar e chamam `warn` com mensagem genérica sem `leadId`
- [x] `data` passa por `sanitizeEventData`; chave fora da allowlist não chega ao corpo
- [x] Gate check passes: `npx vitest run src/lib/analytics/server.test.ts && npm run typecheck`
- [x] Test count: ≥ 8 testes passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): emissor de eventos do servidor sem efeito colateral`

---

#### T5: Cliente do navegador

**What**: Criar `track`, `identifyLead` e a fila de até 20 operações com espera de 5000 ms por `window.umami`.
**Where**: `src/lib/analytics/client.ts`
**Depends on**: T2
**Reuses**: `sanitizeEventData`
**Requirement**: ANL-20, ANL-22, ANL-23

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com `window.umami` presente, `track` chama `umami.track(name, dataSanitizado)` e `identifyLead` chama `umami.identify(leadId)`
- [x] Sem `window.umami`, as operações ficam em ordem, são enviadas quando ele aparece, e a 21ª operação descarta a mais antiga ou é ignorada sem lançar
- [x] Depois de 5000 ms sem `umami`, a fila é descartada sem lançar
- [x] `leadId` que não é UUID não chama `identify`; sem `window`, tudo é no-op
- [x] Gate check passes: `npx vitest run src/lib/analytics/client.test.ts && npm run typecheck`
- [x] Test count: ≥ 8 testes passam (jsdom, timers falsos)

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): cliente do navegador com fila e identify`

---

#### T6: Texto de privacidade compartilhado

**What**: Criar as constantes de texto de medição, contato e retenção.
**Where**: `src/lib/privacy/copy.ts`
**Depends on**: None
**Reuses**: Nada
**Requirement**: ANL-26, ANL-28, ANL-29

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Exporta `ANALYTICS_CONSENT_SENTENCE`, `PRIVACY_CONTACT_EMAIL` (valor provisório marcado em comentário de *porquê*: o dono define antes do `main`), `RETENTION_IDENTIFIED_MONTHS = 12` e `RETENTION_ANONYMOUS_MONTHS = 24`
- [x] A frase de medição diz, em pt-BR, que a navegação é medida sem cookies, identificada só por um código aleatório do cadastro, e aponta para `/privacidade`
- [x] Gate check passes: `npm run typecheck && npm run lint`

**Tests**: none
**Gate**: build

**Commit**: `feat(privacy): textos de medicao e retencao`

---

#### T7: Componente AnalyticsScript

**What**: Criar o Server Component que injeta a guarda e o tracker.
**Where**: `src/components/analytics/AnalyticsScript.tsx`
**Depends on**: T1, T3
**Reuses**: `next/script`, `getAnalyticsConfig`, `BEFORE_SEND_SOURCE`
**Requirement**: ANL-01, ANL-02, ANL-34

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Sem `tracker` na config, retorna `null`
- [x] Com `tracker`, renderiza o script de guarda (`beforeInteractive`) e o script do tracker com `src`, `data-website-id`, `data-domains`, `data-exclude-search="true"`, `data-do-not-track="true"`, `data-before-send="diagnosAnalyticsBeforeSend"`
- [x] Nenhum atributo `data-auto-track="false"` e nenhum `data-performance` ou `data-errors`
- [x] Gate check passes: `npx vitest run src/components/analytics/AnalyticsScript.test.tsx && npm run typecheck`
- [x] Test count: ≥ 4 testes passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): componente do tracker no layout`

---

#### T8: Componente LeadIdentity

**What**: Criar o componente client que chama `identifyLead` com o `leadId` do `sessionStorage`.
**Where**: `src/components/analytics/LeadIdentity.tsx`
**Depends on**: T5
**Reuses**: `readStoredLead` de `src/lib/lead-storage.ts`
**Requirement**: ANL-20, ANL-22

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com `leadId` válido armazenado, chama `identifyLead(leadId)` uma única vez por montagem
- [x] Sem lead armazenado ou com `leadId` vazio, não chama `identifyLead` nenhuma vez
- [x] Renderiza `null` e não lê nome, e-mail nem empresa do lead armazenado
- [x] Gate check passes: `npx vitest run src/components/analytics/LeadIdentity.test.tsx && npm run typecheck`
- [x] Test count: ≥ 4 testes passam (jsdom)

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): identificacao do lead pelo leadId`

---

#### T9: Montar o analytics no layout raiz

**What**: Montar `AnalyticsScript` e `LeadIdentity` no `<body>` do layout e atualizar o teste do layout.
**Where**: `src/app/layout.tsx`
**Depends on**: T7, T8
**Reuses**: Layout atual e `src/app/layout.test.tsx`
**Requirement**: ANL-01, ANL-02, ANL-36

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] O layout monta os dois componentes sem alterar fontes, metadados nem classes do `<body>`
- [x] O teste do layout existente continua verde e ganha uma asserção de que, sem variáveis, nenhum `<script>` do Umami é renderizado
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`
- [x] Test count: a suíte inteira passa e `layout.test.tsx` mantém os 2 testes atuais mais ≥ 1

**Tests**: unit
**Gate**: full

**Commit**: `feat(analytics): monta tracker e identificacao no layout raiz`

---

#### T10: CSP com a origem do Umami

**What**: Acrescentar a origem do script do Umami em `script-src` e `connect-src` quando `NEXT_PUBLIC_UMAMI_SCRIPT_URL` está definida.
**Where**: `next.config.mjs`
**Depends on**: T1
**Reuses**: `cspDirectives` atual
**Requirement**: ANL-35

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Com a variável definida, o header `Content-Security-Policy-Report-Only` contém a origem em `script-src` e em `connect-src`
- [x] Com a variável ausente ou inválida, a string CSP é idêntica à atual
- [x] O teste importa `next.config.mjs`, chama `headers()` e compara a string literal
- [x] Gate check passes: `npx vitest run src/lib/analytics/csp.test.ts && npm run typecheck`
- [x] Test count: ≥ 3 testes passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): origem do umami na csp`

---

#### T11: Variáveis no .env.example

**What**: Documentar as seis variáveis da feature, todas vazias.
**Where**: `.env.example`
**Depends on**: None
**Reuses**: Estilo e comentários atuais do arquivo
**Requirement**: ANL-33

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `UMAMI_HOST_URL`, `UMAMI_WEBSITE_ID`, `UMAMI_DASHBOARD_URL` e `ANALYTICS_SERVER_ENABLED` existem, vazias, com comentário de uma linha
- [x] Nenhum valor real nem segredo no arquivo
- [x] Gate check passes: `npm run typecheck`

**Tests**: none
**Gate**: build

**Commit**: `docs(analytics): variaveis de ambiente no env example`

---

#### T12: Compose local do Umami

**What**: Criar o compose que sobe Umami e Postgres próprio com limite de memória de 400 MB.
**Where**: `docker-compose.analytics.yml`
**Depends on**: None
**Reuses**: Nada (não toca o compose do Supabase)
**Requirement**: ANL-30

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Serviços `umami` (tag fixa ≥ 3.5) e `umami-db` (Postgres) com volume nomeado
- [x] `mem_limit: 400m` no `umami`; `APP_SECRET` e a senha do banco lidos de variáveis, sem valor fixo no arquivo
- [x] Porta do Umami diferente da 3000 do app (ex.: `3010`)
- [x] `docker compose -f docker-compose.analytics.yml config -q` sai com código 0

**Tests**: none
**Gate**: build

**Commit**: `chore(analytics): compose local do umami`

---

### Phase 2: Eventos do navegador (lane B)

#### T13: Eventos da landing

**What**: Emitir `landing_cta_click`, `lead_form_started` e `lead_form_error` e chamar `identifyLead` depois do cadastro.
**Where**: `src/app/page.tsx`
**Depends on**: T5
**Reuses**: `track` e `identifyLead` de `src/lib/analytics/client.ts`; `ApiError.status` de `src/lib/api/client.ts`
**Requirement**: ANL-05, ANL-06, ANL-21

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Clique no CTA principal do hero emite `landing_cta_click` uma vez por clique
- [ ] O primeiro foco em qualquer campo do formulário emite `lead_form_started` uma única vez por sessão da página
- [ ] `submitLead` que rejeita com `ApiError` de status 400 ou 409 emite `lead_form_error` com `{ status }`; outro erro não emite
- [ ] Sucesso com `leadId` chama `identifyLead(leadId)` antes de `router.push("/diagnostico")`
- [ ] Nenhum valor de campo nem mensagem de erro vai a `track`
- [ ] Gate check passes: `npx vitest run src/app/page.test.tsx && npm run typecheck`
- [ ] Test count: os testes atuais de `page.test.tsx` seguem verdes e ≥ 5 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): eventos da landing e identify no cadastro`

---

#### T14: Eventos do wizard

**What**: Emitir `wizard_step_viewed`, `wizard_step_completed`, `wizard_draft_resumed` e `wizard_submit_error`.
**Where**: `src/app/diagnostico/page.tsx`
**Depends on**: T5
**Reuses**: `track`; o estado `step` e `loadDraft` já existentes na página
**Requirement**: ANL-07, ANL-08, ANL-09, ANL-10

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Cada mudança de `step` emite `wizard_step_viewed` com `{ step, index }`, com `step` em `info`, id da dimensão, `commercial` ou `consent` e `index` de 0 a 12
- [ ] Avançar de uma etapa válida emite `wizard_step_completed` com `{ step, index, durationMs }` inteiro; voltar e validação que falha não emitem
- [ ] Restaurar rascunho emite `wizard_draft_resumed` com `{ index }` uma única vez por carga
- [ ] Falha de `submitScreener` com `ApiError` emite `wizard_submit_error` com `{ status }`
- [ ] Nenhuma resposta, valor de perfil nem frase vai a `track`
- [ ] Gate check passes: `npx vitest run src/app/diagnostico/page.test.tsx && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 6 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): eventos de etapa do wizard`

---

#### T15: Frase de medição no consentimento

**What**: Exibir a frase de medição com link para `/privacidade` na etapa de consentimento e enviá-la dentro do `consentText`.
**Where**: `src/app/diagnostico/page.tsx`
**Depends on**: T6, T14
**Reuses**: `ANALYTICS_CONSENT_SENTENCE`; `SCREENER_CONTRACT.meta.aviso_metodologico`
**Requirement**: ANL-28, ANL-29

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] A etapa `consent` mostra a frase e um link "Política de privacidade" para `/privacidade`
- [ ] O `consentText` enviado a `submitScreener` é `aviso_metodologico` + `"\n\n"` + a frase de medição
- [ ] Gate check passes: `npx vitest run src/app/diagnostico/page.test.tsx && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 3 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(privacy): frase de medicao no consentimento do wizard`

---

### Phase 3: Eventos do servidor e ficha do lead (lane C)

#### T16: lead_created no lead-service

**What**: Emitir `lead_created` depois do insert de lead novo.
**Where**: `src/lib/service/lead-service.ts`
**Depends on**: T4
**Reuses**: `analyticsEmitter`; padrão de `deps` opcional
**Requirement**: ANL-11, ANL-12

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Lead novo emite `lead_created` com `leadId` e `{ pais }` e a chamada não é `await`ada
- [x] Lead pendente reutilizado e e-mail concluído (409) não emitem
- [x] Emissor que lança de forma síncrona ou rejeita não altera o retorno de `createLead`
- [x] Gate check passes: `npx vitest run src/lib/service/lead-service.test.ts && npm run typecheck`
- [x] Test count: os testes atuais seguem verdes e ≥ 4 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): evento lead_created no cadastro`

---

#### T17: screener_submitted no screen-service

**What**: Emitir `screener_submitted` depois de `updateStatus(leadId, "concluido")`.
**Where**: `src/lib/service/screen-service.ts`
**Depends on**: T4
**Reuses**: `analyticsEmitter`; rótulo da faixa já calculado em `computeScores`
**Requirement**: ANL-13, ANL-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Envio válido emite `screener_submitted` com `leadId` e `{ faixa }` igual ao rótulo da faixa de score
- [x] Honeypot, reenvio (409) e falha de validação não emitem
- [x] Emissor com falha não altera o `{ ok: true }` retornado
- [x] Gate check passes: `npx vitest run src/lib/service/screen-service.test.ts && npm run typecheck`
- [x] Test count: os testes atuais seguem verdes e ≥ 4 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): evento screener_submitted no envio do diagnostico`

---

#### T18: report_generated e report_email_sent no analysis-service

**What**: Emitir `report_generated` depois do log `pdf` e `report_email_sent` depois do log `email`.
**Where**: `src/lib/service/analysis-service.ts`
**Depends on**: T4
**Reuses**: `analyticsEmitter`; pontos de `insightsRepo.logEvent(..., "pdf" | "email")`
**Requirement**: ANL-15

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] PDF gerado emite `report_generated` com o `leadId` do job; e-mail enviado emite `report_email_sent`
- [ ] Falha de PDF (`pdf_failed`) ou de e-mail (`email_failed`) não emite o evento correspondente
- [ ] Emissor com falha não altera `{ pdf, email }` nem o status do job
- [ ] Gate check passes: `npx vitest run src/lib/service/analysis-service.test.ts src/lib/service/analysis-service.review.test.ts && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 4 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): eventos do relatorio gerado e enviado`

---

#### T19: report_opened no portal-service

**What**: Emitir `report_opened` quando o token é válido em `getByToken`.
**Where**: `src/lib/service/portal-service.ts`
**Depends on**: T4
**Reuses**: `analyticsEmitter`; a linha retornada por `shareTokenRepo.findByHash`
**Requirement**: ANL-16

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Token válido emite `report_opened` com o `leadId` da linha do token
- [ ] Token inválido, expirado ou revogado emite nada e o 404 genérico não muda
- [ ] `getForManager` não emite
- [ ] Emissor com falha não altera o DTO público
- [ ] Gate check passes: `npx vitest run src/lib/service/portal-service.test.ts && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 4 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): evento report_opened no portal publico`

---

#### T20: Campo analytics no DTO do gerente

**What**: Acrescentar `analytics: { leadId, dashboardUrl }` ao `ManagerPortalDTO` devolvido por `getForManager`.
**Where**: `src/lib/service/portal-service.ts`
**Depends on**: T1, T19
**Reuses**: `getAnalyticsConfig().dashboardUrl`
**Requirement**: ANL-24, ANL-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] `getForManager(leadId)` devolve `analytics.leadId` igual ao `leadId` pedido
- [ ] `dashboardUrl` é a URL configurada (`UMAMI_DASHBOARD_URL`) ou `null` quando ausente
- [ ] O DTO público (`getByToken`) não contém o campo `analytics`
- [ ] Gate check passes: `npx vitest run src/lib/service/portal-service.test.ts && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 3 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): leadId e link do dashboard no dto do gerente`

---

#### T21: leadId e link do Umami na ficha do lead

**What**: Exibir o `leadId` com botão de copiar e o link para o dashboard do Umami na ficha do lead.
**Where**: `src/app/admin/leads/[leadId]/page.tsx`
**Depends on**: T20
**Reuses**: `getManagerPortal` e o DTO do gerente
**Requirement**: ANL-24, ANL-25

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Com `dashboardUrl`, a ficha mostra o `leadId`, o botão "Copiar ID" e o link "Abrir no Umami" apontando para `dashboardUrl`, com `target="_blank"` e `rel="noopener noreferrer"`
- [ ] Sem `dashboardUrl`, o link não aparece e o `leadId` com o botão de copiar continuam visíveis
- [ ] Nenhuma outra seção da ficha muda
- [ ] Gate check passes: `npx vitest run src/app/admin/leads && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 3 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(analytics): leadId copiavel e link do umami na ficha do lead`

---

### Phase 4: Privacidade, operação e docs (lane D)

#### T22: Página /privacidade

**What**: Criar a página pública de privacidade (rascunho para revisão do dono).
**Where**: `src/app/privacidade/page.tsx`
**Depends on**: T6
**Reuses**: `Toolbar`, `SiteFooter` e os papéis de cor de `PageShell`; constantes de `src/lib/privacy/copy.ts`
**Requirement**: ANL-26

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] A página mostra finalidade, ferramenta própria sem cookies, identificador opaco, retenção de 12 e 24 meses (lidos das constantes), direitos do titular e o e-mail de contato
- [ ] Marca visível de que o texto aguarda revisão jurídica **não** vai para a página; a pendência fica em `design.md` e no PR
- [ ] Segue o design system (AD-035): Poppins e Inter, papéis de cor, texto de apoio ≥ `ink/70`
- [ ] Gate check passes: `npx vitest run src/app/privacidade/page.test.tsx && npm run typecheck`
- [ ] Test count: ≥ 3 testes passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(privacy): pagina publica de privacidade`

---

#### T23: Link Privacidade no rodapé

**What**: Acrescentar o link "Privacidade" ao `SiteFooter`.
**Where**: `src/app/components/PageShell.tsx`
**Depends on**: None
**Reuses**: `SiteFooter` atual e `PageShell.test.tsx`
**Requirement**: ANL-27

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] O rodapé exibe o link "Privacidade" para `/privacidade`
- [ ] O rodapé continua sem o link Créditos e sem a atribuição de localidades (AD-036)
- [ ] Gate check passes: `npx vitest run src/app/components/PageShell.test.tsx && npm run typecheck`
- [ ] Test count: os testes atuais seguem verdes e ≥ 2 novos passam

**Tests**: unit
**Gate**: quick

**Commit**: `feat(privacy): link de privacidade no rodape`

---

#### T24: Runbook de operação do Umami

**What**: Escrever o roteiro de provisionamento, retenção, exclusão e opt-out.
**Where**: `docs/runbooks/analytics-umami.md`
**Depends on**: T11
**Reuses**: `docs/rules/git-workflow.md` (regras de produção) e o padrão da Scheduled Task do worker (`supabase/migrations/0015_worker_cron.sql`)
**Requirement**: ANL-31, ANL-32

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Cobre as variáveis do Umami (`APP_SECRET`, `DATABASE_URL`, `TRACKER_SCRIPT_NAME`, `COLLECT_API_ENDPOINT`, `TRUSTED_PROXIES`), limite de 400 MB, domínio, backup do Postgres, troca da senha `admin`/`umami` e criação das contas dos gerentes
- [ ] Descreve as variáveis do app (as seis do `.env.example`) como variáveis de build e de runtime no Coolify e a necessidade de redeploy
- [ ] Traz o job de retenção de dois estágios com o aviso de conferir os nomes das tabelas contra o schema da versão instalada e rodar um `SELECT` de contagem antes do `DELETE`/`UPDATE`
- [ ] Traz o procedimento de exclusão por `leadId` e o opt-out do time interno (`localStorage.setItem("diagnos.analytics.optout", "1")`)
- [ ] Declara que toda ação em produção é do dono e registra a versão do Umami usada
- [ ] Gate check passes: `npm run lint`

**Tests**: none
**Gate**: build

**Commit**: `docs(analytics): runbook de operacao do umami`

---

#### T25: ADR do analytics

**What**: Registrar a decisão de adotar o Umami e as alternativas descartadas.
**Where**: `docs/decisions/013-analytics-umami.md`
**Depends on**: None
**Reuses**: Formato dos ADRs em `docs/decisions/`
**Requirement**: ANL-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Registra contexto, decisão (Umami, `leadId` como único Distinct ID, allowlist, servidor para conversão) e consequências
- [ ] Lista as alternativas (Plausible CE, Matomo, Rybbit, OpenPanel, PostHog) com o motivo de cada descarte
- [ ] Cita a regra de RAM como gatilho para rever a escolha
- [ ] Gate check passes: `npm run lint`

**Tests**: none
**Gate**: build

**Commit**: `docs(adr): adr-013 analytics com umami`

---

#### T26: Atualizar o AGENTS.md

**What**: Registrar as variáveis novas, o módulo `src/lib/analytics/` e a regra de não enviar dado pessoal.
**Where**: `AGENTS.md`
**Depends on**: None
**Reuses**: Seções 3 (layout do repositório), 6 (variáveis) e 8 (segurança)
**Requirement**: ANL-33, ANL-23

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] A árvore da seção 3 lista `src/lib/analytics/`, `src/components/analytics/`, `src/lib/privacy/` e `src/app/privacidade/`
- [ ] A seção 6 lista as seis variáveis, todas opcionais, e a regra "sem variáveis, nenhum script e nenhuma chamada de rede"
- [ ] A seção 8 ganha a regra: nenhum dado pessoal em eventos de analytics, só o `leadId`, sempre por `sanitizeEventData`
- [ ] Gate check passes: `npm run lint`

**Tests**: none
**Gate**: build

**Commit**: `docs(agents): analytics e regra de dados pessoais`

---

### Phase 5: Integração e fechamento (orquestrador e testador)

#### T27: Smoke local e evidências

**What**: Subir o Umami local, percorrer o fluxo e registrar a evidência de VAL-04, VAL-05 e RAM.
**Where**: `.specs/features/analytics-funil/verification.md`
**Depends on**: T9, T10, T15, T18, T21, T22, T23
**Reuses**: Receita de smoke local (`npm run dev`, não Docker; proxy público, enqueue e worker) e `docker-compose.analytics.yml`
**Requirement**: ANL-34, ANL-36, ANL-37

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Com o Umami local no ar: cadastro, wizard completo, envio, worker e portal `/r/<token>` percorridos; o funil de 16 etapas aparece na dashboard com contagens coerentes
- [ ] VAL-04: um `leadId` aparece como Distinct ID e os eventos do navegador e do servidor ficam na mesma sessão, ou o fallback da spec é registrado
- [ ] VAL-05: `document.cookie` sem entrada do Umami; nenhuma requisição do navegador para `/admin`, `/api` ou `/r/` chega ao Umami; nenhum campo pessoal em nenhum evento
- [ ] Medição de RAM do container `umami`; se > ~400 MB, registrar o gatilho de rever a ferramenta
- [ ] Repetição com o Umami desligado: cadastro, envio, worker e portal concluem sem erro novo
- [ ] Prints e saídas em `.specs/features/analytics-funil/evidence/`
- [ ] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `docs(specs): evidencias do smoke de analytics`

---

#### T28: Fechar a feature no STATE.md

**What**: Registrar AD-037, AD-038 e AD-039 e atualizar o Handoff.
**Where**: `.specs/STATE.md`
**Depends on**: T27
**Reuses**: Formato de `## Decisions` e `## Handoff`
**Requirement**: ANL-37

**Tools**:

- MCP: NONE
- Skill: `tlc-spec-driven`

**Done when**:

- [ ] As três decisões estão em `## Decisions` com data, rationale e status `active`
- [ ] O Handoff registra a feature, a branch, o que o dono precisa fazer (provisionar o Umami, definir variáveis, revisar a política e o contato, rodar a retenção) e que nenhuma migration existe
- [ ] `validate_state.py` da skill passa depois do Verifier
- [ ] Gate check passes: `npm run lint`

**Tests**: none
**Gate**: build

**Commit**: `docs(state): decisoes de analytics e handoff`

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5
```

As fases 2, 3 e 4 rodam em paralelo no Orca (lanes B, C e D, em worktrees separadas), porque tocam arquivos disjuntos e dependem só da fase 1. A fase 5 espera as quatro.

---

## Task Granularity Check

| Task | Scope | Status |
| ---- | ----- | ------ |
| T1–T5 | 1 módulo e seu teste | ✅ Granular |
| T6, T11, T12 | 1 arquivo de constantes, env ou compose | ✅ Granular |
| T7, T8 | 1 componente | ✅ Granular |
| T9, T10 | 1 arquivo existente alterado | ✅ Granular |
| T13, T14 | 1 página, vários eventos coesos | ⚠️ OK, coeso |
| T15 | 1 página, 1 comportamento | ✅ Granular |
| T16–T20 | 1 service e 1 ponto de emissão ou campo | ✅ Granular |
| T21 | 1 página | ✅ Granular |
| T22–T26 | 1 arquivo | ✅ Granular |
| T27, T28 | Evidência e registro | ✅ Granular |

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T4 | T1, T2 | T1→T4, T2→T4 | ✅ Match |
| T5 | T2 | T2→T5 | ✅ Match |
| T7 | T1, T3 | T1→T7, T3→T7 | ✅ Match |
| T8 | T5 | T5→T8 | ✅ Match |
| T9 | T7, T8 | T7→T9, T8→T9 | ✅ Match |
| T10 | T1 | T1→T10 | ✅ Match |
| T15 | T6, T14 | T14→T15 (T6 é da fase 1) | ✅ Match |
| T20 | T1, T19 | T19→T20 (T1 é da fase 1) | ✅ Match |
| T21 | T20 | T20→T21 | ✅ Match |
| T28 | T27 | T27→T28 | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1–T5 | `src/lib/analytics/*` | unit | unit | ✅ OK |
| T6 | constantes de texto | none | none | ✅ OK |
| T7, T8, T9 | componentes e layout | unit | unit | ✅ OK |
| T10 | `next.config.mjs` | unit (`csp.test.ts`) | unit | ✅ OK |
| T11, T12 | env e compose | none | none | ✅ OK |
| T13, T14, T15 | páginas client | unit | unit | ✅ OK |
| T16–T20 | services | unit | unit | ✅ OK |
| T21, T22, T23 | página e componente | unit | unit | ✅ OK |
| T24, T25, T26 | docs | none | none | ✅ OK |
| T27, T28 | evidência e STATE | none | none | ✅ OK |
