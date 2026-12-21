# CNPJ opcional com busca web de fallback — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/cnpj-opcional/design.md`
**Status**: Approved

---

## Test Coverage Matrix

> Gerado a partir do código e de `AGENTS.md` §7 (Vitest + Testing Library; mocks de chamadas externas). Guidelines: `AGENTS.md`, `docs/rules/validation.md`, `vitest.config.*`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Página `/diagnostico` | unit (Testing Library) | CNPJ-01..05: campo opcional, vazio passa, inválido bloqueia, envio com/sem chave | `src/app/diagnostico/page.test.tsx` | `npx vitest run src/app/diagnostico/page.test.tsx` |
| Service de screener | unit | CNPJ-06..08: BR sem CNPJ grava null; BR com CNPJ grava normalizado; não-BR com CNPJ 400 | `src/lib/service/screen-service.test.ts` | `npx vitest run src/lib/service/screen-service.test.ts` |
| Schema de perfil | unit | CNPJ-17: `web` em fontes_coerentes (máx. 4); `fontes.web` opcional | `src/lib/business-profile/schema.test.ts` | `npx vitest run src/lib/business-profile/schema.test.ts` |
| Integração Exa | unit | CNPJ-14, 15 e edge cases: query/opções exatas, timeout, erro, vazio, truncamento, sanitização | `src/lib/integrations/company-web-search.test.ts` | `npx vitest run src/lib/integrations/company-web-search.test.ts` |
| Agente de perfil | unit | CNPJ-16, 18, 19: prompt `<resultados_web>`, injeção, regras de identidade | `src/lib/agents/business-profile.test.ts` | `npx vitest run src/lib/agents/business-profile.test.ts` |
| Service de perfil | unit | CNPJ-09..13, 20, 21: orquestração, persistência de fontes, log, legado | `src/lib/service/business-profile-service.test.ts` | `npx vitest run src/lib/service/business-profile-service.test.ts` |
| Página de revisão do perfil | unit (Testing Library) | CNPJ-22: linha "Busca web", contagem e fallback sem `fontes.web` | `src/app/admin/leads/[leadId]/perfil/page.test.tsx` | `npx vitest run "src/app/admin/leads/[leadId]/perfil/page.test.tsx"` |
| Documentação | none | build gate (sem testes) | `docs/`, `.specs/` | build gate |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <test file da task> && npm run typecheck` |
| Full | Fim de fase com testes integrados | `npm run test && npm run typecheck` |
| Build | Última task da fase e task de documentação | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Formulário e envio

```
T1 → T2
```

### Phase 2: Fallback web no perfil

```
T2 → T3 → T5 → T6
T3 → T5
T4 → T5
T3 → T6
T4 → T6
T3 → T7
```

### Phase 3: Documentação e fechamento

```
T1 → T8
T2 → T8
T3 → T8
T4 → T8
T5 → T8
T6 → T8
T7 → T8
```

### Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3

Phase 1: T1 → T2
Phase 2: T3 → T5 → T6
         T4 → T5
         T7 (após T3)
Phase 3: T8
```

---

## Task Breakdown

### T1: CNPJ opcional no formulário do diagnóstico

**What**: Tornar o campo CNPJ opcional no cliente: rótulo "CNPJ (opcional)", validar apenas quando preenchido, permitir avançar vazio e enviar `cnpj` somente quando preenchido em lead BR.
**Where**: `src/app/diagnostico/page.tsx`
**Depends on**: None
**Requirement**: CNPJ-01, CNPJ-02, CNPJ-03, CNPJ-04, CNPJ-05
**Design ref**: `design.md` → `src/app/diagnostico/page.tsx`

**Done when**:
- [x] Campo BR renderiza com rótulo "CNPJ (opcional)" (CNPJ-01)
- [x] Avançar com CNPJ vazio leva à etapa de dimensões sem erro (CNPJ-02)
- [x] CNPJ preenchido inválido bloqueia com "Informe um CNPJ válido" (CNPJ-03)
- [x] Envio com CNPJ preenchido envia `cnpj` normalizado (CNPJ-04)
- [x] Envio com CNPJ vazio omite a chave `cnpj` no payload (CNPJ-05)
- [x] Gate quick passa: `npx vitest run src/app/diagnostico/page.test.tsx && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(diagnostico): torna cnpj opcional no formulario`

---

### T2: Servidor aceita lead BR sem CNPJ

