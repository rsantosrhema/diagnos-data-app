# Campos do negócio no formulário — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras para quem executa: as de `.specs/features/perfil-negocio/execution-plan.md` §0. Cada task diz a **Lane** dona; execute só as tasks da sua lane, na ordem do plano de execução.

---

**Design**: `.specs/features/formulario-perfil-negocio/design.md`
**Status**: Draft

---

## Test Coverage Matrix

> Gerado a partir do código e de `AGENTS.md` §7 (Vitest + Testing Library; mocks de Supabase). Guidelines: `AGENTS.md`, `vitest.config.*`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Validadores puros | unit | Todos os ramos; exemplos do design; limites exatos | `src/lib/validation/*.test.ts` | `npx vitest run src/lib/validation` |
| Schemas Zod | unit | Aceita válido; cada mensagem de erro; `.strict()` | `src/lib/schemas/*.test.ts` | `npx vitest run src/lib/schemas` |
| Service | unit | 1:1 com FORM-09..16; ordem das gravações | `src/lib/service/screen-service.test.ts` | `npx vitest run src/lib/service/screen-service.test.ts` |
| Repository | unit | Colunas no update/select; erro propagado | `src/lib/repository/lead-repo.test.ts` | `npx vitest run src/lib/repository/lead-repo.test.ts` |
| Payload builder | unit | Campos novos; payload antigo válido | `src/lib/screener/*.test.ts`, `src/lib/schemas/agent-payload.test.ts` | `npx vitest run src/lib/screener src/lib/schemas/agent-payload.test.ts` |
| Página `/diagnostico` | unit (Testing Library) | FORM-01..08 | `src/app/diagnostico/page.test.tsx` | `npx vitest run src/app/diagnostico` |
| Migration | none | build gate + aplicação local (validation.md) | - | build gate |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <test file da task> && npm run typecheck` |
| Full | Fim de cada lane | `npm run typecheck && npm run lint && npm run test` |
| Build | Fim da onda | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Fundação (onda 1, lanes A e B)

```
T1
T2
T3
T4
T5
T6
```

### Phase 2: Servidor e tela (onda 2, lane D)

```
T7 → T8
T9
```

---

## Task Breakdown

### T1: Validador de CNPJ

**Lane**: B
**What**: Criar `normalizeCnpj`, `isValidCnpj`, `formatCnpj` (numérico e alfanumérico).
**Where**: `src/lib/validation/cnpj.ts` (novo)
**Test file**: `src/lib/validation/cnpj.test.ts` (novo)
**Depends on**: None
**Requirement**: FORM-05, FORM-10, FORM-17
**Design ref**: Componentes → `cnpj.ts`

**Test cases**:
- `isValidCnpj("11.222.333/0001-81")` e `("11222333000181")` → true.
- `isValidCnpj("12.ABC.345/01DE-35")` e `("12abc34501de35")` → true (minúsculas normalizadas).
- `isValidCnpj("11222333000182")` → false (DV errado); `("12ABC34501DE36")` → false.
- `isValidCnpj("00000000000000")` e `("11111111111111")` → false.
- 13 e 15 caracteres → false; letra nas posições 13–14 (`"12ABC34501DE3A"`) → false.
- `normalizeCnpj(" 11.222.333/0001-81 ")` → `"11222333000181"`.
- `formatCnpj("12ABC34501DE35")` → `"12.ABC.345/01DE-35"`.

**Done when**:
- [x] Exports exatamente como §1.8 do contrato
- [x] Test cases acima passando; gate quick verde

**Tests**: unit
**Gate**: quick
**Commit**: `feat(validation): validador de CNPJ numérico e alfanumérico`

---

### T2: Normalizador do site da empresa

**Lane**: B
**What**: Criar `normalizeCompanySite` e `siteHost`.
**Where**: `src/lib/validation/site-url.ts` (novo)
**Test file**: `src/lib/validation/site-url.test.ts` (novo)
**Depends on**: None
**Requirement**: FORM-04, FORM-17
**Design ref**: Componentes → `site-url.ts`

**Test cases**:
- `"empresa.com.br"` → `{ ok: true, url: "https://empresa.com.br", host: "empresa.com.br" }`.
- `"  HTTPS://WWW.Empresa.com.br/  "` → url `"https://www.empresa.com.br"`.
- `"http://empresa.com/produtos/?a=1#x"` → url `"https://empresa.com/produtos"`.
- `""` → `vazio`; `"ftp://empresa.com"` → `protocolo`; `"http://192.168.0.1"`, `"localhost:3000"`, `"intranet"`, `"app.local"`, `"https://user:pw@empresa.com"` → `host`; `"empresa.c0m"` → `host`.
- URL normalizada com exatamente 300 caracteres → ok; com 301 → `tamanho`.
- `siteHost("https://www.empresa.com.br/x")` → `"empresa.com.br"`; `siteHost("lixo")` → `null`.

**Done when**:
- [x] Test cases passando; gate quick verde

**Tests**: unit
**Gate**: quick
**Commit**: `feat(validation): normalização do site da empresa`

---

### T3: Migration — colunas do negócio em `leads`

**Lane**: A
**What**: Criar `supabase/migrations/0022_perfil_negocio.sql` com o bloco "1. Campos do negócio no lead" do contrato §1.1.
**Where**: `supabase/migrations/0022_perfil_negocio.sql` (novo)
**Depends on**: None
**Requirement**: FORM-13
**Design ref**: contrato §1.1

**Done when**:
- [x] Bloco 1 do §1.1 escrito literalmente
- [x] `npm run typecheck` verde (sem teste: migration é validada no smoke)

**Tests**: none
**Gate**: build
**Commit**: `feat(db): colunas de frase, site e CNPJ em leads`

---

### T4: Campos do negócio no `AgentPayload`

**Lane**: A
**What**: Adicionar `descricao_negocio`, `site`, `cnpj` ao schema Zod e ao tipo do payload e `business` ao `AgentPayloadInput`/`buildAgentPayload`.
**Where**: `src/lib/screener/agent-payload.ts`
**Test file**: `src/lib/screener/agent-payload.test.ts`, `src/lib/schemas/agent-payload.test.ts`
**Depends on**: None
**Requirement**: FORM-14
**Design ref**: contrato §1.3

**Test cases**:
- `buildAgentPayload` com `business: { descricao: "Vendemos...", site: "https://x.com.br", cnpj: "11222333000181" }` → `empresa.descricao_negocio/site/cnpj` iguais.
- Sem `business` → os três campos `null`.
- `agentPayloadSchema.safeParse(payloadAntigoSemCampos)` → success (fixture atual dos testes).
- `cnpj: "123"` → falha de schema.

**Done when**:
- [x] Schema em `src/lib/schemas/agent-payload.ts` e tipo/builder em `src/lib/screener/agent-payload.ts` alterados juntos (mesmo commit)
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(payload): frase, site e CNPJ no agent_payload`

