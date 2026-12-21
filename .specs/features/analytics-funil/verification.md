# Verificação — Monitor de Funil e Jornada (Umami) — T27

**Data:** 2026-12-21
**Branch:** `feat/analytics-funil` (base no commit `d26d140`)
**Ambiente:** worktree local `~/orca/workspaces/diagnos-data-app/analytics-funil`; Supabase local (Docker) em `http://127.0.0.1:54321`; Umami 3.5.1 local em `http://localhost:3010` (site `Diagnos Data`, ID `06c75322-67c0-4c25-9760-cf2453266cf1`); `npm run dev` em `http://localhost:3000`; Chrome 158 headless via CDP (sem Playwright/Puppeteer, sem dependência nova).
**Credenciais externas:** `LLM_*`, `EXA_API_KEY` e `RESEND_*` são dummies (não há credenciais reais neste ambiente). O worker real (rota `/api/analysis-worker` com pesquisador/analista/redator/juiz/Arsenal + PDF + Resend) não foi executado; o `analysis-service` foi exercitado com provedores externos substituídos por stubs e os repositórios/emissor reais (detalhe em VAL-03).

## Resumo dos VALs

| VAL | Resultado | Resumo |
| --- | --- | --- |
| VAL-01 | **Parcial** | Funil de 16 etapas com contagens coerentes (1 por etapa no lead do percurso) aparece no Umami **com o override local `DISABLE_BOT_CHECK=true`** e com o worker stubado. No compose padrão, os eventos do servidor são descartados pelo filtro de bots do Umami (ver VAL-04) e o worker real ficou bloqueado por credenciais. |
| VAL-02 | **Passou** | Sem as seis variáveis: HTML de `/` sem script/guarda do Umami, CSP sem a origem, percurso completo no navegador sem nenhuma requisição ao Umami, cadastro/envio 201, banco do Umami inalterado. |
| VAL-03 | **Parcial** | Umami parado: cadastro 201, envio 201 e portal 200 sem erro novo (só aviso genérico `[analytics] envio falhou`); worker passou com provedores externos stubados. Worker real bloqueado por credenciais dummy. |
| VAL-04 | **Parcial (fallback)** | Com `DISABLE_BOT_CHECK=true`: o `leadId` aparece como Distinct ID, mas eventos do navegador e do servidor ficam em **duas sessões** com o mesmo `leadId` (fallback da spec registrado). No compose padrão o `User-Agent: DiagnosServer/1.0` é tratado como bot e **nenhum** evento do servidor é gravado — defeito crítico. |
| VAL-05 | **Falhou** (cookies e PII OK; guarda de rota falhou) | `document.cookie` vazio em todos os checkpoints e zero PII no banco do Umami. Porém pageviews de `/admin` e `/r/<token>` **chegaram ao Umami e foram gravadas**: a guarda `before-send` testa prefixos relativos (`/admin`, `/api`, `/r/`), mas o tracker 3.5.1 envia `payload.url` absoluto (`http://localhost:3000/admin`). |
| VAL-06 | **Passou** | `docker stats --no-stream` do container `analytics-funil-umami-1`: 126.7–127.7 MiB / 400 MiB (31.7–31.9%), abaixo de ~400 MB; gatilho de rever a ferramenta não acionado. |
| VAL-07 | **Passou com ressalva** | A busca por `leadId` (`?search=<leadId>`, que filtra `distinct_id ilike`) encontra as sessões; termo inexistente devolve 0. A premissa da ANL-24 se confirma com ressalvas: o link abre a lista de sessões, o `leadId` é copiado da ficha e colado na busca (não vem pré-preenchido) e retorna 2 sessões (navegador + servidor), não uma só. |

## Achados que bloqueiam o aceite (não corrigidos no T27)

O T27 é papel de tester e não alterou código nem spec. Dois defeitos reais apareceram no smoke:

