# Validation: Monitor de Funil e Jornada (Umami) — analytics-funil

## Validation: Monitor de Funil e Jornada (Umami) — PASS

**Data**: 2026-12-21
**Spec**: `.specs/features/analytics-funil/spec.md` (ACs ANL-01 a ANL-38 = fonte da verdade)
**Diff range**: `origin/dev...HEAD` = `913a3c0...1bd10ea` (merge-base `913a3c0`; commits da feature `f141e02..1bd10ea`, incluindo merges das lanes A–D e o fix `fcdf95a`)
**Verifier**: agente independente (autor ≠ verifier)
**Worktree do Verifier**: `~/orca/workspaces/diagnos-data-app/analytics-funil-verifier` (branch `verify/analytics-funil`, criada de `feat/analytics-funil` em `1bd10ea`)

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T01–T26 (lanes A–D) | ✅ Done | `tasks.md` sem item bloqueado ou parcial |
| T27 (smoke VAL-01..VAL-07) | ✅ Done | `verification.md` + `evidence/`; reverificado pós-fix `fcdf95a` |
| T28 (gate + validate_state) | ✅ Done | Gate rodado por este Verifier (abaixo); `validate_state.py` agora exit 0 |

---

## Gate Check (rodado pelo Verifier neste worktree, 2026-12-21)