---

### T5: `leadRepo.updateBusinessInfo`

**Lane**: A
**What**: Novo método e colunas novas em `LeadRow` e nos `select`.
**Where**: `src/lib/repository/lead-repo.ts`
**Test file**: `src/lib/repository/lead-repo.test.ts`
**Depends on**: None
**Requirement**: FORM-13
**Design ref**: contrato §1.4

**Test cases**:
- `updateBusinessInfo("id", { businessDescription: "x", companySite: "https://a.com", cnpj: null })` chama `update({ business_description: "x", company_site: "https://a.com", cnpj: null })` com `.eq("id", "id")`.
- Erro do Supabase → lança.
- `findById` seleciona `business_description, company_site, cnpj, state_name`.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(repo): grava frase, site e CNPJ do lead`

---

### T6: Cliente HTTP — `apiFetch` exportado e `ScreenerInput`

**Lane**: A
**What**: Exportar `apiFetch`; adicionar `businessDescription`, `companySite`, `cnpj?` a `ScreenerInput` (os campos de `LeadInput` são de `LOC/T7`).
**Where**: `src/lib/api/client.ts`
**Depends on**: None
**Requirement**: FORM-09

**Done when**:
- [x] `export async function apiFetch` sem mudar comportamento
- [x] `npm run typecheck` verde

**Tests**: none
**Gate**: quick
**Commit**: `feat(api-client): campos do negócio no envio do diagnóstico`

---

### T7: Schema de submissão com os campos novos

**Lane**: D
**What**: Acrescentar `businessDescription`, `companySite`, `cnpj` ao `screenerSubmissionSchema`.
**Where**: `src/lib/schemas/screener.ts`
**Test file**: `src/lib/schemas/screener.test.ts`
**Depends on**: None
**Pré-requisito**: fase 1 mesclada (usa `isValidCnpj`/`normalizeCnpj` e `normalizeCompanySite` das tasks 1 e 2)
**Requirement**: FORM-03, FORM-09, FORM-10
**Design ref**: Componentes → `screener.ts`

**Test cases**:
- Frase com 29 caracteres → erro "Descreva em pelo menos 30 caracteres"; 30 → ok; 1500 → ok; 1501 → erro.
- Frase `"<b>Vendemos</b> ..."` → sem `<`/`>` no resultado.
- `companySite: "empresa.com.br"` → `"https://empresa.com.br"` no resultado; `"localhost"` → erro.
- `cnpj: "11.222.333/0001-81"` → `"11222333000181"`; `"11222333000182"` → erro em `cnpj`; ausente → `undefined`.
- Chave desconhecida `site` → erro (strict).

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(schemas): frase, site e CNPJ na submissão do screener`

