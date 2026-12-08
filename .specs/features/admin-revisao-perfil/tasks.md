# Revisão do perfil no admin — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras para quem executa: `.specs/features/perfil-negocio/execution-plan.md` §0. Cada task diz a **Lane** dona. A lane H começa por `PERF/T12` (cria o arquivo do service) antes de `T2` daqui.

---

**Design**: `.specs/features/admin-revisao-perfil/design.md`
**Status**: Draft

---

## Test Coverage Matrix

> Guidelines: `AGENTS.md` §7, §8; rotas testadas como `src/app/api/admin/analysis/reprocess/route.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Schemas | unit | strict, UUID, refine | `src/lib/schemas/business-profile-admin.test.ts` | `npx vitest run src/lib/schemas/business-profile-admin.test.ts` |
| Service | unit | Transições da tabela do design; autoria da sessão | `src/lib/service/*.test.ts` | `npx vitest run src/lib/service` |
| Routes internas | unit | 401 chave, 401 gerente, 400, status do erro tipado, 500 genérico, sucesso | `src/app/api/admin/business-profile/**/route.test.ts` | `npx vitest run src/app/api/admin` |
| Proxies + middleware | unit | target correto, UUID no path, 429 | `src/app/api/admin-proxy/business-profile/**/route.test.ts`, `src/middleware.test.ts` | `npx vitest run src/app/api/admin-proxy src/middleware.test.ts` |
| Cliente HTTP | unit | URL, método, corpo | `src/lib/api/business-profile-client.test.ts` | `npx vitest run src/lib/api` |
| UI admin | unit (Testing Library) | REV-01..05, 08..10, 15, 16, 22..24, 27 | `src/components/admin/*.test.tsx`, `src/app/admin/**/*.test.tsx` | `npx vitest run src/components/admin src/app/admin` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <test file da task> && npm run typecheck` |
| Full | Fim de cada lane | `npm run typecheck && npm run lint && npm run test` |
| Build | Fim da onda | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Servidor (onda 3, lane H)

```
T1 → T2
T2 → T16
T16 → T17
T2 → T5
T2 → T6
T2 → T7
T3 → T7
T4 → T7
T5 → T8
T6 → T8
T7 → T8
T17 → T8
```

### Phase 2: Interface (onda 3, lane I)

```
T9 → T11
T10 → T11
T11 → T18
T18 → T12
T13
```

### Phase 0: Contrato e repositório (ondas 1 e 2, lanes A e E)

Executadas antes das fases acima (ver `execution-plan.md`); listadas aqui só para rastreabilidade.

```
T14
T15
```

---

## Task Breakdown

### T1: Schemas das rotas do perfil

**Lane**: H
**What**: `leadIdParamSchema`, `generateProfileSchema`, `saveProfileSchema`, `confirmProfileSchema`.
**Where**: `src/lib/schemas/business-profile-admin.ts` (novo)
**Test file**: `src/lib/schemas/business-profile-admin.test.ts` (novo)
**Depends on**: None
**Requirement**: REV-06, REV-11, REV-19

**Test cases**:
- `generate` sem `leadId` UUID → falha; com `extra: 1` → falha; `regenerate: "sim"` → falha.
- `confirm` com `perfil` e `semPerfil: true` → falha; só `leadId` → ok; `semPerfil: false` → falha (literal true).
- `save` com perfil inválido → falha com caminho do campo.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(schemas): validação das rotas do perfil do negócio`

---

### T2: Serviço — `get`, `saveEdits`, `confirm`

**Lane**: H
**What**: Métodos de revisão no service criado em `PERF/T12`.
**Where**: `src/lib/service/business-profile-service.ts`
**Test file**: `src/lib/service/business-profile-service.test.ts`
**Depends on**: T1
**Requirement**: REV-12, REV-13, REV-14, REV-15, REV-17, REV-18, REV-19

**Test cases**:
- `get`: sem linha → `null`; lead sem diagnóstico → 404.
- `saveEdits`: grava `editado_por` = `manager.id` e e-mail; status `gerando` → 409 "Perfil em geração; aguarde"; sem linha → 404 "Perfil não encontrado"; perfil legado aceita o primeiro perfil completo.
- `confirm` com `perfil` igual a `perfil_gerado` → não chama `saveEdited`; diferente → chama antes de `confirm` (ordem).
- `confirm` grava `pais/uf/municipio` do lead e `modelo_negocio` do perfil; log `perfil_confirmado`.
- `confirm({ semPerfil: true })` → `sem_perfil: true`, `perfilConfirmado: null`, `modeloNegocio: null`.
- `confirm({})` com `perfil_editado` → confirma o editado; sem gerado nem editado → 400 "Preencha o perfil ou gere sem perfil".
- `confirm` com status `gerando` → 409.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(service): edição e confirmação do perfil do negócio`

