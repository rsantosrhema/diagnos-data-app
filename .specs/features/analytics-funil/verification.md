# Verificação — Monitor de Funil e Jornada (Umami) — T27

**Data:** 2026-12-21 (rodada T27 original + reverificação pós-fix `fcdf95a` em 2026-12-21)
**Branch:** `feat/analytics-funil` (T27 original sobre `d26d140`; reverificação sobre `fcdf95a`)
**Ambiente:** worktree local `~/orca/workspaces/diagnos-data-app/analytics-funil`; Supabase local (Docker) em `http://127.0.0.1:54321`; Umami 3.5.1 local em `http://localhost:3010` (site `Diagnos Data`, ID `06c75322-67c0-4c25-9760-cf2453266cf1`, agora pelo compose do repositório com `DISABLE_BOT_CHECK=true`); `npm run dev` em `http://localhost:3000`; Chrome headless via CDP (sem Playwright/Puppeteer, sem dependência nova).
**Credenciais externas:** `LLM_*`, `EXA_API_KEY` e `RESEND_*` são dummies (não há credenciais reais neste ambiente). O worker real (rota `/api/analysis-worker` com pesquisador/analista/redator/juiz/Arsenal + PDF + Resend) não foi executado; o `analysis-service` foi exercitado com provedores externos substituídos por stubs e os repositórios/emissor reais (detalhe em VAL-03/VAL-04).

## Resumo dos VALs

| VAL | Resultado | Resumo |
| --- | --- | --- |
| VAL-01 | **Parcial** | Pós-fix `fcdf95a`, no **compose padrão** (sem override): funil de 16 etapas com contagem 1 por etapa no lead do percurso (`be90d78b-ffca-49e2-9179-39a04f163b43`), dashboard mostrando só `/` e `/diagnostico`. Worker/PDF/e-mail reais seguem bloqueados por credenciais LLM/Exa/Resend dummy (worker com stubs gravou `report_generated` e `report_email_sent`). |
| VAL-02 | **Passou** | Sem as seis variáveis: HTML de `/` sem script/guarda do Umami, CSP sem a origem, percurso completo no navegador sem nenhuma requisição ao Umami, cadastro/envio 201, banco do Umami inalterado. (Rodada T27 original; não alterado por `fcdf95a`.) |
| VAL-03 | **Parcial** | Umami parado: cadastro 201, envio 201 e portal 200 sem erro novo (só aviso genérico `[analytics] envio falhou`); worker passou com provedores externos stubados. Worker real bloqueado por credenciais dummy. (Rodada T27 original; não alterado por `fcdf95a`.) |
| VAL-04 | **Passou com fallback** | Pós-fix `fcdf95a`, no compose padrão: o `leadId` aparece como Distinct ID e os eventos do navegador e do servidor são gravados; continuam em **duas sessões** com o mesmo `leadId` (fallback da spec registrado). O `User-Agent: DiagnosServer/1.0` passou a ser aceito porque o compose define `DISABLE_BOT_CHECK=true` no Umami. |
| VAL-05 | **Passou** | Pós-fix `fcdf95a`: `document.cookie` vazio em todos os checkpoints, zero PII no banco do Umami, **nenhuma** requisição de pageview/evento do tracker para `/admin`, `/api` ou `/r/*` e **nenhuma** linha com `url_path` `/admin`, `/api` ou `/r/...` no banco. A guarda `before-send` normaliza URL absoluta e relativa (14 testes unitários). |
| VAL-06 | **Passou** | `docker stats --no-stream` do container `analytics-funil-umami-1`: 126.7–127.7 MiB / 400 MiB (31.7–31.9%), abaixo de ~400 MB; gatilho de rever a ferramenta não acionado. (Rodada T27 original.) |
| VAL-07 | **Passou com ressalva** | Reconfirmado pós-fix: a busca por `leadId` (`?search=<leadId>`, que filtra `distinct_id ilike`) encontra as 2 sessões do lead na API e na UI (3 registros → 2 ao buscar; termo inexistente → 0). A premissa da ANL-24 se confirma com ressalvas: o link abre a lista de sessões, o `leadId` é copiado da ficha e colado na busca (não vem pré-preenchido) e retorna 2 sessões (navegador + servidor), não uma só. |