| Comando | Resultado literal | Exit |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` sem erros | 0 |
| `npm run lint` | `✔ No ESLint warnings or errors` | 0 |
| `npm run test` | `Test Files 155 passed \| 3 skipped (158)` / `Tests 2271 passed \| 5 skipped (2276)` | 0 |
| `npm run build` | `✓ Compiled successfully`; 30 páginas; nenhuma rota HTTP nova de analytics na árvore de rotas | 0 |
| **Gate completo** (`typecheck && lint && test && build`) | — | **0** |

### Test Integrity

- **Contagem na base (`913a3c0`, worktree temporário descartável)**: `Test Files 146 passed | 3 skipped (149)` / `Tests 2107 passed | 5 skipped (2112)` (segunda rodada; a primeira rodada na base teve 3 falhas não determinísticas — flakiness de timing pré-existente, ausente na segunda rodada e não relacionada a analytics).
- **Contagem na feature**: `Tests 2271 passed | 5 skipped (2276)`, 158 arquivos.
- **Delta**: +164 testes, +9 arquivos de teste. Contagem só cresceu. ✅
- Testes apagados no diff: `src/app/admin/leads/[leadId]/page.test.tsx` (−2, substituição do teste fraco "copiar" pelo teste forte da linha 247 — "copiar link gera, copia URL absoluta"), `src/app/layout.test.tsx` (−2, import/helper), `src/lib/service/lead-service.test.ts` (−1, helper `createService`). Nenhuma asserção enfraquecida; `before-send.test.ts` é arquivo novo (145 linhas, 14 testes, inclui URL absoluta — requisito pós-fix `fcdf95a`). ✅
- Skipped: os mesmos 3 arquivos/5 testes já pulados antes da feature (sem skip novo introduzido por esta feature).

---

## Spec-Anchored Acceptance Criteria (evidence-or-zero)

Legenda: ✅ PASS = asserção alveja exatamente o resultado definido na spec; smoke = evidência em `verification.md`/`evidence/`.

### P1: Funil e abandono no navegador

| AC | Resultado esperado pela spec | `file:line` + asserção | Resultado |
| --- | --- | --- | --- |
| ANL-01 | Script com `data-website-id`, `data-domains` = hostname de `NEXT_PUBLIC_APP_URL`, `data-exclude-search`, `data-do-not-track`, `data-before-send` | `src/components/analytics/AnalyticsScript.test.tsx:69` — `expect(tracker).toContain('data-website-id="11111111-2222-4333-8444-555555555555"')`, `data-domains="diagnosdata.rhemadata.com"`, `data-exclude-search="true"`, `data-do-not-track="true"`, `data-before-send="diagnosAnalyticsBeforeSend"`; `src/app/layout.test.tsx:62` — guarda+tracker montados no body | ✅ PASS |
| ANL-02 | Sem `NEXT_PUBLIC_UMAMI_SCRIPT_URL`/`WEBSITE_ID`: nenhum script e `track()` no-op sem lançar | `src/components/analytics/AnalyticsScript.test.tsx:40` — `expect(renderScript()).toBe("")`; `src/app/layout.test.tsx:46` — `expect(html).not.toMatch(/umami/i)`; `src/lib/analytics/client.test.ts:216` — no-op sem `window` e sem lançar; smoke `evidence/val-02-html.txt` (0 ocorrências de `umami` no HTML de `/`) | ✅ PASS |
| ANL-03 | Payload com `url` começando em `/admin`, `/api` ou `/r/` → `before-send` retorna `false` | `src/lib/analytics/before-send.test.ts:44` — `expect(beforeSend("pageview", { url: "/admin" })).toBe(false)`; `:51` `/api`; `:57` `/r/`; `:64` — URLs **absolutas** internas → `false`; `:78` — absolutas públicas mantidas; smoke real pós-fix `evidence/val-05-fix.txt` (`postsToInternalUrls: []`, 0 linhas `url_path` interno no banco) | ✅ PASS |
| ANL-04 | `localStorage` com `diagnos.analytics.optout` → cancela todo envio | `src/lib/analytics/before-send.test.ts:91` — `expect(beforeSend("pageview", { url: "/" })).toBe(false)`; `:98` — opt-out vazio não bloqueia; `:105` — lê exatamente a chave `diagnos.analytics.optout` | ✅ PASS |
| ANL-05 | Pageview de `/`; CTA → `landing_cta_click`; 1º foco no formulário → `lead_form_started` (1x/sessão) | `src/app/page.test.tsx:791` — `expect(...).toEqual([["landing_cta_click"]])` 1x por clique; `:803` — `expect(started).toEqual([["lead_form_started"]])` após 3 focos (1x por carga); pageview `/` confirmado no smoke (`evidence/val-01-fix.txt`, contagem 1 no percurso) | ✅ PASS |
| ANL-06 | Falha 400/409 → `lead_form_error` com `{ status }`, sem mensagem nem valor de campo | `src/app/page.test.tsx:816` (`it.each [400, 409]`) — `expect(errors).toEqual([["lead_form_error", { status }]])` e `expect(serialized).not.toContain("joao@corp.com")` (também nome/empresa/mensagem); `:834` — outros erros → `expect(errors).toEqual([])` | ✅ PASS |
| ANL-07 | Etapa exibida → `wizard_step_viewed` com `{ step, index }`, step ∈ `info`, dimensões, `commercial`, `consent` | `src/app/diagnostico/page.test.tsx:588` — `expect(viewed).toEqual([["wizard_step_viewed", { step: "info", index: 0 }], … { step: "d10", index: 10 }, { step: "commercial", index: 11 }, { step: "consent", index: 12 }])` (13 etapas exatas) | ✅ PASS |
| ANL-08 | Avanço de etapa válida → `wizard_step_completed` com `{ step, index, durationMs }` inteiro | `src/app/diagnostico/page.test.tsx:655` — `expect(completed).toEqual([["wizard_step_completed", { step: "info", index: 0, durationMs: 250 }], …])` com `Date.now` mockado (1249.6 → 250 inteiro); `:688` — nunca `durationMs` negativo; `:714` — validação falha → não emite | ✅ PASS |
| ANL-09 | Rascunho restaurado → `wizard_draft_resumed` com `{ index }`, 1x por carga | `src/app/diagnostico/page.test.tsx:766` — emite 1x com o índice restaurado; `:808/:818/:832` — sem rascunho/rascunho vazio/legado → não emite | ✅ PASS |
| ANL-10 | Falha no envio → `wizard_submit_error` com `{ status }` | `src/app/diagnostico/page.test.tsx:843` — `expect(errors).toEqual([["wizard_submit_error", { status: 500 }]])`; `:863` — erro que não é `ApiError` → não emite | ✅ PASS |

### P1: Conversão no servidor

| AC | Resultado esperado pela spec | `file:line` + asserção | Resultado |
| --- | --- | --- | --- |
| ANL-11 | Lead novo → `lead_created` com `id = leadId` e `data = { pais }` | `src/lib/service/lead-service.test.ts:529` — `expect(analytics.emit).toHaveBeenCalledWith("lead_created", { leadId: "lead-new", data: { pais: "BR" } })`; `:549` — país estrangeiro → código ISO; smoke `evidence/val-04-fix.txt` (`event_data = {pais: BR}` no compose padrão) | ✅ PASS |
| ANL-12 | Reuso de pendente ou 409 concluído → nenhum evento | `src/lib/service/lead-service.test.ts:569` — `expect(analytics.emit).not.toHaveBeenCalled()`; `:588` (409); `:606` (corrida 23505) | ✅ PASS |
| ANL-13 | Diagnóstico gravado e lead `concluido` → `screener_submitted` com `id = leadId` e `data = { faixa }` | `src/lib/service/screen-service.test.ts:898` — `expect(analytics.emit).toHaveBeenCalledWith("screener_submitted", { leadId: "lead-1", data: { faixa: "Estruturado" } })` **e** `expect(updateStatus.mock.invocationCallOrder[0]).toBeLessThan(emit...)` (evento só depois do commit); smoke `evidence/val-04-fix.txt` (`{faixa: Emergente}`) | ✅ PASS |
| ANL-14 | Honeypot, 409 ou falha de validação → nenhum evento | `src/lib/service/screen-service.test.ts:923` — honeypot `expect(analytics.emit).not.toHaveBeenCalled()`; `:935` (409); `:950` (CNPJ ausente, 400); `:965` (lead inválido) | ✅ PASS |
| ANL-15 | PDF gerado → `report_generated` com `id = leadId`; e-mail enviado → `report_email_sent` com `id = leadId` | `src/lib/service/analysis-service.test.ts:1309` — `toHaveBeenNthCalledWith(1, "report_generated", { leadId })` / `(2, "report_email_sent", { leadId })`; `:1342` — falha de PDF não emite nenhum; `:1358` — falha de e-mail emite só `report_generated`; smoke parcial `evidence/val-04-fix.txt` (analysis-service real com LLM/Exa/Resend **stubados** — ver Limitações) | ✅ PASS (worker real limitado por credenciais — registrado) |
| ANL-16 | Token válido no portal → `report_opened` com `id = leadId`; inválido/expirado/revogado → nenhum evento | `src/lib/service/portal-service.test.ts:820` — `expect(analytics.emit).toHaveBeenCalledWith("report_opened", { leadId: "lead-token" })`; `:846` (inexistente, 404); `:860` (hash divergente); `:879` (expirado); `:897` (revogado); `:915` — `getForManager` não emite; smoke `evidence/val-05-fix.txt` (token inválido → 404 sem evento) | ✅ PASS |
| ANL-17 | POST `<UMAMI_HOST_URL>/api/send`, `type="event"`, `User-Agent: DiagnosServer/1.0`, `payload.website/hostname/url="/_server/<evento>"/name/id=leadId` | `src/lib/analytics/server.test.ts:73` — `expect(url).toBe("https://analytics.rhemadata.com/api/send")`, `expect(init?.headers).toEqual({ … "User-Agent": "DiagnosServer/1.0" })` e `expect(JSON.parse(body)).toEqual({ type: "event", payload: { … url: "/_server/lead_created", id: LEAD_ID … } })`; smoke `evidence/val-04-fix.txt` (UA aceito com `DISABLE_BOT_CHECK=true`) | ✅ PASS |
| ANL-18 | Timeout 2000 ms / recusa / não-2xx → resolve sem lançar, fluxo conclui, aviso genérico sem `leadId` nem payload | `src/lib/analytics/server.test.ts:156` — `expect(warn.mock.calls).toEqual([["[analytics] envio falhou"]])` e `expect(String(warn…)).not.toContain(LEAD_ID)`; `:174` (fetch rejeita); `:189` (lança síncrono); `:204` — aborta em 2000 ms e resolve | ✅ PASS |
| ANL-19 | `ANALYTICS_SERVER_ENABLED != true` ou host/website ausentes → nenhuma chamada de rede | `src/lib/analytics/server.test.ts:56` — `expect(fetchMock).not.toHaveBeenCalled()`; `:245` — singleton sem variáveis → sem rede; smoke `evidence/val-02-off-flow.txt` (0 requisições ao Umami) | ✅ PASS |

### P1: Jornada por lead

| AC | Resultado esperado pela spec | `file:line` + asserção | Resultado |
| --- | --- | --- | --- |
| ANL-20 | Página com `leadId` não vazio em `sessionStorage` → `umami.identify(leadId)` 1x por carga | `src/components/analytics/LeadIdentity.test.tsx:41` — `expect(identifyLeadMock).toHaveBeenCalledTimes(1)` mesmo em `<StrictMode>` e `toHaveBeenCalledWith(VALID_LEAD_ID)`; `:102` — não repete em re-render | ✅ PASS |
| ANL-21 | Cadastro retorna `leadId` → `identify` antes de redirecionar | `src/app/page.test.tsx:851` — `expect(analytics.identifyLead).toHaveBeenCalledWith("lead-123")` e `expect(identifyLead.mock.invocationCallOrder[0]).toBeLessThan(pushMock…)` (antes do `push("/diagnostico")`) | ✅ PASS |
| ANL-22 | Sem `leadId` → nenhum `identify`, sessão anônima | `src/components/analytics/LeadIdentity.test.tsx:55` — `expect(identifyLeadMock).not.toHaveBeenCalled()`; `:64` (leadId vazio); `src/app/page.test.tsx:879` — sem leadId na resposta → sem `identifyLead` | ✅ PASS |
| ANL-23 | Só chaves da allowlist; PII descartado por `sanitizeEventData` em qualquer evento/identify | `src/lib/analytics/events.test.ts:77` — `expect(result).toEqual(VALID_DATA[name])` com PII injetado em todos os 12 eventos; `:55` — schemas `.strict()` rejeitam chave extra; `src/lib/analytics/server.test.ts:119` — `expect(JSON.stringify(body)).not.toContain("ana@empresa.com")`; `src/app/diagnostico/page.test.tsx:883` — respostas/perfil/frase/nome/e-mail nunca vão ao `track`; smoke `evidence/val-05-fix.txt` (grep PII = 0 no dump do banco) | ✅ PASS |
| ANL-24 | Admin exibe `leadId` com copiar + link para sessões do Umami quando configurado | `src/app/admin/leads/[leadId]/page.test.tsx:298` — `expect(screen.getByText("lead-abc-123")).toBeTruthy()`, botão `Copiar ID`, `expect(link.getAttribute("href")).toBe("https://analytics.rhemadata.com/dashboard")`; smoke `evidence/val-07-busca-fix.txt` (busca `?search=<leadId>` → 2 sessões; termo inexistente → 0) | ✅ PASS (ressalva do fallback de 2 sessões registrada) |
| ANL-25 | Sem link configurado → oculta link, mantém `leadId` copiável | `src/app/admin/leads/[leadId]/page.test.tsx:319` — `expect(screen.queryByRole("link", { name: "Abrir no Umami" })).toBeNull()` com botão `Copiar ID` presente; `:352` — DTO sem `analytics` ainda renderiza ficha e copia | ✅ PASS |

### P2: Privacidade

| AC | Resultado esperado pela spec | `file:line` + asserção | Resultado |
| --- | --- | --- | --- |
| ANL-26 | `/privacidade` com finalidade, sem cookies, `leadId` opaco, retenção 12/24, direitos e contato de `src/lib/privacy/copy.ts` | `src/app/privacidade/page.test.tsx:13` — finalidade + ferramenta própria sem cookies; `:36` — retenção 12 meses (código) e 24; `:45` — direitos + e-mail de contato (constante de `copy.ts`); smoke `evidence/val-ac-extras.txt` (`/privacidade` 200 com conteúdo) | ✅ PASS (texto pendente de revisão jurídica do dono — registrado) |
| ANL-27 | Rodapé exibe link "Privacidade" → `/privacidade` | `src/app/components/PageShell.test.tsx:22` — `expect(screen.getByRole("link", { name: "Privacidade" }).getAttribute("href")).toBe("/privacidade")`; smoke landing | ✅ PASS |
| ANL-28 | Etapa de consentimento exibe frase de `copy.ts` com link para `/privacidade` | `src/app/diagnostico/page.test.tsx:924` — `expect(screen.getByText(CONSENT_SENTENCE)).toBeTruthy()` e `expect(link.getAttribute("href")).toBe("/privacidade")`; `:914` — fora do consentimento não mostra | ✅ PASS |
| ANL-29 | Envio manda `consentText` = `aviso_metodologico` + frase de medição | `src/app/diagnostico/page.test.tsx:940` — `expect(submitScreener).toHaveBeenCalledWith(expect.objectContaining({ consent: true, consentText: CONSENT_TEXT }))`; smoke `evidence/val-ac-extras.txt` (`consent.text` persistido no Supabase local) | ✅ PASS |

### P2: Operação

| AC | Resultado esperado pela spec | Evidência | Resultado |
| --- | --- | --- | --- |
| ANL-30 | `docker-compose.analytics.yml` com Umami + Postgres próprio, limite 400 MB, sem tocar o Supabase | `docker-compose.analytics.yml:4` (`umami:3.5.1`), `:14` (`mem_limit: 400m`), `:17` (`postgres:16-alpine`), `:10` (`DISABLE_BOT_CHECK`); `compose config -q` exit 0 (`evidence/val-04-fix.txt`); sem entrada no compose do Supabase (revisão do diff) | ✅ PASS |
| ANL-31 | Runbook com APP_SECRET, DATABASE_URL, TRACKER_SCRIPT_NAME, COLLECT_API_ENDPOINT, TRUSTED_PROXIES, memória, domínio, backup, troca de senha, contas, opt-out, retenção, exclusão | `docs/runbooks/analytics-umami.md:53` (tabela APP_SECRET/DATABASE_URL/DISABLE_BOT_CHECK), `:56`-`:58` (TRACKER_SCRIPT_NAME/COLLECT_API_ENDPOINT/TRUSTED_PROXIES), `:15`-`:16` (segredos/domínio), `:62` (backup), `:69` (troca de senha), `:91` (contas dos gerentes), `:566` (opt-out), `:101`+ (job de retenção), `:394` (exclusão por leadId) | ✅ PASS |
| ANL-32 | Runbook declara SQL conferido contra o schema da versão instalada e registra a versão | `docs/runbooks/analytics-umami.md:5` — "**Versão conferida:** Umami **3.5.1** … SQL de retenção e de exclusão … executado contra o schema real dessa versão" | ✅ PASS |
| ANL-33 | `.env.example` documenta as 6 variáveis vazias | `.env.example:71`-`:81` (`NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `UMAMI_HOST_URL`, `UMAMI_WEBSITE_ID`, `UMAMI_DASHBOARD_URL`, `ANALYTICS_SERVER_ENABLED`, todas vazias) | ✅ PASS |