---

### T3: `generateReport` exige perfil confirmado

**Lane**: H
**What**: Dependência `businessProfileRepo` e guarda no `generateReport`.
**Where**: `src/lib/service/admin-service.ts`
**Test file**: `src/lib/service/admin-service.test.ts`
**Depends on**: None
**Requirement**: REV-21

**Test cases**:
- Perfil `confirmado` → enfileira como hoje.
- Perfil `gerado`, `falha` ou inexistente → 409 "Confirme o perfil do negócio antes de gerar o relatório" e `enqueue` não chamado.
- Sem `businessProfileRepo` → 500 "Erro interno" e `enqueue` não chamado.
- Testes atuais de `getDashboard`/`getReportPdf` continuam verdes sem o repo.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): relatório só com perfil confirmado`

---

### T4: Extrair `dispatchWorker` e atualizar a rota `reprocess`

**Lane**: H
**What**: Mover `getWorkerBaseUrl`/`dispatchWorker` para `src/lib/http/dispatch-worker.ts`; `reprocess/route.ts` importa de lá e injeta `businessProfileRepo`.
**Where**: `src/lib/http/dispatch-worker.ts` (novo)
**Test file**: `src/lib/http/dispatch-worker.test.ts` (novo), `src/app/api/admin/analysis/reprocess/route.test.ts`
**Depends on**: None
**Requirement**: REV-20, REV-21

**Test cases**:
- `dispatchWorker` faz `POST {base}/api/analysis-worker` com `x-internal-api-key`; sem `INTERNAL_API_KEY` não chama `fetch`; `TimeoutError` não loga erro.
- `reprocess` para lead sem perfil confirmado → 409 e `fetch` do worker não chamado.

**Done when**:
- [ ] `reprocess/route.ts` alterado no mesmo commit; testes passando

**Tests**: unit
**Gate**: quick
**Commit**: `refactor(admin): dispatchWorker compartilhado e reprocess com guarda de perfil`

---

### T5: Rota interna `GET`/`PUT /api/admin/business-profile/[leadId]`

**Lane**: H
**What**: Handlers conforme design.
**Where**: `src/app/api/admin/business-profile/[leadId]/route.ts` (novo)
**Test file**: `src/app/api/admin/business-profile/[leadId]/route.test.ts` (novo)
**Depends on**: T2
**Requirement**: REV-07, REV-11, REV-26

**Test cases**:
- Sem chave interna → 401; sem gerente → 401; `leadId` não UUID → 400.
- `GET` → 200 `{ profile }`; service 404 → 404 com a mensagem.
- `PUT` corpo inválido → 400 `{ error: "Dados inválidos", issues }`; válido → `saveEdits` com `manager` de `requireManager` (não do corpo).
- Erro inesperado → 500 `{ error: "Erro interno" }` sem stack.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api): leitura e edição do perfil do negócio`

---

### T6: Rota interna `POST /api/admin/business-profile/generate`

**Lane**: H
**What**: Handler que monta o service com integrações reais e chama `generate`.
**Where**: `src/app/api/admin/business-profile/generate/route.ts` (novo)
**Test file**: `src/app/api/admin/business-profile/generate/route.test.ts` (novo)
**Depends on**: T2
**Requirement**: REV-06, REV-26

