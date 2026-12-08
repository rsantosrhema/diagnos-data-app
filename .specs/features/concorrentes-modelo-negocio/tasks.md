# Concorrentes por modelo de negócio — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras para quem executa: `.specs/features/perfil-negocio/execution-plan.md` §0. Cada task diz a **Lane** dona.

---

**Design**: `.specs/features/concorrentes-modelo-negocio/design.md`
**Status**: Draft

---

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Tipos | unit | Campo novo opcional; limite 4; análise antiga válida | `src/lib/agents/types.test.ts` | `npx vitest run src/lib/agents/types.test.ts` |
| Construtores de query | unit | 7 idiomas; 200 caracteres; sem aspas | `src/lib/agents/research-queries.test.ts`, `research-query-templates.test.ts` | `npx vitest run src/lib/agents/research-queries.test.ts src/lib/agents/research-query-templates.test.ts` |
| Pesquisador | unit (exa mockado) | CONC-01..07 e edge cases; opções exatas por chamada (L-003, L-009) | `src/lib/agents/researcher.test.ts` | `npx vitest run src/lib/agents/researcher.test.ts` |
| Analista/redator/comercial | unit | CONC-08..13 | `src/lib/agents/{analyst,writer,commercial}.test.ts` | `npx vitest run src/lib/agents` |
| PDF e portal | unit | CONC-14..17; layout no máximo (L-010) | `src/lib/report/*.test.ts`, `src/components/portal/*.test.tsx` | `npx vitest run src/lib/report src/components/portal` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <test file da task> && npm run typecheck` |
| Full | Fim de cada lane | `npm run typecheck && npm run lint && npm run test` |
| Build | Fim da onda | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

### Phase 1: Contrato (onda 1, lane A)

```
T1
```

### Phase 2: Query por perfil (onda 2, lane F)

```
T2
```

### Phase 3: Pesquisador e análise (onda 3, lanes J e K)

```
T3
T4 → T5
```

### Phase 4: Saída (onda 4, lane M)

```
T6
T7
```

---

## Task Breakdown

### T1: `referencias_mercado` e seção `concorrentes_similares`

**Lane**: A
**What**: `marketAnalysisSchema.referencias_mercado` opcional (max 4) e chave `concorrentes_similares` no enum de seções (contrato §1.5).
**Where**: `src/lib/agents/types.ts`
**Test file**: `src/lib/agents/types.test.ts`
**Depends on**: None
**Requirement**: CONC-08, CONC-17

**Test cases**:
- Análise antiga sem `referencias_mercado` válida; com 4 válida; com 5 inválida.
- Seção `concorrentes_similares` válida.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): referências de mercado na análise`

---

### T2: Query de concorrentes pelo perfil

**Lane**: F
**What**: `buildProfileCompetitorsQuery` e `sanitizeQueryPart` exportada em `research-queries.ts`; `concorrentesPerfil` nos 7 templates.
**Where**: `src/lib/agents/research-queries.ts` (novo)
**Test file**: `src/lib/agents/research-queries.test.ts` (novo), `src/lib/agents/research-query-templates.test.ts`
**Depends on**: None
**Requirement**: CONC-01, CONC-02, CONC-18

**Test cases**:
- Perfil `confirmada`, BR, `tipos_concorrente: ["distribuidoras atacadistas"]`, `o_que_vende: ["alimentos", "bebidas", "limpeza"]`, `clientes_alvo: "supermercados e mercearias"`, `estado: "SP"` e sem `estado_nome` → `"distribuidoras atacadistas que vendem alimentos e bebidas para supermercados e mercearias em SP, Brasil"`.
- Mesmo perfil com `estado_nome: "São Paulo"` → termina em `"em São Paulo, Brasil"`.
- Lead AR com `estado_nome: "Buenos Aires"` → query em espanhol com "Buenos Aires, Argentina".
- Identidade `divergente` ou sem perfil → `null`.
- Entrada com aspas e quebra de linha → saída sem aspas e em uma linha; entrada longa → ≤ 200 caracteres terminando em palavra.
- `o_que_vende` com 1 item → só ele.
- Cada um dos 7 idiomas produz string não vazia diferente do PT (exceto `pt`).