1. **Eventos do servidor descartados pelo Umami 3.5.1 (`User-Agent: DiagnosServer/1.0`).** O filtro de bots do Umami (`DISABLE_BOT_CHECK` desligado por padrão) casa `server` (e `headless`) no User-Agent e responde `200 {"beep":"boop"}` sem gravar. Com o compose padrão, um cadastro real via app (201) deixou `website_event=0` e `session=0`; o mesmo payload com UA de navegador gravou `lead_created`. O emissor considera 200 sucesso e não avisa. Evidência: `evidence/val-04-bot-filter.txt`. Alternativas: (a) definir `DISABLE_BOT_CHECK=true` no serviço Umami (compose/runbook), ou (b) trocar o User-Agent do emissor por um aceito pelo filtro (exigiria mudar ANL-17, `src/lib/analytics/server.ts` e testes). O restante do smoke usou um override local fora do repositório com `DISABLE_BOT_CHECK=true`.
2. **Guarda `before-send` não bloqueia `/admin` nem `/r/*` no tracker real.** `src/lib/analytics/before-send.ts` testa `url.indexOf("/admin") === 0` etc.; o tracker do Umami 3.5.1 monta o payload com `location.href` absoluto. Resultado observado: pageviews `/admin`, `/r/smoke-portal-…` e `/r/smoke-invalid-token-000` enviadas ao Umami e gravadas (`event_type=1`). O opt-out funciona. Evidência: `evidence/val-05-before-send-guard.txt`. Correção provável: normalizar o caminho (`new URL(url, location.origin).pathname`) na guarda e ajustar testes/spec (ANL-03).

Além disso, o worker real/PDF/e-mail com LLM/Exa/Resend reais não rodou por ausência de credenciais; `report_generated`, `report_email_sent` e `report_opened` foram cobertos localmente com o `analysis-service` real e provedores externos stubados, e o portal real com token de share local (ver VAL-03/VAL-04).

---

## Gate

Comando: `npm run typecheck && npm run lint && npm run test && npm run build` (saída completa em `evidence/gate.txt`).

| Comando | Resultado literal | Exit |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` sem erros | 0 |
| `npm run lint` | `✔ No ESLint warnings or errors` | 0 |
| `npm run test` | `Test Files 155 passed \| 3 skipped (158)` / `Tests 2269 passed \| 5 skipped (2274)` | 0 |
| `npm run build` | `✓ Compiled successfully`; 30 páginas geradas; rotas listadas sem rota pública nova de analytics | 0 |

---

## VAL-01 — Funil de 16 etapas no Umami

**O que foi feito:** percurso real no Chrome headless (UA normal de Chrome + `Emulation.setFocusEmulationEnabled`) contra `npm run dev`: landing `/` preenchida (nome, empresa, e-mail, telefone, país BR, estado SP, cidade São Paulo, cargo C-level), clique no CTA, foco no formulário, submit (POST `/api/public-proxy/leads` → 201), wizard completo (info + 10 dimensões + comercial + consentimento), consentimento marcado e envio (POST `/api/public-proxy/screener` → 201). Lead do percurso: `1c640420-d8d8-42b1-8e4a-53a8479f2c8a`. Portal público `/r/<token>` visitado com token de share criado no Supabase local; worker exercitado com `createAnalysisService` real + repositórios locais + orquestrador/PDF/e-mail stubados.

**Resultado:** com o Umami local rodando com o override `DISABLE_BOT_CHECK=true` (ver VAL-04), as contagens no banco e na dashboard foram:

| # | Etapa | Evento | Contagem (lead `1c640420…`) |
| --- | --- | --- | --- |
| 1 | Landing | pageview `/` | 1 |
| 2 | Cadastro | `lead_created` (`/_server/lead_created`) | 1 |
| 3–15 | Wizard | `wizard_step_viewed` para `info`, `d01`…`d10`, `commercial`, `consent` (índices 0–12) | 1 cada (13) |
| 16 | Envio | `screener_submitted` (`/_server/screener_submitted`) | 1 |

Eventos auxiliares do mesmo lead: `landing_cta_click=1`, `lead_form_started=1`, `wizard_step_completed=12` (consent não avança), pageview `/diagnostico=1`. Pós-envio: `report_generated=1`, `report_email_sent=1`, `report_opened=3` (1 chamada curl + 2 da visita do navegador; o `StrictMode` do `next dev` dispara o efeito duas vezes). A dashboard do Umami não tem relatório de funil nativo; as contagens aparecem em Events/Overview/Sessions (texto extraído e screenshots em `evidence/val-01-dashboard.txt`, `evidence/val-01-umami-*.png`, `evidence/val-01-landing.png`, `evidence/val-01-consent.png`, `evidence/val-01-success.png`).

**Evidências:** `evidence/val-01-funnel.txt`, `evidence/val-01-dashboard.txt`, `evidence/val-01-umami-events.png`, `evidence/val-01-umami-website.png`, `evidence/val-01-umami-sessions.png`, `evidence/val-01-umami-sessions-search.png`, `evidence/val-01-landing.png`, `evidence/val-01-consent.png`, `evidence/val-01-success.png`.

**Pendências/bloqueios:** (1) no compose padrão, `lead_created`, `screener_submitted`, `report_generated`, `report_email_sent` e `report_opened` não são gravados (VAL-04); (2) worker/PDF/e-mail reais dependem de credenciais LLM/Exa/Resend ausentes; a parte de PDF/Resend real não foi percorrida; (3) o `report_opened` duplicado em dev é observação do StrictMode, não verificado em build de produção.

## VAL-02 — Variáveis do Umami ausentes

**O que foi feito:** as seis variáveis foram esvaziadas temporariamente em `.env.local` (arquivo restaurado depois, não commitado) e o `npm run dev` foi reiniciado.

**Resultado:** HTML de `/` com 0 ocorrências de `umami|3010|diagnosAnalyticsBeforeSend|data-website-id`; nenhum `<script>` do Umami; `Content-Security-Policy-Report-Only` sem `http://localhost:3010`. Percurso completo no navegador (landing + wizard + envio) com `umamiLoaded=false`, `hasGuard=false`, 0 requisições a `localhost:3010` (navegador), `document.cookie=""`, POST `/api/public-proxy/leads` → 201 e `/api/public-proxy/screener` → 201, nenhum aviso `[analytics]` no dev server; contagem do Umami antes e depois: 40 eventos / 2 sessões → 40 / 2.