**Test cases**:
- 401/401/400 como T5; `regenerate` repassado; 409 do service → 409.
- O agente é construído com `getStageLlmModel("profile")` e `modelId` = `getStageModelId("profile")` (mocks de `@/lib/agents/llm`).
- `maxDuration` exportado = 90.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api): geração do perfil do negócio pelo gerente`

---

### T7: Rota interna `POST /api/admin/business-profile/confirm`

**Lane**: H
**What**: `confirm` → `generateReport` → `dispatchWorker`.
**Where**: `src/app/api/admin/business-profile/confirm/route.ts` (novo)
**Test file**: `src/app/api/admin/business-profile/confirm/route.test.ts` (novo)
**Depends on**: T2, T3, T4
**Requirement**: REV-16, REV-17, REV-18, REV-19, REV-20, REV-26

**Test cases**:
- 401/401/400 (inclui `perfil` + `semPerfil`).
- Sucesso → `{ ok: true, queued: true }` e `dispatchWorker` chamado depois de `generateReport`.
- `generateReport` 409 → 409 com a mensagem; `dispatchWorker` não chamado.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api): confirmar perfil e gerar relatório`

---

### T8: Proxies e rate limit

**Lane**: H
**What**: Três proxies em `src/app/api/admin-proxy/business-profile/` e os três limites no `middleware.ts`.
**Where**: `src/middleware.ts`
**Test file**: `src/middleware.test.ts`, `src/app/api/admin-proxy/business-profile/**/route.test.ts` (novos)
**Depends on**: T5, T6, T7, T17
**Requirement**: REV-25

**Test cases**:
- Proxy `[leadId]` com `leadId` não UUID → 400 sem chamar `fetch`; válido → target `admin/business-profile/<id>`.
- 11ª chamada a `generate` no mesmo minuto e IP → 429; 61ª a `GET [leadId]` → 429; `confirm` tem contador próprio (10 de `generate` não bloqueiam `confirm`).

**Done when**:
- [ ] Proxies criados no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api): proxies do perfil do negócio com rate limit`

---

### T9: Cliente HTTP do perfil

**Lane**: I
**What**: Quatro funções do design.
**Where**: `src/lib/api/business-profile-client.ts` (novo)
**Test file**: `src/lib/api/business-profile-client.test.ts` (novo)
**Depends on**: None
**Requirement**: REV-02, REV-10, REV-16

**Test cases**:
- Cada função chama a URL do proxy com método e corpo do contrato §1.11 (`fetch` mockado).

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api-client): cliente do perfil do negócio`

---

### T10: Editor do perfil

**Lane**: I
**What**: `BusinessProfileEditor` conforme design.
**Where**: `src/components/admin/BusinessProfileEditor.tsx` (novo)
**Test file**: `src/components/admin/BusinessProfileEditor.test.tsx` (novo)
**Depends on**: None
**Requirement**: REV-08, REV-09, REV-15

**Test cases**:
- Renderiza todos os campos com o valor inicial; `modelo_negocio` mostra rótulo PT.
- Apagar `descricao_curta` → mensagem de erro do campo e `onChange` com `errors` preenchido.
- Adicionar item em `o_que_vende` até 6; botão "Adicionar" desabilitado no 6º.
- `value: null` com `segmento: "Varejo"` → `modelo_negocio` pré-selecionado `varejo_fisico`.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): editor do perfil do negócio`

---

### T11: Página de revisão do perfil

**Lane**: I
**What**: `/admin/leads/[leadId]/perfil` conforme design.
**Where**: `src/app/admin/leads/[leadId]/perfil/page.tsx` (novo)
**Test file**: `src/app/admin/leads/[leadId]/perfil/page.test.tsx` (novo)
**Depends on**: T9, T10
**Requirement**: REV-02, REV-03, REV-04, REV-05, REV-16, REV-22, REV-23, REV-27

**Test cases**:
- `GET` → `null` ⇒ `generateBusinessProfile` chamado 1 vez (asserir após re-render) e texto "Gerando o perfil do negócio…".
- `GET` com perfil ⇒ `generateBusinessProfile` não chamado; identidade, alertas, CNPJ formatado e fontes visíveis.
- "Regerar perfil" → confirmação "As edições serão descartadas" → `generate(leadId, true)`.
- "Confirmar e gerar" → `confirmBusinessProfile({ leadId, perfil })`; sucesso → `router.push("/admin/leads/<id>")`; 409 → toast com a mensagem, sem navegar.
- Perfil legado → aviso "Este lead não informou frase, site nem CNPJ" e botão "Gerar sem perfil" → `confirm({ leadId, semPerfil: true })`.
- `generate` 409 → novo `GET` após 5000 ms (timers falsos; não em 4999).
- `GET` 404 → "Diagnóstico não encontrado" e nenhum `generate`.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): revisão do perfil antes do relatório`