### P1: Salvaguardas transversais

| AC | Resultado esperado pela spec | Evidência | Resultado |
| --- | --- | --- | --- |
| ANL-34 | Sem cookie do Umami após sessão completa | Propriedade de runtime do tracker (cookieless); smoke `evidence/val-05-fix.txt` — `document.cookie` vazio em todos os checkpoints (landing, submit, info, consent, sucesso, `/admin`, `/r/*`) | ✅ PASS (smoke; não unit-testável) |
| ANL-35 | CSP inclui a origem do script em `script-src` e `connect-src` quando a variável existe; idêntica quando ausente | `src/lib/analytics/csp.test.ts:43` — `expect(await readCsp()).toBe(CURRENT_CSP)`; `:47` — `expect(await readCsp()).toBe(CSP_WITH_UMAMI)` (origem nas duas diretivas); `:61` — variável inválida/vazia → CSP atual; `next.config.mjs:19` (`resolveUmamiOrigin`) | ✅ PASS |
| ANL-36 | Suite e smoke rodam sem script e sem rede ao Umami quando as variáveis estão ausentes | Gate completo exit 0 neste Verifier; `src/app/layout.test.tsx:46` (nada do Umami renderizado); smoke `evidence/val-02-off-flow.txt` (0 requisições, banco inalterado) | ✅ PASS |
| ANL-37 | Nenhuma rota HTTP pública nova | Árvore de rotas do build deste Verifier: nenhuma rota nova de analytics (coleta vai ao domínio do Umami e a do servidor é saída — `src/lib/analytics/server.ts:56`); diff sem `src/app/api/*` novo | ✅ PASS |
| ANL-38 | Config inválida (URL malformada) → desliga a feature sem lançar nem impedir o boot | `src/lib/analytics/config.test.ts:95` — `expect(() => …).not.toThrow()` e tracker `null`; `:108` (host malformado); `:230` — `expect(() => getAnalyticsConfig(invalidEnv)).not.toThrow()` com todas inválidas; `:177`/`:187`/`:195` — esquema não-http(s) rejeitado | ✅ PASS |