## Histórico: achados do T27 corrigidos em `fcdf95a` e reverificados

O T27 original encontrou dois defeitos reais; o coordenador aplicou o fix crítico `fcdf95a` (lane A) e esta rodada reverificou ambos no compose padrão, sem override local. As evidências antigas foram mantidas.

1. **Eventos do servidor descartados pelo filtro de bots do Umami 3.5.1 (`User-Agent: DiagnosServer/1.0`).** No T27, o compose padrão não tinha `DISABLE_BOT_CHECK`; o filtro casava `server` no User-Agent, respondia `200 {"beep":"boop"}` sem gravar e nenhum evento do servidor chegava ao banco (evidência histórica: `evidence/val-04-bot-filter.txt`). **Corrigido em `fcdf95a`:** `docker-compose.analytics.yml` define `DISABLE_BOT_CHECK: "true"` no serviço `umami` e `docs/runbooks/analytics-umami.md` documenta a variável (local, Coolify e ordem de ligação). **Reverificado:** container local com `DISABLE_BOT_CHECK=true`, `compose config -q` exit 0; cadastro + envio + worker stub + portal gravaram `lead_created`, `screener_submitted`, `report_generated`, `report_email_sent` e `report_opened` no compose padrão (`evidence/val-04-fix.txt`, `evidence/val-04-fix-db` dentro dele).
2. **Guarda `before-send` não bloqueava `/admin` nem `/r/*` no tracker real.** No T27, `src/lib/analytics/before-send.ts` testava `url.indexOf("/admin") === 0` etc. e o tracker 3.5.1 enviava `payload.url` absoluto (`http://localhost:3000/admin`); pageviews de `/admin` e `/r/*` eram gravadas (evidência histórica: `evidence/val-05-before-send-guard.txt`). **Corrigido em `fcdf95a`:** a guarda extrai `new URL(url, "http://localhost").pathname` antes de comparar; `before-send.test.ts` foi de 12 para 14 testes (URLs absolutas internas bloqueadas e absolutas públicas mantidas). **Reverificado no navegador real:** `/admin`, `/r/<token válido>`, `/r/<token inválido>` e `/api/*` não geraram nenhuma requisição ao Umami; 0 linhas com `url_path` interno no banco (`evidence/val-05-fix.txt`).

Nenhum código foi alterado pelo tester nesta rodada; só `verification.md`, `tasks.md` (T27) e `evidence/`.

---

## Gate

**Rodada T27 original** (`evidence/gate.txt`): `npm run typecheck && npm run lint && npm run test && npm run build` — todos exit 0; `Test Files 155 passed | 3 skipped (158)`, `Tests 2269 passed | 5 skipped (2274)`, build `✓ Compiled successfully`.

**Rerodada pós-fix `fcdf95a`** (`evidence/gate-rerun.txt`):

