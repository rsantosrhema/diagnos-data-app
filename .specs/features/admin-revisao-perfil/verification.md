# Revisão do perfil pelo gerente — Verification Report

**Verdict**: PASS — 33/33 requisitos com teste; fluxo real (gerar → ler → confirmar → worker → PDF/e-mail) executado 3×; 0 defeitos nesta spec.
**Verifier**: independente · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

Gate: typecheck 0 · lint 0 · test 1874 passed / 5 skipped / 0 failed · build 0 (ver `formulario-perfil-negocio/verification.md` §1).

## 1. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 "Gerar relatório" navega sem chamar `reprocess` | REV-01 | `src/app/admin/page.test.tsx:74,89`; `admin/leads/[leadId]/page.test.tsx:172,187` | PASS |
| 2 `profile:null` → `generate` uma vez + spinner | REV-02 | `admin/leads/[leadId]/perfil/page.test.tsx:122` | PASS |
| 3 perfil existente não chama `generate` | REV-03 | `perfil/page.test.tsx:144` | PASS |
| 4 entradas, fontes, identidade, alertas, campos | REV-04 | `perfil/page.test.tsx:144` (conf 88 %, alerta UF, CNPJ formatado, razão social, CNAE) | PASS |
| 5 "Regerar perfil" confirma e envia `regenerate:true` | REV-05 | `perfil/page.test.tsx:161` | PASS |
| 6 `POST generate`: chave interna 401, gerente 401, `.strict()` 400, mapeia erro | REV-06 | `api/admin/business-profile/generate/route.test.ts:82-143` | PASS |
| 7 `GET [leadId]`: auth, UUID, `{profile}` | REV-07 | `api/admin/business-profile/[leadId]/route.test.ts:86-127` | PASS |
| 8 editor edita todos os campos, add/remove | REV-08 | `components/admin/BusinessProfileEditor.test.tsx:49,90` | PASS (add/remove exercitado só em `o_que_vende`) |
| 9 valida com `businessProfileSchema` ao lado do campo | REV-09 | `BusinessProfileEditor.test.tsx:77,134` | PASS |
| 10 salvar → `PUT` proxy com `{perfil}` | REV-10 | `lib/api/business-profile-client.test.ts:79`; `perfil/page.test.tsx:325` | PASS |
| 11 `PUT` valida `{perfil}` `.strict()` e chama `saveEdits` | REV-11 | `[leadId]/route.test.ts:153-198`; `schemas/business-profile-admin.test.ts` | PASS |
| 12 `saveEdits` grava editado + autoria da sessão | REV-12 | `service/business-profile-service.test.ts:528` | PASS |
| 13 em `gerando` → 409 | REV-13 | `business-profile-service.test.ts:545` | PASS |
| 14 sem perfil → 404 | REV-14 | `business-profile-service.test.ts:555` | PASS |
| 15 legado/falha: editor vazio com modelo do segmento; aceita primeiro perfil | REV-15 | `BusinessProfileEditor.test.tsx:103,110`; `business-profile-service.test.ts:563,576` | PASS |
| 16 "Confirmar e gerar" envia `{leadId, perfil}` | REV-16 | `perfil/page.test.tsx:178`; `business-profile-client.test.ts:126`; `confirm/route.test.ts:116` | PASS |
| 17 `confirm` grava edição, confirma, região, log, `generateReport` | REV-17 | `business-profile-service.test.ts:595,605,622,666`; `confirm/route.test.ts:171,206` | PASS |
| 18 `semPerfil:true` | REV-18 | `business-profile-service.test.ts:649`; `confirm/route.test.ts:192` | PASS |
| 19 `perfil`+`semPerfil` / nenhum → 400 | REV-19 | `confirm/route.test.ts:135,222`; `schemas/business-profile-admin.test.ts:85,95,104`; `service:681` | PASS |
| 20 enfileirou → `dispatchWorker` e `{ok,queued}` | REV-20 | `confirm/route.test.ts:148`; `http/dispatch-worker.test.ts:39-77`; `service:703,720,741` | PASS |
| 21 `generateReport` 409 sem perfil confirmado (também via `reprocess`) | REV-21 | `service/admin-service.test.ts:441,456,478,492`; `api/admin/analysis/reprocess/route.test.ts:126` | PASS |
| 22 após confirmar, navega ao detalhe + toast | REV-22 | `perfil/page.test.tsx:178` (push `…?enfileirado=1`); `admin/leads/[leadId]/page.test.tsx:199` (toast "Relatório enfileirado — atualizando automaticamente") | PASS |
| 23 409 → toast e permanece | REV-23 | `perfil/page.test.tsx:196` | PASS |
| 24 rótulos `perfil`, `perfil_falha`, `perfil_confirmado` | REV-24 | `src/app/admin/components.test.tsx:43,53,68` | PASS |
| 25 rate limit 10/10/60 por minuto → 429 | REV-25 | `src/middleware.test.ts:101`; `api/admin-proxy/business-profile/**/route.test.ts` | PASS |
| 26 erro inesperado → 500 `{error:"Erro interno"}` | REV-26 | `generate/route.test.ts:158`, `[leadId]/route.test.ts:140`, `confirm/route.test.ts:238`, `inputs/route.test.ts:148` | PASS |
| Edges (sem diagnóstico, 409 → GET após 5 s, aviso ao regerar, editar confirmado volta a `gerado`) | REV-27 | `perfil/page.test.tsx:275,247,161`; `business-profile-service.test.ts:576` | PASS |
| 28 bloco "Site e CNPJ do lead", CNPJ só BR | REV-28 | `perfil/page.test.tsx:339,352` | PASS |
| 29 `PUT …/inputs` valida e rota exige auth | REV-29 | `business-profile-client.test.ts:92,109`; `[leadId]/inputs/route.test.ts:66-128`; `perfil/page.test.tsx:366`; proxy `inputs/route.test.ts:30,39` | PASS |
| 30 `updateInputs` grava normalizado + autoria | REV-30 | `business-profile-service.test.ts:763,814`; `dto/business-profile.test.ts:152` | PASS |
| 31 não-BR com CNPJ → 400; `gerando` → 409 | REV-31 | `business-profile-service.test.ts:786,804,829` | PASS |
| 32 "Site e CNPJ atualizados" + regerar | REV-32 | `perfil/page.test.tsx:382,406` | PASS |
| 33 legado com site/CNPJ segue caminho normal | REV-33 | `business-profile-service.test.ts:838` | PASS |

