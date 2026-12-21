# Plano de execução — Monitor de Funil e Jornada (Umami)

Spec única: `.specs/features/analytics-funil/` (prefixo `ANL-`).

## 0. Regras para quem executa (leia antes de qualquer lane)

1. Branch de integração: `feat/analytics-funil` (de `origin/dev`), worktree `~/orca/workspaces/diagnos-data-app/analytics-funil`. Cada lane trabalha na própria worktree `~/orca/workspaces/diagnos-data-app/analytics-funil-lane-<x>`, branch `feat/analytics-funil-<x>`, criada do head atual de `feat/analytics-funil`. Nada de push; nada de PR.
2. Uma lane só edita os arquivos da sua tabela (§2) e os `*.test.ts(x)` ao lado deles. Precisa de outro arquivo? Pare e reporte.
3. Leia `AGENTS.md`, `spec.md` e `design.md` antes de codar.
4. **Nenhum dado pessoal em evento.** Nome, e-mail, telefone, empresa, cargo, site, CNPJ, frase do negócio e valores de resposta nunca vão a `track`, a `emit` nem ao `identify`. Só o que está na allowlist de `src/lib/analytics/events.ts` (ANL-23).
5. **Analytics nunca altera o fluxo.** Os services chamam `analytics.emit(...)` sem `await` e sem `try/catch` próprio: o emissor nunca rejeita. Uma falha do emissor não muda retorno, status nem log de negócio.
6. **Desligado por padrão.** Sem as variáveis da feature, nenhum script, nenhuma chamada de rede e nenhum cookie. Os testes não definem as variáveis, a não ser os que testam o caso ligado, que injetam a config.
7. **Sem rota nova.** Esta feature não cria rota HTTP; portanto não mexe em `src/middleware.ts` nem nos proxies.
8. Tracker no navegador: `data-before-send` é obrigatório e a função fica em `window` antes do script (ver `design.md`, BeforeSendGuard).
9. Testes de componente com `// @vitest-environment jsdom` no topo. Textos, nomes de evento e valores da spec são asseridos como literais.
10. Um commit por task, mensagem da task (Conventional Commits) com a linha `Co-Authored-By` exigida; marque os checkboxes da task em `tasks.md` no mesmo commit.
11. Gate de task: o da própria task em `tasks.md`. Gate de fim de lane: `npm run typecheck && npm run lint && npm run test`.
12. Ninguém toca o Coolify de produção, o Supabase de produção nem o Umami de produção. O Umami local sobe só pelo `docker-compose.analytics.yml` (T12).

## 1. Contratos compartilhados (entregues pela lane A, usados pelas demais)

| Contrato | Arquivo | Interface |
| --- | --- | --- |
| Config | `src/lib/analytics/config.ts` | `getAnalyticsConfig(env?): { tracker: { scriptUrl, websiteId, domain, origin } \| null; server: { endpoint, websiteId, hostname } \| null; dashboardUrl: string \| null }` (nunca lança) |
| Eventos | `src/lib/analytics/events.ts` | `ANALYTICS_EVENTS`, `type AnalyticsEventName`, `sanitizeEventData(name, data)` |
| Cliente | `src/lib/analytics/client.ts` | `track(name: AnalyticsEventName, data?: object): void`, `identifyLead(leadId: string): void` |
| Emissor | `src/lib/analytics/server.ts` | `analyticsEmitter.emit(name, { leadId, data? }): Promise<void>` (nunca rejeita), `createAnalyticsEmitter(deps?)` |
| Texto | `src/lib/privacy/copy.ts` | `ANALYTICS_CONSENT_SENTENCE`, `PRIVACY_CONTACT_EMAIL`, `RETENTION_IDENTIFIED_MONTHS`, `RETENTION_ANONYMOUS_MONTHS` |