| Comando | Resultado literal | Exit |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` sem erros | 0 |
| `npm run lint` | `✔ No ESLint warnings or errors` | 0 |
| `npm run test` | `Test Files 155 passed \| 3 skipped (158)` / `Tests 2271 passed \| 5 skipped (2276)` | 0 |
| `npm run build` | `✓ Compiled successfully`; 30 páginas geradas; rotas listadas sem rota pública nova de analytics | 0 |

---

## VAL-01 — Funil de 16 etapas no Umami

**O que foi feito (T27 original):** percurso real no Chrome headless (UA normal de Chrome + `Emulation.setFocusEmulationEnabled`) contra `npm run dev`: landing `/` preenchida, CTA, foco no formulário, submit (POST `/api/public-proxy/leads` → 201), wizard completo (info + 10 dimensões + comercial + consentimento), consentimento marcado e envio (POST `/api/public-proxy/screener` → 201). Lead original: `1c640420-d8d8-42b1-8e4a-53a8479f2c8a`; portal `/r/<token>` com token de share local; worker com `createAnalysisService` real + repositórios locais + orquestrador/PDF/e-mail stubados. Nessa rodada o Umami precisou de override local `DISABLE_BOT_CHECK=true` (defeito 1, ver histórico).

**Reverificação pós-fix `fcdf95a` (compose padrão, sem override):** novo percurso completo no Chrome headless (agora Chrome 159), lead `be90d78b-ffca-49e2-9179-39a04f163b43`; POST `/api/public-proxy/leads` → 201 e `/api/public-proxy/screener` → 201; sem nenhum aviso `[analytics]` no dev server. Contagens no banco e na dashboard:

| # | Etapa | Evento | Contagem (lead `be90d78b…`) |
| --- | --- | --- | --- |
| 1 | Landing | pageview `/` | 1 |
| 2 | Cadastro | `lead_created` (`/_server/lead_created`) | 1 |
| 3–15 | Wizard | `wizard_step_viewed` para `info`, `d01`…`d10`, `commercial`, `consent` (índices 0–12) | 1 cada (13) |
| 16 | Envio | `screener_submitted` (`/_server/screener_submitted`) | 1 |

Eventos auxiliares do mesmo lead: `landing_cta_click=1`, `lead_form_started=1`, `wizard_step_completed=12` (consent não avança), pageview `/diagnostico=1`. Pós-envio: `report_generated=1`, `report_email_sent=1` (worker com provedores externos stubados) e `report_opened=2` (visita do navegador ao portal válido; o `StrictMode` do `next dev` dispara o efeito duas vezes). A dashboard do Umami não tem relatório de funil nativo; as contagens aparecem em Events/Overview/Sessions e o Overview pós-fix lista só `/` e `/diagnostico` nas páginas (nenhum `/admin` ou `/r/...`). A tabela geral tem 3 pageviews `/` porque os probes da guarda carregaram `/` anonimamente além do pageview do percurso (detalhe em `evidence/val-01-fix.txt`).

**Evidências:** `evidence/val-01-fix.txt`, `evidence/val-01-fix-umami-events.png`, `evidence/val-01-fix-umami-website.png`, `evidence/val-01-fix-umami-sessions.png`, `evidence/val-01-fix-umami-sessions-search.png`; rodada original: `evidence/val-01-funnel.txt`, `evidence/val-01-dashboard.txt`, `evidence/val-01-umami-*.png`, `evidence/val-01-landing.png`, `evidence/val-01-consent.png`, `evidence/val-01-success.png`.

**Pendências/bloqueios:** (1) worker/PDF/e-mail reais dependem de credenciais LLM/Exa/Resend ausentes; a parte de PDF/Resend real não foi percorrida (só `analysis-service` + stubs); (2) o `report_opened` duplicado em dev é observação do StrictMode, não verificado em build de produção.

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

## VAL-04 — Distinct ID e junção navegador/servidor (reverificado pós-fix)

**O que foi feito:** no compose padrão (sem override; `DISABLE_BOT_CHECK=true` no `docker-compose.analytics.yml`), percurso completo do VAL-01 + worker stub + portal com token válido; inspeção do banco (`session`, `session_link`, `session_data`, `website_event`) e da API autenticada. O banco local do Umami foi truncado antes desta rodada para a reverificação nascer limpa; as linhas antigas da rodada T27 continuam nas evidências antigas.

**Resultado:**
- O `leadId` `be90d78b-ffca-49e2-9179-39a04f163b43` aparece como Distinct ID nas duas sessões do lead.
- **Eventos do servidor gravados no compose padrão** (sem override): `lead_created`, `screener_submitted`, `report_generated`, `report_email_sent` e `report_opened` (6 eventos na sessão do servidor: `report_opened` 2x pelo StrictMode do dev). `event_data` de `lead_created` = `{pais: BR}` e de `screener_submitted` = `{faixa: Emergente}`.
- **Continua em duas sessões (fallback da spec):** sessão do navegador `359dee31-5068-5784-9bc5-4c9f743c98bc` (chrome/Mac OS; pageviews e eventos do navegador, com `id=leadId` após o `identify`) e sessão do servidor `15f5eb25-9b54-552b-88ee-622dce65c55c` (sem browser/os; os 6 eventos do servidor). `session_link` tem 1 linha (sessão do navegador); `session_data` está vazio. Há ainda uma sessão anônima `3934df15-8401-5f6b-9584-6c0c1f14915e` (1 pageview `/` do probe da guarda, sem leadId).
- `User-Agent: DiagnosServer/1.0` (`src/lib/analytics/server.ts:75`) agora é aceito porque o Umami roda com `DISABLE_BOT_CHECK=true` (env conferida no container e no compose do repositório; sem override local).
- Aplica-se o **fallback da spec**: eventos separados por `leadId`, consultáveis pelo Distinct ID na lista de sessões (VAL-07). A causa provável é o evento do servidor chegar antes do `identify` do navegador e o Umami separar sessões por IP+User-Agent.
- O worker real com LLM/Exa/Resend reais não rodou (credenciais dummy); `report_generated`/`report_email_sent` foram emitidos pelo `analysis-service` real com orquestrador/PDF/e-mail stubados.

**Evidências:** `evidence/val-04-fix.txt` (inclui saída do container/compose, log, banco e API), `evidence/val-01-fix.txt`; histórico do defeito no T27: `evidence/val-04-bot-filter.txt`, `evidence/val-04-sessions.txt`.

**Pendências/bloqueios:** junção em sessão única não ocorre (fallback registrado); worker/PDF/e-mail reais bloqueados por credenciais externas.

## VAL-05 — Cookies, rotas internas e dados pessoais (reverificado pós-fix)

**O que foi feito:** no compose padrão pós-fix, banco do Umami truncado antes da rodada; navegação real no Chrome headless (CDP) para `/admin`, `/r/<token válido>`, `/r/<token inválido>` e `/api/public-proxy/localidades`, capturando toda requisição do navegador ao domínio do Umami; chamada direta da guarda no navegador com URLs absolutas e relativas; opt-out; checkpoints de `document.cookie`; consulta SQL de `url_path` internos; `pg_dump --data-only` do Umami procurando os dados pessoais do novo percurso; inspeção de `event_data`/`session_data`.

**Resultado:**
- **Guarda `before-send` no navegador real:** retorna `false` para URLs absolutas `http://localhost:3000/admin`, `http://localhost:3000/admin/leads/123`, `http://localhost:3000/api/leads`, `http://localhost:3000/r/smoke-fix-portal-…` e `https://diagnosdata.rhemadata.com/r/token-secreto`; mantém o payload para `/`, `/diagnostico`, `/privacidade`; `false` para relativas `/admin`, `/api/x`, `/r/x`; opt-out continua bloqueando (retorna `false` e clique no CTA não gera POST).
- **Navegação real:** `/admin` (hasGuard=true, hasUmami=true), `/r/<token válido>` (hasGuard=true, hasUmami=true), `/r/<token inválido>` (hasUmami=true) e `/api/public-proxy/localidades` (hasUmami=false). O único POST do navegador ao Umami na execução da guarda foi o pageview de controle de `/` (status 200); **nenhum** POST para `/admin`, `/r/*` ou `/api/*` (`postsToInternalUrls: []`).
- **Banco do Umami:** `SELECT ... WHERE url_path LIKE '/admin%' OR url_path LIKE '/api%' OR url_path LIKE '/r/%'` → **0 rows**. `report_opened=2` é evento legítimo do servidor (`/_server/report_opened`) da visita ao portal válido (StrictMode do dev dispara 2x); token inválido devolveu 404 e não gerou evento.
- **Cookies:** `document.cookie` vazio em todos os checkpoints do flow-fix (landing, antes do submit, info, consentimento, sucesso, fim) e da guarda (`/admin`, `/r/<válido>`, `/r/<inválido>`).
- **PII:** 0 ocorrências dos dados pessoais do novo percurso no dump do Umami (incluindo 0 e-mails); `event_data` só contém as chaves da allowlist (`pais`, `faixa`, `step`, `index`, `durationMs`); `session_data` vazio.
- **Rede do navegador (percurso):** apenas `GET /script.js` e `POST/OPTIONS /api/send` no domínio do Umami.