**What**: Remover a exigência de CNPJ para lead BR no `screenService`, mantendo a recusa de CNPJ para lead não-BR e gravação nula quando ausente.
**Where**: `src/lib/service/screen-service.ts`
**Depends on**: T1
**Requirement**: CNPJ-06, CNPJ-07, CNPJ-08
**Design ref**: `design.md` → Fluxo

**Done when**:
- [x] Lead BR sem CNPJ conclui e grava `cnpj: null` em `leads` e `agent_payload.empresa.cnpj` (CNPJ-06)
- [x] Lead BR com CNPJ válido grava CNPJ normalizado (CNPJ-07)
- [x] Lead não-BR com CNPJ responde 400 "CNPJ só se aplica a empresas no Brasil" sem gravar (CNPJ-08)
- [x] Casos antigos de lead BR obrigatório atualizados para a nova spec
- [x] Gate quick passa: `npx vitest run src/lib/service/screen-service.test.ts && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(screener): aceita lead br sem cnpj`

---

### T3: Schema do perfil aceita fonte web

**What**: Adicionar `"web"` em `fontes_coerentes` (máx. 4) e campo opcional `fontes.web` com status/resultados/caracteres.
**Where**: `src/lib/business-profile/schema.ts`
**Depends on**: T2
**Requirement**: CNPJ-17
**Design ref**: `design.md` → `schema.ts`

**Done when**:
- [x] `profileIdentitySchema` aceita `"web"` e recusa 5 fontes coerentes (CNPJ-17)
- [x] `profileSourcesSchema` aceita `web` com status `ok`/`vazio`/`indisponivel`/`ausente`/`nao_aplicavel` e `resultados`/`caracteres` (CNPJ-17)
- [x] `profileSourcesSchema` continua aceitando objeto antigo sem `web`
- [x] Gate quick passa: `npx vitest run src/lib/business-profile/schema.test.ts && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(perfil): adiciona fonte web ao schema do perfil`

---

### T4: Integração Exa de busca web da empresa

**What**: Criar `buildCompanySearchQuery` e `fetchCompanyWebSearch` com query nome+site+cidade/estado, opções Exa, timeout de 10 s e degradação para `vazio`/`indisponivel`.
**Where**: `src/lib/integrations/company-web-search.ts`
**Depends on**: None
**Requirement**: CNPJ-12, CNPJ-13, CNPJ-14, CNPJ-15
**Design ref**: `design.md` → `company-web-search.ts`

**Done when**:
- [x] Query contém nome entre aspas, host do site, cidade e estado, cortada em 200 caracteres; `null` sem nome nem host (CNPJ-14)
- [x] `exa.search` chamado com `type: "auto"`, `category: "company"`, `numResults: 5`, texto máx. 1200 por resultado, `userLocation` só para país de 2 letras (CNPJ-14)
- [x] Resultados sem URL descartados; caracteres de controle removidos; cada texto limitado a 1200 e total a 6000 (CNPJ-15)
- [x] Erro e timeout de 10000 ms retornam `indisponivel`; lista vazia retorna `vazio` (CNPJ-12, CNPJ-13)
- [x] Gate quick passa: `npx vitest run src/lib/integrations/company-web-search.test.ts && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(integrations): busca web da empresa via exa`

---

### T5: Agente de perfil usa resultados web e identidade aceita web

**What**: Adicionar bloco `<resultados_web>` ao prompt com proteção contra injeção, incluir `"web"` no schema de saída e ajustar `applyIdentityRules` para só forçar `insuficiente` sem CNPJ, site e web.
**Where**: `src/lib/agents/business-profile.ts`
**Depends on**: T3, T4
**Requirement**: CNPJ-16, CNPJ-17, CNPJ-18, CNPJ-19
**Design ref**: `design.md` → `business-profile.ts`

**Done when**:
- [x] Prompt traz `<resultados_web>` com resultados sanitizados ou "indisponível"; system prompt declara o bloco como dado (CNPJ-16)
- [x] Tags `</resultados_web>` e `<resultados_web>` injetadas são neutralizadas (CNPJ-16)
- [x] Schema de saída aceita `"web"` em `fontes_coerentes` com até 4 itens (CNPJ-17)
- [x] `applyIdentityRules` só marca `insuficiente` (confiança ≤ 0,3) sem CNPJ ok, site ok e web ok (CNPJ-18)
- [x] Com web ok e site/CNPJ indisponíveis o status segue o LLM, sujeito a ≥ 2 fontes coerentes (CNPJ-19)
- [x] Gate quick passa: `npx vitest run src/lib/agents/business-profile.test.ts && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(perfil): usa resultados web no prompt e na identidade`