## 2. Sensor de discriminação

| Mutante | Resultado |
| --- | --- |
| `admin-service.ts`: `profile.status !== "confirmado"` → só `!profile` (aceita `gerado`) (REV-21) | **KILLED** — 2 falhas (`perfil gerado`, `perfil falha`) |
| `middleware.ts`: prefixo genérico `business-profile` antes de `generate`/`confirm` (REV-25) | **KILLED** — `limita generate a 10 por minuto`, `dá contadores próprios` |
| `business-profile-service.ts`: `saveEdited({ managerId: null })` (autoria da sessão, REV-12) | **KILLED** — `grava a autoria da sessão…` |

(Uma 1ª tentativa de REV-12 mutou `editado_por` só no DTO devolvido, que o DTO não expõe → mutante equivalente, descartado.)

## 3. Smoke (execução real, banco local; detalhes em `perfil-negocio/evidence/smoke-real.md`)

- Fluxo via proxies `/api/admin-proxy/business-profile/{generate,GET,confirm}` com Bearer de um gerente real do Supabase local (usuário `smoke-verifier@local.test` criado só para o teste, na allowlist por env do processo) — rotas devolveram 200 em todos os casos; `confirm` enfileirou e disparou o worker (`dispatchWorker`).
- Log da fila mostra `perfil`, `enqueued`, `perfil_confirmado`, `started`, … `completed` (REV-24/20).
- Não exercitados no smoke (só testes unitários): editor na UI, rate limit 429 do 11º clique, fluxo de lead legado. O smoke não usou navegador.