---

### T12: "Gerar relatório" leva à revisão

**Lane**: I
**What**: Botão da lista (`src/app/admin/page.tsx`) e do detalhe (`src/app/admin/leads/[leadId]/page.tsx`) navegam para `/admin/leads/{id}/perfil`.
**Where**: `src/app/admin/page.tsx`
**Test file**: `src/app/admin/leads/[leadId]/page.test.tsx`, `src/app/admin/page.test.tsx` (novo se não existir)
**Depends on**: T18
**Requirement**: REV-01

**Test cases**:
- Clique na lista → `router.push("/admin/leads/<id>/perfil")`; `generateReport` (reprocess) não chamado.
- Clique no detalhe → mesma navegação.

**Done when**:
- [ ] Os dois arquivos alterados no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): gerar relatório passa pela revisão do perfil`

---

### T13: Rótulos dos steps do perfil no log

**Lane**: I
**What**: Rótulos e classificação de `perfil`, `perfil_falha`, `perfil_confirmado`.
**Where**: `src/app/admin/components.tsx`
**Test file**: `src/app/admin/components.test.tsx`
**Depends on**: None
**Requirement**: REV-24

**Test cases**:
- Rótulos exatos "Perfil gerado", "Falha no perfil", "Perfil confirmado"; `isLogInfoStep("perfil")` true, `("perfil_falha")` false.

**Done when**:
- [ ] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): rótulos dos eventos do perfil no log`

---

### T14: `leadRepo.updateCompanyIdentifiers`

**Lane**: A
**What**: Método do contrato §1.4.
**Where**: `src/lib/repository/lead-repo.ts`
**Test file**: `src/lib/repository/lead-repo.test.ts`
**Depends on**: None
**Requirement**: REV-30

**Test cases**:
- `update({ company_site: "https://a.com", cnpj: null })` com `.eq("id", id)`; `business_description` não aparece no update; erro → lança.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(repo): gerente corrige site e CNPJ do lead`

---

### T15: Autoria da correção de entradas no repositório e no DTO

**Lane**: E
**What**: `markInputsEdited` em `business-profile-repo.ts` e campos `entradasEditadasEm`/`entradasEditadasPorEmail` em `src/lib/dto/business-profile.ts`.
**Where**: `src/lib/repository/business-profile-repo.ts`
**Test file**: `src/lib/repository/business-profile-repo.test.ts`, `src/lib/dto/business-profile.test.ts`
**Depends on**: None
**Requirement**: REV-30

**Test cases**:
- `markInputsEdited` grava `entradas_editadas_por`, `entradas_editadas_por_email`, `entradas_editadas_em` (ISO) e `updated_at`.
- DTO expõe os dois campos novos (null quando ausentes).

**Done when**:
- [ ] DTO alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(repo): autoria da correção de site e CNPJ`

---

### T16: `service.updateInputs`

**Lane**: H
**What**: Método do design e `updateInputsSchema` em `business-profile-admin.ts`.
**Where**: `src/lib/service/business-profile-service.ts`
**Test file**: `src/lib/service/business-profile-service.test.ts`, `src/lib/schemas/business-profile-admin.test.ts`
**Depends on**: T2
**Requirement**: REV-30, REV-31, REV-33