**Evidências:** `evidence/val-05-fix.txt` (inclui `cdp-guard-abs.json`, navegação, SQL, PII e log), `evidence/val-01-fix.txt`; histórico do defeito no T27: `evidence/val-05-before-send-guard.txt`, `evidence/val-05-cookies.txt`, `evidence/val-05-rede-umami.txt`, `evidence/val-05-eventos.sql.txt`.

**Pendências/bloqueios:** nenhum para VAL-05/ANL-03; observação: `report_opened` duplicado em dev é efeito do StrictMode (não verificado em produção).

## VAL-06 — RAM do container do Umami

`docker stats --no-stream analytics-funil-umami-1`: **126.7 MiB / 400 MiB (31.67%)** na primeira medição e **127.7 MiB / 400 MiB (31.93%)** na segunda, com o container em execução e após receber os eventos do smoke. Abaixo de ~400 MB; o gatilho de rever a ferramenta (Q7/ADR-013) não foi acionado. Evidência: `evidence/val-06-docker-stats.txt`.

## VAL-07 — Busca do leadId no dashboard/sessões

**O que foi feito:** login autenticado na API do Umami (`POST /api/auth/login` com admin/umami local) e consulta a `GET /api/websites/<id>/sessions?search=<leadId>`; detalhe das duas sessões; consulta SQL no banco local; inspeção da página `/websites/<id>/sessions` no Chrome headless (input `type=search`, `aria-label="Search"`).