**Evidências:** `evidence/val-02-html.txt`, `evidence/val-02-off-flow.txt`, `evidence/val-02-landing-off.png`, `evidence/val-02-success-off.png`.

## VAL-03 — Umami desligado com as variáveis presentes

**O que foi feito:** `docker compose -f docker-compose.analytics.yml stop umami` (container parado, `http://localhost:3010/` → 000) e, com as seis variáveis presentes: cadastro via proxy público, envio do screener via proxy público, worker (`createAnalysisService` real + repositórios locais + LLM/Exa/Resend stubados) e portal público `/r/<token>`.

**Resultado:**
- Cadastro: `{"ok":true,"leadId":"98b823a1-f0ec-48c4-a188-d2bc95d9ce32"}` — HTTP 201 em 0.366 s.
- Envio do screener: `{"ok":true}` — HTTP 201 em 0.051 s.
- Dev server: apenas avisos genéricos `[analytics] envio falhou` (sem `leadId`/payload), nenhum erro novo.
- Worker stub: `Test Files 1 passed`, `Tests 1 passed`, job logs `enqueued → started → researcher → analyst → writer → pdf → email → completed`, `market_insights.status = analisado`.
- Portal: `/api/public-proxy/portal/smoke-portal-off-584c4679350603ef` → HTTP 200 em 0.170 s; log `[analytics] envio falhou`, resposta do portal íntegra.
- Umami religado em seguida (`http://localhost:3010/` → 200).
- Nota: uma primeira chamada de screener no harness de teste saiu com JSON malformado por erro de aspas do próprio harness e devolveu 400 antes do parse; refeita com JSON válido (201).

**Evidências:** `evidence/val-03-umami-off.txt`.

**Pendências/bloqueios:** worker real com LLM/Exa/Resend não executado (credenciais dummy); `report_generated`/`report_email_sent` só foram verificados com o `analysis-service` + stubs.