**Done when**:
- [x] `research-query-templates.ts` alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): query de concorrentes a partir do perfil do negócio`

---

### T3: Pesquisador — concorrentes por perfil + `findSimilar`

**Lane**: J
**What**: Caminho novo de `addCompetitors()` conforme design.
**Where**: `src/lib/agents/researcher.ts`
**Test file**: `src/lib/agents/researcher.test.ts`
**Depends on**: None
**Requirement**: CONC-01, CONC-03, CONC-04, CONC-05, CONC-06, CONC-07, CONC-18

**Test cases**:
- Com perfil confirmado e site: `exa.search` da seção concorrentes chamado com `{ type: "auto", category: "company", numResults: 8, userLocation: "BR", excludeDomains: ["empresa.com.br"], contents: { highlights: true } }` (asserir o objeto exato desta chamada).
- `exa.findSimilar` chamado com `("https://www.empresa.com.br", { numResults: 8, excludeSourceDomain: true, category: "company", contents: { highlights: true } })`; seção `concorrentes_similares` `ok`.
- Resultado `https://empresa.com.br/sobre` em qualquer seção → removido.
- `findSimilar` ausente → seção `erro` "findSimilar indisponível", contador de buscas inalterado; `findSimilar` rejeitando → seção `erro`.
- Sem perfil → `findSimilar` não chamado e query = `buildCompetitorsQuery` atual.
- Orçamento: com `maxSearches: 14` literal e rodadas consumindo até 13, `findSimilar` não é chamado e a seção registra "orçamento de buscas esgotado".

**Done when**:
- [ ] Test cases passando; testes atuais do pesquisador verdes

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): concorrentes pelo modelo de negócio e findSimilar do site`

---

### T4: Analista separa diretos e referências

**Lane**: K
**What**: Prompt, exemplo/schema-dica e `postProcessCompetitors`.
**Where**: `src/lib/agents/analyst.ts`
**Test file**: `src/lib/agents/analyst.test.ts`
**Depends on**: None
**Requirement**: CONC-08, CONC-09, CONC-10, CONC-11, CONC-12

**Test cases**:
- Prompt contém as seções `concorrentes_similares` e as 5 instruções do design.
- LLM devolve o próprio lead (url `https://www.empresa.com.br/x`) em diretos → removido.
- Item com nome "GRUPO SILVA" quando o lead é "Grupo Silva" → removido.
- Mesmo item nas duas listas → só em diretos.
- 6 diretos e 6 referências → 4 e 4.
- Análise sem `referencias_mercado` → resultado com `referencias_mercado: []`.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): analista separa concorrentes diretos de referências`

---

### T5: Redator e comercial com as duas listas

**Lane**: K
**What**: Blocos rotulados no prompt do redator e do agente comercial.
**Where**: `src/lib/agents/writer.ts`
**Test file**: `src/lib/agents/writer.test.ts`, `src/lib/agents/commercial.test.ts`
**Depends on**: T4
**Requirement**: CONC-13

**Test cases**:
- Prompt do redator com as duas listas tem "### Concorrentes diretos" e "### Referências de mercado"; sem referências, só o primeiro.
- Prompt do comercial idem.

**Done when**:
- [x] `commercial.ts` alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(agents): redator e Arsenal recebem diretos e referências`

---

### T6: PDF com referências de mercado

**Lane**: M
**What**: Bloco "Referências de mercado" na página de análise.
**Where**: `src/lib/report/report-generator.ts`
**Test file**: `src/lib/report/report-generator.test.ts`
**Depends on**: None
**Requirement**: CONC-14, CONC-15, CONC-17

**Test cases**:
- Com 2 referências → texto "Referências de mercado" e os 2 nomes no PDF.
- Sem `referencias_mercado` → sem o título.
- 4 diretos + 4 referências com textos de 300 caracteres → mesma contagem de páginas que 4 diretos sem referências.

**Done when**:
- [x] Test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(report): referências de mercado separadas no PDF`

---

### T7: Portal com dois grupos

**Lane**: M
**What**: `CompetitorsGrid` com `diretos`/`referencias` e `DiagnosticPortal` repassando.
**Where**: `src/components/portal/CompetitorsGrid.tsx`
**Test file**: `src/components/portal/CompetitorsGrid.test.tsx`, `src/components/portal/DiagnosticPortal.test.tsx`
**Depends on**: None
**Requirement**: CONC-16, CONC-17

**Test cases**:
- Dois grupos com títulos exatos; grupo vazio não renderiza; análise antiga → só diretos.

**Done when**:
- [x] `DiagnosticPortal.tsx` alterado no mesmo commit; test cases passando

**Tests**: unit
**Gate**: quick
**Commit**: `feat(portal): concorrentes diretos e referências em grupos separados`

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| ---- | ---------------------- | ------------- | ------ |
| T5 | T4 | T4 → T5 | ✅ |
| demais | None | sem aresta | ✅ |

## Test Co-location Validation

| Task | Code Layer | Matrix Requires | Task Says | Status |
| ---- | ---------- | --------------- | --------- | ------ |
| T1 | Tipos | unit | unit | ✅ |
| T2 | Construtores | unit | unit | ✅ |
| T3 | Pesquisador | unit | unit | ✅ |
| T4, T5 | Agentes | unit | unit | ✅ |
| T6, T7 | PDF/portal | unit | unit | ✅ |