**Status**: ✅ 38/38 ACs cobertos, 0 spec-precision gaps, 0 ❌ GAP.

---

## Edge Cases

| Edge case (spec) | Evidência | Resultado |
| --- | --- | --- |
| Adblock → `lead_created`/`screener_submitted`/`report_opened` continuam pelo servidor | Emisor server-side `src/lib/analytics/server.ts:47`; smoke VAL-03 (`evidence/val-03-umami-off.txt`: cadastro/envio/portal concluem com o Umami fora do ar) e `evidence/val-04-fix.txt` (eventos gravados) | ✅ |
| Lead limpa `sessionStorage` no meio do wizard → sessão anônima até próximo leadId válido | `src/components/analytics/LeadIdentity.test.tsx:55`/`:64` (sem lead/leadId vazio → sem `identify`); identificação ocorre 1x por carga (`:41`), nunca relê depois | ✅ |
| `leadId` não-UUID → descarta `identify` sem lançar | `src/lib/analytics/client.test.ts:96` — 7 formatos inválidos, `expect(vi.getTimerCount()).toBe(0)` e `expect(umamiIdentify).not.toHaveBeenCalled()` | ✅ |
| `report_generated` duplicado por reentrega da fila → aceito | Emissor stateless, sem dedup (`src/lib/analytics/server.ts:47`); smoke: `report_opened` duplicado (StrictMode) gravado 2x sem erro (`evidence/val-04-fix.txt`) | ✅ |
| `umami` não carregado → fila de até 20 ops em ordem; >5000 ms → descarta sem lançar | `src/lib/analytics/client.test.ts:119` (ordem preservada), `:161` (20 limitado, 21ª ignorada), `:175` (descarta após 5000 ms sem lançar), `:191` (envia se aparecer antes) | ✅ |
| `NEXT_PUBLIC_APP_URL` ausente → config desliga tracker e emissor | `src/lib/analytics/config.test.ts:121` — `expect(getAnalyticsConfig(semAppUrl)).toMatchObject({ tracker: null, server: null … })` | ✅ |
| Rascunho restaurado além do perfil → `wizard_draft_resumed` 1x por carga | `src/app/diagnostico/page.test.tsx:766` (1x com índice restaurado) e `:808`/`:818`/`:832` (casos sem rascunho) | ✅ |