**Resultado (T27):** `?search=1c640420-…` retornou `count=2` (navegador + servidor); `?search=zzzznotfound` retornou `count=0`; o detalhe de cada sessão traz `distinctId`/`distinctIds` iguais ao `leadId`.

**Reconfirmação pós-fix `fcdf95a`:** para o novo lead `be90d78b-…`, `?search=be90d78b-…` retornou `count=2` (sessão do servidor com 6 eventos e do navegador com 27 eventos) e `?search=zzzznotfound` retornou `count=0`; na UI, a lista de sessões mostrou 3 registros (incluindo a sessão anônima do probe) e, com o `leadId` na busca, 2 registros — a busca filtra por Distinct ID. O detalhe da sessão do servidor mostra `distinctId = be90d78b-…`.

A premissa da ANL-24 se confirma com ressalvas: o link `UMAMI_DASHBOARD_URL` abre a lista de sessões do site, o gerente copia o `leadId` da ficha e cola na busca (o link não pré-preenche a busca) e encontra as sessões pelo Distinct ID — porém são 2 sessões por lead (navegador + servidor), não uma linha única.

**Evidências:** `evidence/val-07-busca.txt`, `evidence/val-07-busca-fix.txt`, `evidence/val-01-umami-sessions.png`, `evidence/val-01-umami-sessions-search.png`, `evidence/val-01-fix-umami-sessions.png`, `evidence/val-01-fix-umami-sessions-search.png`.

---

## Cobertura dos ACs (ANL-01 a ANL-38)

Além do smoke, a suíte completa passou (2271 testes pós-fix; 155 arquivos; 2269 na rodada T27) incluindo `src/lib/analytics/{config,events,before-send,client,server,csp}.test.ts`, `src/components/analytics/{AnalyticsScript,LeadIdentity}.test.tsx`, `src/app/{page,layout}.test.tsx`, `src/app/diagnostico/page.test.tsx`, `src/app/privacidade/page.test.tsx`, `src/app/components/PageShell.test.tsx`, `src/app/admin/leads/[leadId]/page.test.tsx`, `src/lib/service/{lead,screen,analysis,portal}-service.test.ts`. A tabela abaixo separa o que foi exercitado no smoke do que ficou só em teste unitário/revisão.