Variáveis (todas opcionais, vazias por padrão): `NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `UMAMI_HOST_URL`, `UMAMI_WEBSITE_ID`, `UMAMI_DASHBOARD_URL`, `ANALYTICS_SERVER_ENABLED`.

Eventos: navegador — `landing_cta_click`, `lead_form_started`, `lead_form_error`, `wizard_step_viewed`, `wizard_step_completed`, `wizard_draft_resumed`, `wizard_submit_error`; servidor — `lead_created`, `screener_submitted`, `report_generated`, `report_email_sent`, `report_opened`.

## 2. Lanes

| Lane | Fase | Tasks | Arquivos | Depende de |
| --- | --- | --- | --- | --- |
| A | 1 | T1–T12 | `src/lib/analytics/{config,events,before-send,server,client}.ts`, `src/lib/privacy/copy.ts`, `src/components/analytics/{AnalyticsScript,LeadIdentity}.tsx`, `src/app/layout.tsx`, `next.config.mjs`, `.env.example`, `docker-compose.analytics.yml` | — |
| B | 2 | T13–T15 | `src/app/page.tsx`, `src/app/diagnostico/page.tsx` | A |
| C | 3 | T16–T21 | `src/lib/service/{lead-service,screen-service,analysis-service,portal-service}.ts`, `src/app/admin/leads/[leadId]/page.tsx` | A |
| D | 4 | T22–T26 | `src/app/privacidade/page.tsx`, `src/app/components/PageShell.tsx`, `docs/runbooks/analytics-umami.md`, `docs/decisions/013-analytics-umami.md`, `AGENTS.md` | A (T6, T11) |
| — | 5 | T27–T28 | `.specs/features/analytics-funil/verification.md`, `.specs/features/analytics-funil/evidence/`, `.specs/STATE.md` | A, B, C, D integradas |

Ondas: **1** lane A (T1–T12) → merge em `feat/analytics-funil` → **2** lanes B, C e D em paralelo → merges → **3** testador (T27) → fechamento (T28) → PR para `dev`.

Modelos desta feature (decisão do dono em 2026-12-21; substitui os modelos de revisão e teste do `development-workflow.md` só aqui): execução e testes em opencode2 + `opencode-go/deepseek-v4.1-flash`; code review em opencode2 + `commandcode/z-ai/glm-5.3-flash`; planejamento e orquestração (Orca `/orchestration`) pelo agente Claude do dono, com `tlc-spec-driven`. Nenhum worker Claude. A lane A é a que mais precisa de revisão cuidadosa, porque os contratos dela travam as outras três.

Lotes da lane A (um worker por lote, em sequência, mesma worktree e branch): **A-1** = T1–T6 (biblioteca e texto), **A-2** = T7–T12 (componentes, layout, CSP, env, compose).

## 3. Aprovações do dono antes de `main`

Estas são pendências que não bloqueiam o merge em `dev`, mas bloqueiam a promoção para `main` e a ligação da flag em produção:

1. Provisionar o Umami e o Postgres no Coolify com o runbook (T24) e definir o domínio.
2. Definir as seis variáveis no app de produção e redeploy (as `NEXT_PUBLIC_*` entram no build).
3. Revisar o texto de `/privacidade` e a frase do consentimento e definir `PRIVACY_CONTACT_EMAIL`.
4. Criar as contas do Umami dos gerentes e trocar a senha `admin`/`umami`.
5. Agendar a Scheduled Task mensal de retenção depois de conferir o SQL contra o schema da versão instalada.

## 4. Verificações do smoke (tester, T27)

| ID | Verificação |
| --- | --- |
| VAL-01 | Funil de 16 etapas visível na dashboard com contagens coerentes depois de um percurso completo |
| VAL-02 | Com variáveis ausentes, o HTML de `/` não contém `<script>` do Umami e nenhuma requisição ao Umami sai do navegador nem do servidor |
| VAL-03 | Com o Umami desligado e as variáveis presentes, cadastro, envio, worker e portal concluem sem erro novo |
| VAL-04 | O `leadId` aparece como Distinct ID e os eventos do navegador e do servidor ficam na mesma sessão; se não ficarem, registrar o fallback da spec |
| VAL-05 | `document.cookie` sem entrada do Umami; nenhuma requisição do navegador para `/admin`, `/api` ou `/r/` chega ao Umami; nenhum campo pessoal em nenhum evento |
| VAL-06 | RAM do container `umami` medida; acima de ~400 MB, registrar o gatilho de rever a ferramenta (Q7) |
| VAL-07 | A busca do `leadId` copiado da ficha encontra a sessão na dashboard (confirma a premissa do link, ANL-24) |

## 5. Evidências

Capturas e saídas em `.specs/features/analytics-funil/evidence/`: dashboard do Umami com o funil, sessão de um lead, lista de requisições de rede do navegador filtrada pelo domínio do Umami, `docker stats` do container e o resultado de cada VAL.