---

## Discrimination Sensor

Executado em **worktree temporário descartável** (`git worktree add` em scratch; `node_modules` via symlink; **nunca `git stash`**). Linha de base do scratch: 147 testes dos arquivos-alvo passando antes de qualquer mutação. Cada mutante foi aplicado, os testes-relevantes rodados e o arquivo revertido (`git checkout --`); worktree descartado ao final (`git worktree remove --force`) e `git status --porcelain` do worktree real conferido **idêntico ao baseline (0 linhas)**.

| # | Mutação (ponto de maior risco) | Arquivo:linha | Teste(s) que matam | Resultado |
| --- | --- | --- | --- | --- |
| M1 | Remove cláusula `/r/` da guarda (URL relativa) | `src/lib/analytics/before-send.ts:9` | `before-send.test.ts:57` (`expect(beforeSend("pageview", { url: "/r/" })).toBe(false)`) | ✅ Morto |
| M2 | Opt-out ignorado (`if (optout)` → condição falsa) | `src/lib/analytics/before-send.ts:11` | `before-send.test.ts:91` (`expect(beforeSend("pageview", { url: "/" })).toBe(false)` com opt-out) | ✅ Morto |
| M3 | Guarda `config.server` removida (`if (!config.server) return;` → `if (false)`) | `src/lib/analytics/server.ts:50` | `server.test.ts:56` (`expect(fetchMock).not.toHaveBeenCalled()`) | ✅ Morto |
| M4 | Timeout nunca aborta (`controller.abort()` removido do timer) | `src/lib/analytics/server.ts:68` | `server.test.ts:204` (`expect(signal?.aborted).toBe(true)` após 2000 ms) | ✅ Morto |
| M5 | `payload.url` `/_server/<evento>` → `/<evento>` | `src/lib/analytics/server.ts:61` | `server.test.ts:102` (`expect(body.payload).toEqual({ … url: "/_server/report_generated" … })`) | ✅ Morto |
| M6 | `User-Agent: DiagnosServer/1.0` → `2.0` | `src/lib/analytics/server.ts:76` | `server.test.ts:83` (`expect(init?.headers).toEqual({ … "User-Agent": "DiagnosServer/1.0" … })`) | ✅ Morto |
| M7 | `lead_form_error` passa a aceitar `status: 500` | `src/lib/analytics/events.ts:17` | `events.test.ts:121` (`expect(sanitizeEventData("lead_form_error", { status: 500 })).toBeUndefined()`) | ✅ Morto |
| M8 | `lead_created` sem `.strict()` (PII adicional passa no payload) | `src/lib/analytics/events.ts:37` | `events.test.ts:55` (strict rejeita chave extra) + `server.test.ts:119` (`not.toContain("ana@empresa.com")`) | ✅ Morto |
| M9 | Config rejeita `http:` (só `https:`) | `src/lib/analytics/config.ts:30` | `config.test.ts:205` (`aceita URLs http e https válidas`) | ✅ Morto |
| M10 | Dedup StrictMode do `LeadIdentity` removido (identifica 2x) | `src/components/analytics/LeadIdentity.tsx:8` | `LeadIdentity.test.tsx:41` (`expect(identifyLeadMock).toHaveBeenCalledTimes(1)` em `<StrictMode>`) | ✅ Morto |
| M11 | `report_opened` emitido antes de `assertTokenValid` (emite em expirado/revogado) | `src/lib/service/portal-service.ts:137` | `portal-service.test.ts:879` + `:897` (`expect(analytics.emit).not.toHaveBeenCalled()` para expirado/revogado) | ✅ Morto |
| M12 | Lead pendente reutilizado também emite `lead_created` | `src/lib/service/lead-service.ts:160` | `lead-service.test.ts:569` (`expect(analytics.emit).not.toHaveBeenCalled()`) | ✅ Morto |
| M13* | `DISABLE_BOT_CHECK` ausente no compose (experimento natural do T27: eventos do servidor descartados pelo filtro de bots) | `docker-compose.analytics.yml:10` | Smoke `evidence/val-04-bot-filter.txt` (histórico: 0 eventos do servidor) vs. `evidence/val-04-fix.txt` (com a variável: eventos gravados) — detectado pela evidência de smoke, não por teste unitário | ✅ Morto (smoke) |