| AC | Verificação | Status |
| --- | --- | --- |
| ANL-01 | Unit `AnalyticsScript.test.tsx` + smoke landing (script `http://localhost:3010/script.js` com `data-website-id`, `data-domains=localhost`, `data-exclude-search=true`, `data-do-not-track=true`, `data-before-send=diagnosAnalyticsBeforeSend`) | Verificado |
| ANL-02 | Unit + VAL-02 (sem script, `track()` no-op) | Verificado |
| ANL-03 | Unit `before-send.test.ts` (14 testes, inclui URL absoluta e relativa) + smoke pós-fix no navegador real: guarda retorna `false` para `/admin`, `/api`, `/r/*` (absolutas e relativas); nenhuma requisição ao Umami e 0 linhas de `url_path` interno no banco | Verificado pós-fix |
| ANL-04 | Unit + smoke guarda (opt-out retorna false; clique no CTA bloqueado) | Verificado |
| ANL-05 | Unit + smoke (pageview `/`, `landing_cta_click=1`, `lead_form_started=1`) | Verificado |
| ANL-06 | Unit `page.test.tsx` (`lead_form_error` 400/409 sem dados) | Unitário (não exercitado no smoke) |
| ANL-07 | Unit + smoke (13 `wizard_step_viewed` com `step`/`index` 0–12) | Verificado |
| ANL-08 | Unit + smoke (12 `wizard_step_completed` com `durationMs` inteiro) | Verificado |
| ANL-09 | Unit `diagnostico/page.test.tsx` (`wizard_draft_resumed` uma vez) | Unitário |
| ANL-10 | Unit `diagnostico/page.test.tsx` (`wizard_submit_error` com status) | Unitário |
| ANL-11 | Unit `lead-service.test.ts` + smoke pós-fix no compose padrão: `lead_created` gravado com Distinct ID = `leadId` (sem override) | Verificado pós-fix |
| ANL-12 | Unit `lead-service.test.ts` (reuso/409 não emite) | Unitário |
| ANL-13 | Unit `screen-service.test.ts` + smoke pós-fix no compose padrão: `screener_submitted` gravado com Distinct ID = `leadId` e `{faixa: Emergente}` | Verificado pós-fix |
| ANL-14 | Unit `screen-service.test.ts` (honeypot/409/validação não emitem) | Unitário |
| ANL-15 | Unit `analysis-service*.test.ts` + smoke pós-fix `analysis-service` com LLM/Exa/Resend stubados no compose padrão (`report_generated`, `report_email_sent` gravados); worker real/PDF/e-mail reais não rodaram (credenciais dummy) | Parcial (credenciais) |
| ANL-16 | Unit `portal-service.test.ts` + smoke pós-fix portal real com token local no compose padrão (200; `report_opened` gravado; token inválido 404 sem evento) | Verificado pós-fix |
| ANL-17 | Unit `server.test.ts` afirma `User-Agent: DiagnosServer/1.0`; smoke pós-fix: UA aceito pelo Umami 3.5.1 com `DISABLE_BOT_CHECK=true` do compose/runbook e eventos gravados no compose padrão | Verificado pós-fix |
| ANL-18 | Unit + smoke Umami desligado (fluxo conclui; aviso genérico `[analytics] envio falhou` sem `leadId`/payload) | Verificado |
| ANL-19 | Unit + VAL-02 (0 requisições ao Umami) | Verificado |
| ANL-20 | Unit `LeadIdentity.test.tsx` + smoke (`identify` enviado com `leadId`) | Verificado |
| ANL-21 | Unit + smoke (identify após cadastro antes do redirect) | Verificado |
| ANL-22 | Unit + smoke (eventos anônimos antes do cadastro; sem identify sem leadId) | Verificado |
| ANL-23 | Unit `events.test.ts` + smoke PII grep 0 hits e chaves allowlist em `event_data` (T27 e pós-fix) | Verificado |
| ANL-24 | Unit `admin/leads/[leadId]/page.test.tsx` + VAL-07 (busca por Distinct ID via API/UI; link abre lista de sessões) | Verificado com ressalva (2 sessões; busca manual) |
| ANL-25 | Unit `admin/leads/[leadId]/page.test.tsx` (sem dashboardUrl oculta link, mantém leadId copiável) | Unitário |
| ANL-26 | Unit `privacidade/page.test.tsx` + smoke curl `/privacidade` 200 com conteúdo (finalidade, sem cookies, código aleatório, 12/24 meses, direitos, contato) — texto ainda é rascunho para revisão do dono | Verificado (texto pendente de revisão) |
| ANL-27 | Unit `PageShell.test.tsx` + smoke landing (link "Privacidade" → `/privacidade`) | Verificado |
| ANL-28 | Unit + smoke consentimento (frase "Medimos sua navegação sem cookies…" e link "Política de privacidade" → `/privacidade`) | Verificado |
| ANL-29 | Unit + smoke Supabase local (`consent.text` persistido = `aviso_metodologico` + frase de medição) | Verificado |
| ANL-30 | `docker compose -f docker-compose.analytics.yml config -q` (exit 0) + uso no smoke local (Umami 3.5.1, `mem_limit: 400m`, `DISABLE_BOT_CHECK: "true"`, Postgres próprio) | Verificado |
| ANL-31/32 | Revisão do runbook (T24 + `fcdf95a`, que documenta `DISABLE_BOT_CHECK` em local/Coolify/ordem de ligação) e uso local das seções 2, 4 e 8; SQL de retenção/exclusão não foi reexecutado no T27 (validado na T24 contra a 3.5.1) | Revisão/T24 (não reexecutado) |
| ANL-33 | `.env.example` com as seis variáveis vazias (gate/revisão; `.env.local` não commitado) | Verificado por revisão |
| ANL-34 | Unit + smoke `document.cookie` vazio em todos os checkpoints (T27 e pós-fix) | Verificado |
| ANL-35 | Unit `csp.test.ts` + smoke headers: com variáveis a origem aparece em `script-src` e `connect-src` (2 ocorrências); sem variáveis CSP não cita `localhost:3010` | Verificado |
| ANL-36 | Gate completo sem variáveis + VAL-02 (0 script, 0 rede) | Verificado |
| ANL-37 | Revisão da árvore de rotas do build: nenhuma rota HTTP nova de analytics; coleta do navegador vai ao domínio do Umami e a do servidor é saída | Verificado por revisão |
| ANL-38 | Unit `config.test.ts` (URL malformada desliga sem lançar) | Unitário |