## VAL-04 — Distinct ID e junção navegador/servidor

**O que foi feito:** com o Umami no ar e o override local `DISABLE_BOT_CHECK=true` (o compose padrão descarta o UA `DiagnosServer/1.0`; ver `evidence/val-04-bot-filter.txt`), percurso completo do VAL-01 + worker stub + portal com token válido. Inspeção do banco (`session`, `session_link`, `session_data`, `website_event`) e da API autenticada.

**Resultado:**
- O `leadId` `1c640420-d8d8-42b1-8e4a-53a8479f2c8a` aparece como Distinct ID nas duas sessões.
- **Não houve sessão única:** o Umami criou duas sessões para o mesmo `leadId` — a do navegador `359dee31-5068-5784-9bc5-4c9f743c98bc` (chrome/Mac OS; pageviews e eventos do navegador, com `id=leadId` após o `identify`) e a do servidor `dcb9c983-7308-57b3-b920-8abe404a8197` (sem browser/os; `lead_created`, `screener_submitted`, `report_generated`, `report_email_sent`, `report_opened`). `session_link` tem 1 linha (sessão do navegador); `session_data` está vazio.
- Aplica-se o **fallback da spec**: eventos separados por `leadId`, consultáveis pelo Distinct ID na lista de sessões (VAL-07). A causa provável é o evento do servidor chegar antes do `identify` do navegador e o Umami separar sessões por IP+User-Agent.
- **No compose padrão (sem override), nenhum evento do servidor é gravado** — o `lead_created` de um cadastro real via app sumiu (`events=0`, `sessions=0`) e o teste direto com UA `DiagnosServer/1.0` devolveu `{"beep":"boop"}`; o mesmo payload com UA de Chrome foi gravado. O filtro de bots do Umami 3.5.1 (chunk do `/api/send`) tem `if(!process.env.DISABLE_BOT_CHECK&&...bot...)` e o regex inclui `|server|` e `|headless|`.

**Evidências:** `evidence/val-04-bot-filter.txt`, `evidence/val-04-sessions.txt`, `evidence/val-01-funnel.txt`.

**Pendências/bloqueios:** defeito do User-Agent precisa de decisão/correção (override `DISABLE_BOT_CHECK=true` no Umami ou mudança do UA/ANL-17). Junção em sessão única não ocorre; fallback registrado.

## VAL-05 — Cookies, rotas internas e dados pessoais

**O que foi feito:** checkpoints de `document.cookie` durante o percurso (landing, antes do submit, info, consentimento, sucesso, fim) e na guarda (`/admin`, `/r/<token>`, `/r/<inválido>`); captura de rede do Chrome (CDP `Network`) filtrada para `localhost:3010`; teste direto e navegação real de `/admin`, `/r/<token>` e `/api/public-proxy/localidades`; `pg_dump --data-only` do Umami local procurando os dados pessoais usados no percurso (nome, e-mail, telefone, empresa, cargo, site, CNPJ, frase, perfil, resposta comercial, cidade); inspeção de `event_data`/`session_data`.

**Resultado:**
- **Cookies:** `document.cookie` vazio em todos os checkpoints; nenhum cookie do Umami.
- **PII:** 0 ocorrências dos dados pessoais no dump do Umami; `event_data` só contém as chaves da allowlist (`pais`, `faixa`, `step`, `index`, `durationMs`); `session_data` vazio.
- **Rede do navegador (percurso):** apenas `GET /script.js` e `POST/OPTIONS /api/send` no domínio do Umami; nenhuma requisição a outro endpoint.
- **Rotas internas — FALHOU:** o teste direto da guarda retorna `false` para URLs relativas `/admin`, `/api`, `/r/…` e bloqueia o opt-out; mas na navegação real o tracker enviou pageviews com `payload.url` absoluto `http://localhost:3000/admin`, `http://localhost:3000/r/smoke-portal-…` e `http://localhost:3000/r/smoke-invalid-token-000` (HTTP 200) e o Umami gravou as três (`url_path` `/admin`, `/r/…`). A guarda em `src/lib/analytics/before-send.ts` compara `url.indexOf("/admin") === 0` etc., que não casa com URL absoluta. `/api/*` não renderiza o layout (JSON), então não houve tracker nessa navegação.