---

### T6: Service do perfil orquestra fallback web

**What**: Adicionar dependência `fetchWeb`, chamá-la quando o lookup de CNPJ não for `ok` (em paralelo com site/CNPJ), persistir `fontes.web`, incluir status no log e conectar `fetchWeb` na rota admin.
**Where**: `src/lib/service/business-profile-service.ts`
**Depends on**: T3, T4, T5
**Requirement**: CNPJ-09, CNPJ-10, CNPJ-11, CNPJ-12, CNPJ-13, CNPJ-20, CNPJ-21
**Design ref**: `design.md` → `business-profile-service.ts`

**Done when**:
- [x] Sem CNPJ ok (ausente, não-BR ou BrasilAPI indisponível) chama `fetchWeb` uma vez com nome, site, cidade, estado e país (CNPJ-09)
- [x] Com CNPJ ok não chama `fetchWeb` e persiste `fontes.web.status = "nao_aplicavel"` (CNPJ-10)
- [x] Web ok persiste `fontes.web` com `status: "ok"`, `resultados` e `caracteres` e repassa resultado ao agente (CNPJ-11)
- [x] Web `indisponivel`/`vazio` persiste o status e a geração continua com site + frase (CNPJ-12, CNPJ-13)
- [x] Legado continua sem chamar CNPJ, site nem web (CNPJ-20)
- [x] Log `perfil` contém `web <status>` depois de `site <status>` (CNPJ-21)
- [x] `src/app/api/admin/business-profile/_service.ts` injeta `fetchWeb` com Exa
- [x] Gate quick passa: `npx vitest run src/lib/service/business-profile-service.test.ts && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(perfil): usa busca web quando nao ha cnpj`

---

### T7: Admin mostra a fonte "Busca web"

**What**: Exibir no bloco "Fontes consultadas" a linha "Busca web" com status, resultados e caracteres; perfis antigos sem `fontes.web` mostram "Não realizada".
**Where**: `src/app/admin/leads/[leadId]/perfil/page.tsx`
**Depends on**: T3
**Requirement**: CNPJ-22
**Design ref**: `design.md` → página de revisão do perfil

**Done when**:
- [x] Linha "Busca web" mostra status, resultados e caracteres para `fontes.web` presente (CNPJ-22)
- [x] Sem `fontes.web`, mostra "Não realizada" sem quebrar a página (CNPJ-22)
- [x] Gate quick passa: `npx vitest run "src/app/admin/leads/[leadId]/perfil/page.test.tsx" && npm run typecheck`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(admin): mostra fonte de busca web no perfil`

---

### T8: Documentação, ADR/STATE e fechamento

**What**: Atualizar `AGENTS.md`, `docs/architecture.md`, `docs/data-model.md`, `.specs/STATE.md` (nova AD e supersessão da parte obrigatória da AD-020) e o status desta spec; rodar gate build.
**Where**: `.specs/STATE.md`
**Depends on**: T1, T2, T3, T4, T5, T6, T7
**Requirement**: CNPJ-01..CNPJ-22
**Design ref**: `design.md`

**Done when**:
- [x] Documentação descreve CNPJ opcional e fallback web
- [x] AD-020 marcada como superseded pela nova AD que registra CNPJ opcional e fallback via Exa
- [x] Requisitos da spec marcados como Verified
- [x] Gate build passa: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: none
**Gate**: build
**Commit**: `docs(cnpj): registra cnpj opcional e fallback web`

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T1 | None | T1 starts | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | T2 | Phase 2 start | ✅ Match |
| T4 | None | Phase 2 start | ✅ Match |
| T5 | T3, T4 | T3 → T5, T4 → T5 | ✅ Match |
| T6 | T3, T4, T5 | T3 → T6, T4 → T6, T5 → T6 | ✅ Match |
| T7 | T3 | T3 → T7 | ✅ Match |
| T8 | T1..T7 | Phase 3 start | ✅ Match |

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| ---- | --------------------------- | --------------- | --------- | ------ |
| T1 | Página `/diagnostico` | unit | unit | ✅ OK |
| T2 | Service de screener | unit | unit | ✅ OK |
| T3 | Schema de perfil | unit | unit | ✅ OK |
| T4 | Integração Exa | unit | unit | ✅ OK |
| T5 | Agente de perfil | unit | unit | ✅ OK |
| T6 | Service de perfil | unit | unit | ✅ OK |
| T7 | Página de revisão do perfil | unit | unit | ✅ OK |
| T8 | Documentação | none | none | ✅ OK |