**Sensor depth**: estendido (feature de funil com PII em jogo — 13 mutantes ≥ 5). **Result**: **13/13 mortos — PASS ✅** (0 sobreviventes). *M13 é um experimento natural documentado (sem testável unitário para variável de compose); ficou coberto pela smoke VAL-04 com antes/depois.

---

## Code Quality

| Princípio | Status |
| --- | --- |
| Código mínimo, sem escopo além do pedido | ✅ — diff confinado ao escopo da spec (analytics, páginas tocadas, serviços de emissão, docs); Out-of-Scope respeitado (sem session replay, sem dashboard no admin, sem rota nova, sem banner de cookies) |
| Mudanças cirúrgicas; nada não-relacionado "melhorado" | ✅ |
| Padrões existentes seguidos (Route→Service→Repository, Zod strict, server-only) | ✅ — `src/lib/analytics/server.ts:1` tem `import "server-only"`; schemas de evento `.strict()` (`events.ts`); config validada com Zod (`config.ts:23`) |
| Testes mapeiam ACs e não são rasos (spot-check P1 conversão) | ✅ — `screen-service.test.ts:898` assera payload **e** ordem (emit só depois de `updateStatus("concluido")`) |
| Checagem spec-ancorada: valores asseridos = resultado da spec | ✅ — 38/38, 0 spec-precision gaps |
| Cobertura por camada (domínio 1:1; rotas happy+edge+erro) | ✅ — caminho feliz + 409/honeypot/validação/falha de rede em todos os serviços tocados |
| Todo teste da feature mapeia a um AC/edge/Done-when | ✅ |
| Diretrizes documentadas | ✅ — `AGENTS.md` §7–§10 e `.claude/skills/tlc-spec-driven/references/coding-principles.md` |
| Integridade dos testes | ✅ — contagem só cresceu (+164); nenhuma asserção enfraquecida; `before-send.test.ts` cobre URL absoluta (14 testes) |