**Evidências:** `evidence/val-05-cookies.txt`, `evidence/val-05-rede-umami.txt`, `evidence/val-05-before-send-guard.txt`, `evidence/val-05-eventos.sql.txt`.

**Pendências/bloqueios:** corrigir a guarda `before-send` para normalizar o pathname da URL (e cobrir com teste usando URL absoluta, como o tracker real envia); revisar a redação da ANL-03 se necessário. Sem correção, o critério de VAL-05 não é atendido.

## VAL-06 — RAM do container do Umami

`docker stats --no-stream analytics-funil-umami-1`: **126.7 MiB / 400 MiB (31.67%)** na primeira medição e **127.7 MiB / 400 MiB (31.93%)** na segunda, com o container em execução e após receber os eventos do smoke. Abaixo de ~400 MB; o gatilho de rever a ferramenta (Q7/ADR-013) não foi acionado. Evidência: `evidence/val-06-docker-stats.txt`.

## VAL-07 — Busca do leadId no dashboard/sessões

**O que foi feito:** login autenticado na API do Umami (`POST /api/auth/login` com admin/umami local) e consulta a `GET /api/websites/<id>/sessions?search=<leadId>`; detalhe das duas sessões; consulta SQL no banco local; inspeção da página `/websites/<id>/sessions` no Chrome headless (input `type=search`, `aria-label="Search"`).

**Resultado:** `?search=1c640420-d8d8-42b1-8e4a-53a8479f2c8a` retornou `count=2` (sessão do navegador e do servidor); `?search=zzzznotfound` retornou `count=0`; o detalhe de cada sessão traz `distinctId` e `distinctIds` iguais ao `leadId`; a página de sessões mostra 2 registros e o campo Search. A premissa da ANL-24 se confirma com ressalvas: o link `UMAMI_DASHBOARD_URL` abre a lista de sessões do site, o gerente copia o `leadId` da ficha e cola na busca (o link não pré-preenche a busca) e encontra as sessões pelo Distinct ID — porém são 2 sessões por lead (navegador + servidor), não uma linha única.

**Evidências:** `evidence/val-07-busca.txt`, `evidence/val-01-umami-sessions.png`, `evidence/val-01-umami-sessions-search.png`.

---

## Cobertura dos ACs (ANL-01 a ANL-38)

Além do smoke, a suíte completa passou (2269 testes; 155 arquivos) incluindo `src/lib/analytics/{config,events,before-send,client,server,csp}.test.ts`, `src/components/analytics/{AnalyticsScript,LeadIdentity}.test.tsx`, `src/app/{page,layout}.test.tsx`, `src/app/diagnostico/page.test.tsx`, `src/app/privacidade/page.test.tsx`, `src/app/components/PageShell.test.tsx`, `src/app/admin/leads/[leadId]/page.test.tsx`, `src/lib/service/{lead,screen,analysis,portal}-service.test.ts`. A tabela abaixo separa o que foi exercitado no smoke do que ficou só em teste unitário/revisão.