---

### T8: Regras de CNPJ por país e gravação no service

**Lane**: D
**What**: Aplicar FORM-11/12, gravar via `updateBusinessInfo` antes da avaliação e repassar `business` ao payload.
**Where**: `src/lib/service/screen-service.ts`
**Test file**: `src/lib/service/screen-service.test.ts`
**Depends on**: T7
**Requirement**: FORM-11, FORM-12, FORM-13, FORM-14, FORM-15, FORM-16
**Design ref**: Fluxo + Componentes → `screen-service.ts`

**Test cases**:
- Lead BR sem `cnpj` → `ScreenServiceError` 400 "Informe um CNPJ válido"; `updateBusinessInfo` e `createAssessmentResponse` não chamados.
- Lead AR com `cnpj` → 400 "CNPJ só se aplica a empresas no Brasil"; nada gravado.
- Lead AR sem `cnpj` → ok; `updateBusinessInfo` com `cnpj: null`.
- Lead BR válido → `updateBusinessInfo` chamado antes de `createAssessmentResponse` (asserir ordem por `mock.invocationCallOrder`); `agentPayload.empresa` com os 3 campos.
- `updateBusinessInfo` rejeita → 500 "Erro ao salvar diagnóstico"; `createAssessmentResponse` não chamado.
- Honeypot `website: "x"` → `{ ok: true }` e nenhum repo chamado.
- Fallback sem `leadId` (cria lead) → tratado como BR.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(screener): valida e grava os campos do negócio`

---

### T9: Campos na etapa "info" do `/diagnostico`

**Lane**: D
**What**: Textarea, site e CNPJ com máscara, validação, rascunho e envio.
**Where**: `src/app/diagnostico/page.tsx`
**Test file**: `src/app/diagnostico/page.test.tsx`
**Depends on**: None
**Requirement**: FORM-01, FORM-02, FORM-04, FORM-05, FORM-06, FORM-07, FORM-08
**Design ref**: Componentes → `page.tsx`

**Test cases**:
- Lead BR no `sessionStorage` → os três campos visíveis com os rótulos exatos do spec.
- Lead `pais: "AR"` → campo `cnpj` ausente; `submitScreener` chamado sem `cnpj`.
- Avançar com frase de 29 caracteres → mensagem FORM-02, permanece na etapa.
- Site `"localhost"` → mensagem FORM-04.
- CNPJ `"11222333000182"` → mensagem FORM-05; digitar `"11222333000181"` mostra `"11.222.333/0001-81"`.
- `maxLength` do textarea = 1500.
- Rascunho salvo com os três campos é restaurado após remontar o componente.
- Envio final contém `businessDescription`, `companySite`, `cnpj`.

**Done when**:
- [ ] Test cases passando; testes antigos da página continuam verdes (rascunho antigo sem os campos)

**Tests**: unit
**Gate**: quick
**Commit**: `feat(diagnostico): pergunta o que a empresa vende, site e CNPJ`

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1–T6 | None | sem arestas | ✅ |
| T7 | None (pré-requisito: fase 1) | início da fase 2 | ✅ |
| T8 | T7 | T7 → T8 | ✅ |
| T9 | None | sem arestas | ✅ |

## Test Co-location Validation

| Task | Code Layer | Matrix Requires | Task Says | Status |
| ---- | ---------- | --------------- | --------- | ------ |
| T1, T2 | Validadores | unit | unit | ✅ |
| T3 | Migration | none | none | ✅ |
| T4 | Payload builder | unit | unit | ✅ |
| T5 | Repository | unit | unit | ✅ |
| T6 | Cliente HTTP (tipos) | none | none | ✅ |
| T7 | Schema | unit | unit | ✅ |
| T8 | Service | unit | unit | ✅ |
| T9 | Página | unit | unit | ✅ |