**Test cases**:
- Lead BR, `companySite: "empresa.com.br"`, `cnpj: "12.ABC.345/01DE-35"` → `updateCompanyIdentifiers(id, { companySite: "https://empresa.com.br", cnpj: "12ABC34501DE35" })` e `markInputsEdited` com `manager.id`.
- Lead AR com `cnpj` → 400; perfil `gerando` → 409; lead sem diagnóstico → 404.
- Schema: `cnpj: "11222333000182"` → erro; site `localhost` → erro; chave extra → erro.
- Depois de `updateInputs`, `generate(leadId, { regenerate: true })` de um lead legado chama `fetchCnpj`/`fetchSite`/`agent` (não é legado).

**Done when**:
- [ ] Schema alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(service): gerente corrige site e CNPJ antes de regerar o perfil`

---

### T17: Rota `PUT /api/admin/business-profile/[leadId]/inputs` e proxy

**Lane**: H
**What**: Rota interna e proxy `src/app/api/admin-proxy/business-profile/[leadId]/inputs/route.ts`.
**Where**: `src/app/api/admin/business-profile/[leadId]/inputs/route.ts` (novo)
**Test file**: `src/app/api/admin/business-profile/[leadId]/inputs/route.test.ts` (novo)
**Depends on**: T16
**Requirement**: REV-29, REV-26

**Test cases**:
- Sem chave → 401; sem gerente → 401; `leadId` inválido → 400; corpo inválido → 400 com `issues`; sucesso → 200 `{ profile }` com `manager` da sessão; erro inesperado → 500 genérico.
- Proxy com `leadId` não UUID → 400 sem `fetch`.

**Done when**:
- [ ] Proxy no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api): rota para corrigir site e CNPJ do lead`

---

### T18: Bloco "Site e CNPJ do lead" na página de perfil

**Lane**: I
**What**: Formulário na página e `updateBusinessProfileInputs` em `business-profile-client.ts`.
**Where**: `src/app/admin/leads/[leadId]/perfil/page.tsx`
**Test file**: `src/app/admin/leads/[leadId]/perfil/page.test.tsx`, `src/lib/api/business-profile-client.test.ts`
**Depends on**: T11
**Requirement**: REV-28, REV-29, REV-32

**Test cases**:
- Valores atuais preenchidos; lead AR sem campo CNPJ.
- CNPJ inválido → erro no campo, sem chamada.
- Salvar → `updateBusinessProfileInputs(leadId, { companySite, cnpj })`; toast "Site e CNPJ atualizados"; botão "Regerar perfil com os novos dados" → `generate(leadId, true)`.
- Cliente chama `PUT /api/admin-proxy/business-profile/<id>/inputs`.

**Done when**:
- [ ] Cliente alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): gerente informa site e CNPJ e regera o perfil`

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T2 | T1 | T1 → T2 | ✅ |
| T5 | T2 | T2 → T5 | ✅ |
| T6 | T2 | T2 → T6 | ✅ |
| T7 | T2, T3, T4 | T2/T3/T4 → T7 | ✅ |
| T8 | T5, T6, T7, T17 | T5/T6/T7/T17 → T8 | ✅ |
| T16 | T2 | T2 → T16 | ✅ |
| T17 | T16 | T16 → T17 | ✅ |
| T18 | T11 | T11 → T18 | ✅ |
| T14, T15 | None | sem aresta | ✅ |
| T11 | T9, T10 | T9/T10 → T11 | ✅ |
| T12 | T18 | T18 → T12 | ✅ |
| T1, T3, T4, T9, T10, T13 | None | sem aresta de entrada | ✅ |

## Test Co-location Validation

| Task | Code Layer | Matrix Requires | Task Says | Status |
| ---- | ---------- | --------------- | --------- | ------ |
| T1 | Schemas | unit | unit | ✅ |
| T2, T3 | Service | unit | unit | ✅ |
| T4–T7 | Routes | unit | unit | ✅ |
| T8 | Proxies + middleware | unit | unit | ✅ |
| T9 | Cliente | unit | unit | ✅ |
| T10–T13 | UI | unit | unit | ✅ |