| AC | Verificação | Status |
| --- | --- | --- |
| ANL-01 | Unit `AnalyticsScript.test.tsx` + smoke landing (script `http://localhost:3010/script.js` com `data-website-id`, `data-domains=localhost`, `data-exclude-search=true`, `data-do-not-track=true`, `data-before-send=diagnosAnalyticsBeforeSend`) | Verificado |
| ANL-02 | Unit + VAL-02 (sem script, `track()` no-op) | Verificado |
| ANL-03 | Unit passa com URL relativa; **smoke real falhou** (tracker envia URL absoluta e `/admin`/`/r/*` chegam ao Umami) — ver achado 2 | **Falhou no smoke** |
| ANL-04 | Unit + smoke guarda (opt-out retorna false; clique no CTA bloqueado) | Verificado |
| ANL-05 | Unit + smoke (pageview `/`, `landing_cta_click=1`, `lead_form_started=1`) | Verificado |
| ANL-06 | Unit `page.test.tsx` (`lead_form_error` 400/409 sem dados) | Unitário (não exercitado no smoke) |
| ANL-07 | Unit + smoke (13 `wizard_step_viewed` com `step`/`index` 0–12) | Verificado |
| ANL-08 | Unit + smoke (12 `wizard_step_completed` com `durationMs` inteiro) | Verificado |
| ANL-09 | Unit `diagnostico/page.test.tsx` (`wizard_draft_resumed` uma vez) | Unitário |
| ANL-10 | Unit `diagnostico/page.test.tsx` (`wizard_submit_error` com status) | Unitário |
| ANL-11 | Unit + smoke com override `DISABLE_BOT_CHECK=true`; no compose padrão o evento é descartado (achado 1) | Parcial / defeito |
| ANL-12 | Unit `lead-service.test.ts` (reuso/409 não emite) | Unitário |
| ANL-13 | Unit + smoke com override; compose padrão descarta (achado 1) | Parcial / defeito |
| ANL-14 | Unit `screen-service.test.ts` (honeypot/409/validação não emitem) | Unitário |
| ANL-15 | Unit `analysis-service*.test.ts` + smoke `analysis-service` com LLM/Exa/Resend stubados e override (`report_generated`, `report_email_sent` gravados); worker real não rodou (credenciais) | Parcial |
| ANL-16 | Unit `portal-service.test.ts` + smoke portal real com token local (200; `report_opened` gravado com override; token inválido 404 sem evento) | Parcial (override) |
| ANL-17 | Unit afirma `User-Agent: DiagnosServer/1.0`; **integração com Umami 3.5.1 rejeita esse UA como bot** (achado 1) | **Falhou na integração** |
| ANL-18 | Unit + smoke Umami desligado (fluxo conclui; aviso genérico `[analytics] envio falhou` sem `leadId`/payload) | Verificado |
| ANL-19 | Unit + VAL-02 (0 requisições ao Umami) | Verificado |
| ANL-20 | Unit `LeadIdentity.test.tsx` + smoke (`identify` enviado com `leadId`) | Verificado |
| ANL-21 | Unit + smoke (identify após cadastro antes do redirect) | Verificado |
| ANL-22 | Unit + smoke (eventos anônimos antes do cadastro; sem identify sem leadId) | Verificado |
| ANL-23 | Unit `events.test.ts` + smoke PII grep 0 hits e chaves allowlist em `event_data` | Verificado |
| ANL-24 | Unit `admin/leads/[leadId]/page.test.tsx` + VAL-07 (busca por Distinct ID via API/UI; link abre lista de sessões) | Verificado com ressalva (2 sessões; busca manual) |
| ANL-25 | Unit `admin/leads/[leadId]/page.test.tsx` (sem dashboardUrl oculta link, mantém leadId copiável) | Unitário |
| ANL-26 | Unit `privacidade/page.test.tsx` + smoke curl `/privacidade` 200 com conteúdo (finalidade, sem cookies, código aleatório, 12/24 meses, direitos, contato) — texto ainda é rascunho para revisão do dono | Verificado (texto pendente de revisão) |
| ANL-27 | Unit `PageShell.test.tsx` + smoke landing (link "Privacidade" → `/privacidade`) | Verificado |
| ANL-28 | Unit + smoke consentimento (frase "Medimos sua navegação sem cookies…" e link "Política de privacidade" → `/privacidade`) | Verificado |
| ANL-29 | Unit + smoke Supabase local (`consent.text` persistido = `aviso_metodologico` + frase de medição) | Verificado |
| ANL-30 | `docker compose -f docker-compose.analytics.yml config -q` (T12) + uso no smoke local (Umami 3.5.1, `mem_limit: 400m`, Postgres próprio) | Verificado |
| ANL-31/32 | Revisão do runbook (T24) e uso local das seções 2, 4 e 8; SQL de retenção/exclusão não foi reexecutado no T27 (validado na T24 contra a 3.5.1) | Revisão/T24 (não reexecutado) |
| ANL-33 | `.env.example` com as seis variáveis vazias (gate/revisão; `.env.local` não commitado) | Verificado por revisão |
| ANL-34 | Unit + smoke `document.cookie` vazio em todos os checkpoints | Verificado |
| ANL-35 | Unit `csp.test.ts` + smoke headers: com variáveis a origem aparece em `script-src` e `connect-src` (2 ocorrências); sem variáveis CSP não cita `localhost:3010` | Verificado |
| ANL-36 | Gate completo sem variáveis + VAL-02 (0 script, 0 rede) | Verificado |
| ANL-37 | Revisão da árvore de rotas do build: nenhuma rota HTTP nova de analytics; coleta do navegador vai ao domínio do Umami e a do servidor é saída | Verificado por revisão |
| ANL-38 | Unit `config.test.ts` (URL malformada desliga sem lançar) | Unitário |