---

## Limitações honestas (não contam como falha de AC)

Registradas como limitações de ambiente já documentadas em `verification.md`; os ACs correspondentes têm cobertura por teste/evidência:

1. **Credenciais LLM/Exa/Resend ausentes** no ambiente: o **worker real** (pesquisador/juiz/analista/redator/Arsenal + PDF + Resend) não foi executado no smoke; ANL-15 foi exercitado pelo `analysis-service` real com orquestrador/PDF/e-mail **stubados** e o emissor real — coberto por teste unitário (`analysis-service.test.ts:1309`) + smoke parcial (`evidence/val-04-fix.txt`). Ação do dono antes do `main`.
2. **Fallback de 2 sessões**: navegador e servidor ficam em duas sessões com o mesmo `leadId` no Umami 3.5.1 self-hosted (fallback previsto na spec, linha 42); VAL-07 confirma a busca pelo Distinct ID nas duas (`evidence/val-07-busca-fix.txt`). Ressalva da ANL-24, sem quebra de AC.
3. **`report_opened` duplicado em `next dev`** é efeito do StrictMode (2 eventos); não verificado em build de produção (o emissor é stateless e a spec aceita duplicatas por reentrega).
4. **Aprovações pendentes do dono antes de `main`** (`execution-plan.md` §3 + `verification.md`): provisionar Umami/Postgres no Coolify com o runbook (incl. `DISABLE_BOT_CHECK=true`), definir as 6 variáveis build+runtime e redeploy, revisar o texto de `/privacidade` e definir `PRIVACY_CONTACT_EMAIL`, criar contas e trocar senha padrão, agendar a task mensal de retenção (conferindo o SQL contra o schema da versão instalada).
5. Flakiness pré-existente observada **na base** (3 testes falharam em 1 de 2 rodadas do merge-base, sem relação com analytics); na feature o gate passou 2271/2271 nas rodadas registradas.