**Verificações extras:** `/privacidade` 200 e conteúdo; link "Privacidade" no rodapé; CSP com/sem variáveis; consentimento persistido no Supabase local — `evidence/val-ac-extras.txt`.

---

## Pendências e bloqueios honestos

- **Credenciais externas ausentes:** worker real (LLM/Exa/Resend), PDF/e-mail reais e `report_generated`/`report_email_sent` pelo pipeline real não foram executados; cobertos por testes unitários + `analysis-service` com stubs e emissor real (agora no compose padrão). O teste de worker temporário foi removido e não foi commitado.
- **Fallback de sessão:** o Umami continua separando os eventos do navegador e do servidor em duas sessões com o mesmo `leadId` (fallback da spec registrado; busca pelo Distinct ID encontra as duas).
- **Aprovações do dono antes de `main`** (`execution-plan.md` §3): provisionar Umami + Postgres no Coolify com o runbook (incluindo `DISABLE_BOT_CHECK=true`) e definir domínio; definir as seis variáveis como build+runtime e redeploy; revisar o texto de `/privacidade` e a frase de consentimento e definir `PRIVACY_CONTACT_EMAIL`; criar contas dos gerentes e trocar a senha inicial `admin`/`umami`; agendar a Scheduled Task mensal de retenção por comando depois de conferir o SQL contra o schema da versão instalada. O Umami local está com a senha padrão (ambiente de teste).
- **Sem migration nova:** a feature não altera o Supabase (só leituras/escritas de share token local para o teste do portal).
- **Ambiente local:** `.env.local` restaurado ao estado original (ignorado pelo git); `npm run dev` encerrado ao final; o Umami local roda pelo compose do repositório (com `DISABLE_BOT_CHECK=true` do fix `fcdf95a`, sem override local) e foi deixado rodando.

## Saída do `validate_state.py` (T28 — rodada T27 original)

Executado em 2026-12-21; saída completa em `evidence/validate-state.txt`:

- `python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py` → exit 1: 9 erros em features legadas (placeholders `[PASS | FAIL]` ou `validation.md` ausente em `admin-revisao-perfil`, `concorrentes-modelo-negocio`, `formulario-perfil-negocio`, `landing-redesign`, `leadgen-formulario`, `localizacao-formulario`, `modelos-por-etapa`, `perfil-negocio`, `pesquisa-mercado-cliente`); `analytics-funil` não é selecionada no modo cruzado porque ainda tem critérios `[ ]` no `tasks.md`.
- `python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py analytics-funil` → exit 1: `ERROR analytics-funil: no validation.md - Execute is not done until the Verifier writes it (author != verifier)`. O T27/T28 não criou `validation.md` (relatório do Verifier independente) porque o Verifier não rodou; o `verification.md` deste T27 é o relatório de evidências do tester. O critério "validate_state.py passa depois do Verifier" da T28 permanece `[ ]`.