**Verificações extras:** `/privacidade` 200 e conteúdo; link "Privacidade" no rodapé; CSP com/sem variáveis; consentimento persistido no Supabase local — `evidence/val-ac-extras.txt`.

---

## Pendências e bloqueios honestos

- **Defeitos de smoke (ação do coordenador/dono):** (1) `User-Agent: DiagnosServer/1.0` x filtro de bots do Umami 3.5.1 (eventos do servidor não gravam no compose padrão); (2) guarda `before-send` não normaliza URL absoluta (`/admin` e `/r/*` gravados no Umami). Ambos precisam de correção em código/spec/compose e nova rodada de smoke; o T27 não corrigiu.
- **Credenciais externas ausentes:** worker real (LLM/Exa/Resend), PDF/e-mail reais e `report_generated`/`report_email_sent` pelo pipeline real não foram executados; cobertos por testes unitários + `analysis-service` com stubs e emissor real. O teste de worker temporário foi removido e não foi commitado.
- **Aprovações do dono antes de `main`** (`execution-plan.md` §3): provisionar Umami + Postgres no Coolify com o runbook e definir domínio; definir as seis variáveis como build+runtime e redeploy; revisar o texto de `/privacidade` e a frase de consentimento e definir `PRIVACY_CONTACT_EMAIL`; criar contas dos gerentes e trocar a senha inicial `admin`/`umami`; agendar a Scheduled Task mensal de retenção por comando depois de conferir o SQL contra o schema da versão instalada. O Umami local foi criado com a senha padrão (ambiente de teste).
- **Sem migration nova:** a feature não altera o Supabase (só leituras/escritas de share token local para o teste do portal).
- **Ambiente local:** `.env.local` restaurado ao estado original (ignorado pelo git); `npm run dev` encerrado ao final; o container Umami local foi recriado com `APP_SECRET` local de teste e override temporário `DISABLE_BOT_CHECK=true` (o override não está no repositório). Ao final do T27/T28 o Umami local foi restaurado ao compose do repositório (sem override) e deixado rodando, salvo indicação em contrário no relatório.

## Saída do `validate_state.py` (T28)

Executado em 2026-12-21; saída completa em `evidence/validate-state.txt`:

- `python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py` → exit 1: 9 erros em features legadas (placeholders `[PASS | FAIL]` ou `validation.md` ausente em `admin-revisao-perfil`, `concorrentes-modelo-negocio`, `formulario-perfil-negocio`, `landing-redesign`, `leadgen-formulario`, `localizacao-formulario`, `modelos-por-etapa`, `perfil-negocio`, `pesquisa-mercado-cliente`); `analytics-funil` não é selecionada no modo cruzado porque ainda tem critérios `[ ]` no `tasks.md`.
- `python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py analytics-funil` → exit 1: `ERROR analytics-funil: no validation.md - Execute is not done until the Verifier writes it (author != verifier)`. O T27/T28 não criou `validation.md` (relatório do Verifier independente) porque o Verifier não rodou e o smoke tem defeitos/bloqueios; o `verification.md` deste T27 é o relatório de evidências do tester. O critério "validate_state.py passa depois do Verifier" da T28 permanece `[ ]`.