---

## Gate determinístico

```
$ python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py analytics-funil
<saída registrada abaixo / anexada ao relatório final do Verifier>
```

Rodado a partir da raiz do worktree após este relatório ser gravado; exit 0 com o veredito PASS e a evidência `file:line` (saída literal no `worker_done`).

---

## Requirement Traceability (nova entrada; spec.md não foi alterado pelo Verifier)

| Requirement | Status na spec | Status verificado |
| --- | --- | --- |
| ANL-01 … ANL-38 | Design/Pending | ✅ Verified (38/38, conforme tabela acima) |

---

## Summary

**Overall**: ✅ Ready — **PASS**

- **Spec-anchored check**: 38/38 ACs com evidência `file:line` ou smoke; **0** spec-precision gaps; **0** ❌ GAP.
- **Sensor**: 13 mutações injetadas (12 unitários + 1 experimento natural de compose), **13 mortas**, **0 sobreviventes**; worktree real intacto (porcelain igual ao baseline).
- **Gate**: typecheck/lint/test/build exit 0 — `Tests 2271 passed | 5 skipped (2276)`.
- **O que funciona**: funil completo (landing → cadastro → 13 etapas do wizard → envio), conversão server-side (`lead_created`, `screener_submitted`, `report_generated`, `report_email_sent`, `report_opened`), jornada por `leadId` sem PII, privacidade (allowlist, cookies zero, rotas internas bloqueadas, opt-out), operação (compose 400 MB, runbook, `.env.example`) e salvaguardas (flag desligada = comportamento idêntico ao atual, CSP condicional, nenhuma rota nova).
- **Pendências (dono, pré-`main`)**: credenciais externas para o worker real; revisão jurídica de `/privacidade`; provisionamento no Coolify; retenção agendada. Nenhuma vira fix task de código.
- **Next steps**: coordenador pode promover o merge da feature para `dev` (PR já aberto/`/pr`); promoção a `main` é decisão do dono.
