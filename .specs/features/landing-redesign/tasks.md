# Diagnos by Rhema Data — Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, adequacy review, Verifier, discrimination sensor).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

Regras para quem executa: `execution-plan.md` §0. Cada task diz a **Lane** dona.

---

**Design**: `.specs/features/landing-redesign/design.md`
**Status**: Approved

---

## Test Coverage Matrix

> Guidelines: `AGENTS.md` §7 (Vitest + Testing Library; component tests em `*.test.tsx` com `// @vitest-environment jsdom`). `vitest.config.ts` sem limiar de cobertura.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Utilitário de motion | unit | Faixas e determinismo de cada função | `src/lib/motion/*.test.ts` | `npx vitest run src/lib/motion` |
| Folha de estilo (tokens/regras) | unit (lê o CSS como texto) | Cada valor literal de DS-01, DS-04, DS-05, DS-07, DS-08 | `src/app/globals.test.ts` | `npx vitest run src/app/globals.test.ts` |
| Componente novo (logo, motion, prévia) | unit (component, jsdom) | 1:1 com os ACs que o componente cobre, incluindo movimento reduzido, canvas nulo e fora da tela | `src/**/*.test.tsx` ao lado do componente | `npx vitest run <arquivo>` |
| Componente/página reestilizado | unit (suíte existente + asserção nova de estilo) | Suíte existente verde sem mudar asserções de comportamento; asserção de ausência de `shadow-`/`uppercase` onde o AC pede | `*.test.tsx` existente ao lado | `npx vitest run <arquivo>` |
| Guardas do design system | unit (varre `src/`) | DS-03, DS-06, PORT-01 como literais | `src/app/design-system.test.ts` | `npx vitest run src/app/design-system.test.ts` |
| Docs (`STATE.md`) | none | build gate | - | build gate |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Task com teste unitário | `npx vitest run <teste da task> && npm run typecheck` |
| Full | Fim de cada lane | `npm run typecheck && npm run lint && npm run test` |
| Build | Fechamento | `npm run typecheck && npm run lint && npm run test && npm run build` |

---

## Execution Plan

Fase 1 roda primeiro (lane F). Fases 2, 3 e 4 só dependem da Fase 1 e rodam em paralelo (lanes L, P, W, arquivos disjuntos). Fase 5 fecha (lane F de novo, após a integração).

### Phase 1: Fundação (lane F)

```
T1 → T2 → T3 → T4 → T5 → T6 → T7
```

### Phase 2: Landing (lane L)

```
T8 → T9 → T10 → T11 → T12 → T13
```

### Phase 3: Portal (lane P)

```
T14 → T15 → T16 → T17 → T18 → T19 → T20 → T21 → T22
```

### Phase 4: Wizard e admin (lane W)

```
T23 → T24 → T25 → T26 → T27 → T28 → T29 → T30 → T31
```

### Phase 5: Fechamento (lane F)

```
T32 → T33
```

### Phase 6: Ajustes do dono e lacunas do Verifier (lane F)

```
T34 → T35 → T36 → T37 → T38 → T39 → T40 → T41 → T42 → T43 → T44
```

### Phase 7: Relatório do cliente e legenda do hero (lane F)

```
T45 → T46 → T47 → T48 → T49 → T50
```

### Phase 8: Insights, legenda, menu e fontes (lane F)

```
T51 → T52 → T53 → T54 → T55 → T56 → T57 → T58 → T59
```

---

## Task Breakdown

### T1: Utilitários de ruído

**Lane**: F
**What**: Criar `hash(n)` (0–1, determinístico) e `smoothstep(a,b,x)`.
**Where**: `src/lib/motion/noise.ts`
**Depends on**: None
**Reuses**: `rhema-data-landing/lib/noise.ts`
**Requirement**: HERO-02, HERO-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `hash` devolve o mesmo valor para a mesma entrada e sempre em [0,1)
- [x] `smoothstep` devolve 0 abaixo de `a`, 1 acima de `b`, 0.5 no meio
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(motion): utilitários de ruído hash e smoothstep`

---

### T2: Tokens e base do design system Rhema

**Lane**: F
**What**: Reescrever `globals.css` com tokens, papéis de cor, `.tone-*`, `.wave-text`, `.hero-rise`, `.voice-mark`, `.reveal`, `section-y`, foco e as classes `rd-*`/`rhema-*` como apelidos sem sombra; remover famílias Plus Jakarta Sans, Instrument Serif e JetBrains Mono.
**Where**: `src/app/globals.css`
**Depends on**: T1
**Reuses**: `rhema-data-landing/app/globals.css` (só tema claro)
**Requirement**: DS-01, DS-04, DS-05, DS-07, DS-08

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/globals.test.ts` asserta os 7 hex de DS-01 e as 5 variáveis de papel
- [x] `.rd-btn` com `border-radius: 0.75rem`, `font-weight: 600` e sem `box-shadow`; `.rd-card` com filete e sem `box-shadow`
- [x] `h1`–`h4` com `letter-spacing: -0.032em`; `:focus-visible` com `outline: 2px solid var(--accent)` e `outline-offset: 3px`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ui): design system da Rhema em globals.css`

---

### T3: Fontes e metadata

**Lane**: F
**What**: Carregar Poppins (400–700) e Inter (400–600) via `next/font/google`, remover `<link>` do Google Fonts e definir o título "Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados".
**Where**: `src/app/layout.tsx`
**Depends on**: T2
**Reuses**: Padrão de `rhema-data-landing/app/layout.tsx`
**Requirement**: DS-02, BRAND-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/layout.test.tsx` (com `vi.mock("next/font/google")`) asserta `metadata.title` literal
- [x] Nenhum `<link>` para fonts.googleapis.com no layout
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ui): Poppins e Inter via next/font e título Diagnos`

---

### T4: Logo Diagnos

**Lane**: F
**What**: Criar `DiagnosLogo` (SVG de 5 barras crescentes no degradê #9682BD→#3B1F6B + "Diagnos" + "by Rhema Data"), tamanhos sm/md/lg.
**Where**: `src/app/components/DiagnosLogo.tsx`
**Depends on**: T3
**Reuses**: Degradê da `.wave-text`
**Requirement**: BRAND-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste renderiza e encontra `role=img` com nome "Diagnos by Rhema Data"
- [x] Textos "Diagnos" e "by Rhema Data" presentes
- [x] 5 barras com alturas crescentes
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(brand): logo Diagnos by Rhema Data`

---

### T5: Barra e rodapé com a marca

**Lane**: F
**What**: `Toolbar` usa `DiagnosLogo` (link `/`), filete inferior `ink/10`; `SiteFooter` com logo Rhema e "Diagnos é um produto Rhema Data".
**Where**: `src/app/components/PageShell.tsx`
**Depends on**: T4
**Reuses**: `PageShell` atual
**Requirement**: BRAND-02, BRAND-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/components/PageShell.test.tsx` asserta link `/` com nome "Diagnos by Rhema Data" na Toolbar
- [x] Rodapé tem `img` alt "Rhema Data" e o texto literal "Diagnos é um produto Rhema Data"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(brand): barra e rodapé com a marca Diagnos`

---

### T6: Marca de voz

**Lane**: F
**What**: Criar `VoiceMark` (5 barras CSS `.voice-mark`, `aria-hidden`).
**Where**: `src/components/motion/VoiceMark.tsx`
**Depends on**: T5
**Reuses**: `rhema-data-landing/components/ui/VoiceMark.tsx`
**Requirement**: WIZ-01, PREV-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: 5 `span` com `--bar` 0–4 e `aria-hidden="true"`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(motion): marca de voz de cinco barras`

---

### T7: Entrada ao rolar

**Lane**: F
**What**: Criar `Reveal`: adiciona `is-visible` uma vez ao entrar na tela; nasce visível com movimento reduzido ou sem `IntersectionObserver`.
**Where**: `src/components/motion/Reveal.tsx`
**Depends on**: T6
**Reuses**: -
**Requirement**: PREV-07, PREV-08

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste com `IntersectionObserver` mockado: sem classe antes, `is-visible` após interseção e continua após sair
- [x] Com `matchMedia` reduzido: `is-visible` no primeiro render
- [x] Sem `IntersectionObserver`: `is-visible` no primeiro render
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(motion): entrada de seção ao rolar`

---

### T8: Campo de algarismos do hero

**Lane**: L
**What**: Portar `HeroBackdrop` (cor `--voice-core`, alfa ≤ 0.14, pausa fora da tela/aba oculta, quadro estático com movimento reduzido, nada sem contexto 2D).
**Where**: `src/components/motion/HeroBackdrop.tsx`
**Depends on**: None (fase anterior concluída)
**Reuses**: `rhema-data-landing/components/ui/HeroBackdrop.tsx`, `src/lib/motion/noise.ts`
**Requirement**: HERO-02, HERO-05, HERO-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste com `getContext` mockado e `matchMedia` reduzido: `requestAnimationFrame` não é chamado e `fillText` é chamado
- [x] Com `getContext` nulo: render sem erro
- [x] Canvas com `aria-hidden="true"`
- [x] Com `IntersectionObserver` reportando fora da tela: `cancelAnimationFrame` chamado
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(motion): campo de algarismos do hero`

---

### T9: Onda de maturidade

**Lane**: L
**What**: Criar `MaturityWave` (10 colunas: algarismos → barras de voz até o nível; faixa no fim; ciclo 9 s; ponteiro; metade das partículas < 768px).
**Where**: `src/components/motion/MaturityWave.tsx`
**Depends on**: T8
**Reuses**: Técnica de `VoiceWave` da Rhema, `noise.ts`
**Requirement**: HERO-03, HERO-04, HERO-05, HERO-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: com movimento reduzido desenha um quadro (`fillText` chamado com os nomes curtos das 10 dimensões passadas) e não chama `requestAnimationFrame`
- [x] Texto `sr-only` literal "Animação: dados de 10 dimensões se organizam em níveis de maturidade"
- [x] Com `getContext` nulo: render sem erro
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(motion): onda de maturidade do hero`

---

### T10: Etiqueta de exemplo

**Lane**: L
**What**: Criar `ExampleTag` com o texto "Exemplo ilustrativo".
**Where**: `src/components/landing/ExampleTag.tsx`
**Depends on**: T9
**Reuses**: -
**Requirement**: PREV-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste encontra o texto literal "Exemplo ilustrativo"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): etiqueta de exemplo ilustrativo`

---

### T11: Dados fictícios da prévia

**Lane**: L
**What**: Criar `REPORT_PREVIEW` ("Exemplo Indústria Ltda.", 10 dimensões com nomes de `SCREENER_CONTRACT`, níveis, score, estágio, insights, concorrentes diretos e indiretos), tipado a partir de `PortalDTO`.
**Where**: `src/lib/report-preview/fixture.ts`
**Depends on**: T10
**Reuses**: `src/lib/dto/portal.ts`, `src/lib/screener/contract.ts`
**Requirement**: PREV-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: `portalDTOSchema` aceita as partes correspondentes da fixture
- [x] 10 dimensões com ids iguais a `DIMENSION_IDS` e nomes iguais aos do contrato
- [x] Nenhum texto da fixture igual a "Empresa", "Cidade" ou "Telefone"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): dados fictícios da prévia do relatório`

---

### T12: Seção O que você recebe

**Lane**: L
**What**: Criar `ReportPreview` (`#relatorio`, quatro blocos em ordem com visual do portal + "O que isso significa" ≤ 45 palavras + `ExampleTag`, `Reveal`, CTA "Fazer meu diagnóstico" que foca `#name`).
**Where**: `src/components/landing/ReportPreview.tsx`
**Depends on**: T11
**Reuses**: Componentes do portal, `Reveal`, `VoiceMark`, `DiagnosLogo`
**Requirement**: PREV-01, PREV-02, PREV-03, PREV-04, PREV-05, PREV-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: `section#relatorio` com título "O que você recebe"
- [x] Os quatro títulos na ordem literal do PREV-02
- [x] Quatro "Exemplo ilustrativo"
- [x] Cada texto de significado com ≤ 45 palavras
- [x] `fetch` espionado não é chamado
- [x] Clique no CTA foca o elemento `#name` presente no documento
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): prévia do relatório com o que isso significa`

---

### T13: Hero e página inicial

**Lane**: L
**What**: Remontar `page.tsx`: hero com `HeroBackdrop`, `h1` com `.wave-text` em "dados já falam", provas curtas, `MaturityWave`, formulário inalterado à direita, link "O relatório" na barra, `ReportPreview`, "Como funciona" em lista com filete.
**Where**: `src/app/page.tsx`
**Depends on**: T12
**Reuses**: Formulário atual (lógica intocada)
**Requirement**: HERO-01, HERO-07, HERO-08, PREV-09, DS-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/page.test.tsx` existente verde sem mudar asserções de comportamento
- [x] Novo teste: `h1` com texto "Quanto os seus dados já falam?" e `span.wave-text` "dados já falam"
- [x] Novo teste: link "O relatório" com `href="#relatorio"`
- [x] Nenhum `.rd-eyebrow` na página
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `feat(landing): hero Diagnos com onda e prévia do relatório`

---

### T14: Estágio no portal

**Lane**: P
**What**: `StageHero` com papéis de cor, sem sombra e faixa em `.wave-text`.
**Where**: `src/components/portal/StageHero.tsx`
**Depends on**: None (fase anterior concluída)
**Reuses**: -
**Requirement**: PORT-01, PORT-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde
- [x] Novo: nome da faixa dentro de `.wave-text`; nenhum `class` com `shadow-`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): estágio no design Rhema`

---

### T15: Barras de maturidade

**Lane**: P
**What**: `MaturityBars` com papéis de cor e degradê da logo, sem sombra.
**Where**: `src/components/portal/MaturityBars.tsx`
**Depends on**: T14
**Reuses**: -
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde
- [x] Novo: nenhum `shadow-` nem hex fora do brand kit
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): barras de maturidade no design Rhema`

---

### T16: Radar

**Lane**: P
**What**: `RadarSpider` com `--color-primary` e degradê da logo.
**Where**: `src/components/portal/RadarSpider.tsx`
**Depends on**: T15
**Reuses**: -
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde
- [x] Novo: nenhum `shadow-`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): radar no design Rhema`

---

### T17: Insights

**Lane**: P
**What**: `InsightsBoard` com listas de filete e papéis de cor; títulos sem caixa-alta.
**Where**: `src/components/portal/InsightsBoard.tsx`
**Depends on**: T16
**Reuses**: -
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde
- [x] Novo: nenhum `shadow-` nem `uppercase`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): insights no design Rhema`

---

### T18: Concorrentes

**Lane**: P
**What**: `CompetitorsGrid` com cartões de filete, sem sombra e títulos sem caixa-alta.
**Where**: `src/components/portal/CompetitorsGrid.tsx`
**Depends on**: T17
**Reuses**: -
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde
- [x] Novo: nenhum `shadow-` nem `uppercase`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): concorrentes no design Rhema`

---

### T19: Respostas

**Lane**: P
**What**: `AnswersTable` com papéis de cor.
**Where**: `src/components/portal/AnswersTable.tsx`
**Depends on**: T18
**Reuses**: -
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde
- [x] Novo: nenhum `shadow-`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): tabela de respostas no design Rhema`

---

### T20: Análise pendente

**Lane**: P
**What**: `AnalysisPlaceholder` com papéis de cor e `VoiceMark`.
**Where**: `src/components/portal/AnalysisPlaceholder.tsx`
**Depends on**: T19
**Reuses**: `VoiceMark`
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Novo `AnalysisPlaceholder.test.tsx`: renderiza e não tem `shadow-`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): aviso de análise pendente no design Rhema`

---

### T21: Fontes de mercado

**Lane**: P
**What**: `SourcesList` com papéis de cor.
**Where**: `src/components/portal/SourcesList.tsx`
**Depends on**: T20
**Reuses**: -
**Requirement**: PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Novo `SourcesList.test.tsx`: renderiza links e não tem `shadow-`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(portal): lista de fontes no design Rhema`

---

### T22: Página do portal

**Lane**: P
**What**: `DiagnosticPortal` com a nova barra, seções em `section-y`/filetes e sem `shadow-`/hex soltos.
**Where**: `src/components/portal/DiagnosticPortal.tsx`
**Depends on**: T21
**Reuses**: -
**Requirement**: PORT-02, PORT-03, PORT-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente verde (inclui ocultação de PII, fontes e próximos passos)
- [x] Novo: logo "Diagnos by Rhema Data" presente; nenhum `shadow-`
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `style(portal): página do diagnóstico no design Rhema`

---

### T23: Wizard

**Lane**: W
**What**: `/diagnostico`: cabeçalho com `VoiceMark` + "Etapa X de Y" + barra de 1px, opções como linhas, sucesso com `.wave-text`; só apresentação.
**Where**: `src/app/diagnostico/page.tsx`
**Depends on**: None (fase anterior concluída)
**Reuses**: `VoiceMark`
**Requirement**: WIZ-01, WIZ-02, WIZ-03, WIZ-04, DS-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/diagnostico/page.test.tsx` existente verde sem mudar asserções de comportamento
- [x] Novo: texto "Etapa 1 de" presente e nenhum `.rd-eyebrow`
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `style(wizard): questionário no design Rhema`

---

### T24: Lista de leads

**Lane**: W
**What**: `/admin`: hex soltos → papéis/tokens; pílulas com contraste ≥ 4.5:1.
**Where**: `src/app/admin/page.tsx`
**Depends on**: T23
**Reuses**: -
**Requirement**: ADM-01, ADM-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/admin/page.test.tsx` verde
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(admin): lista de leads no design Rhema`

---

### T25: Fila

**Lane**: W
**What**: `/admin/fila`: hex soltos → papéis/tokens.
**Where**: `src/app/admin/fila/page.tsx`
**Depends on**: T24
**Reuses**: -
**Requirement**: ADM-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Novo `src/app/admin/fila/page.test.tsx`: renderiza com fetch mockado e mostra a logo
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(admin): fila no design Rhema`

---

### T26: Revisão do perfil

**Lane**: W
**What**: `/admin/leads/[leadId]/perfil`: hex soltos → papéis/tokens.
**Where**: `src/app/admin/leads/[leadId]/perfil/page.tsx`
**Depends on**: T25
**Reuses**: -
**Requirement**: ADM-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes existentes da página (se houver) verdes; senão novo teste de render com fetch mockado mostrando a logo
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(admin): revisão do perfil no design Rhema`

---

### T27: Componentes do admin

**Lane**: W
**What**: `admin/components.tsx`: hex soltos → papéis/tokens.
**Where**: `src/app/admin/components.tsx`
**Depends on**: T26
**Reuses**: -
**Requirement**: ADM-01, ADM-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `src/app/admin/components.test.tsx` verde
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(admin): componentes do painel no design Rhema`

---

### T28: Editor do perfil

**Lane**: W
**What**: `BusinessProfileEditor`: hex soltos → papéis/tokens.
**Where**: `src/components/admin/BusinessProfileEditor.tsx`
**Depends on**: T27
**Reuses**: -
**Requirement**: ADM-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] `BusinessProfileEditor.test.tsx` verde
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(admin): editor do perfil no design Rhema`

---

### T29: Portal do gerente

**Lane**: W
**What**: `/admin/leads/[leadId]`: tokens `rhema-*` → papéis.
**Where**: `src/app/admin/leads/[leadId]/page.tsx`
**Depends on**: T28
**Reuses**: -
**Requirement**: ADM-01, PORT-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes existentes verdes; novo teste de render mostra a logo
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(admin): portal do gerente no design Rhema`

---

### T30: Brand kit

**Lane**: W
**What**: `/brandkit` mostra logo Diagnos, tokens, tipografia e botões novos.
**Where**: `src/app/brandkit/page.tsx`
**Depends on**: T29
**Reuses**: -
**Requirement**: BRAND-01, DS-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Novo `src/app/brandkit/page.test.tsx`: logo e os hex de DS-01 presentes
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `docs(brand): brand kit com a identidade Diagnos`

---

### T31: Créditos

**Lane**: W
**What**: `/creditos` com papéis de cor.
**Where**: `src/app/creditos/page.tsx`
**Depends on**: T30
**Reuses**: -
**Requirement**: ADM-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Novo `src/app/creditos/page.test.tsx`: renderiza com a logo
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `style(ui): página de créditos no design Rhema`

---

### T32: Guardas do design system

**Lane**: F
**What**: Teste que varre `src/` e garante DS-03 (sem as três fontes), DS-06 (sem `rd-eyebrow` em landing, wizard e portal) e PORT-01 (sem `shadow-` nos componentes do portal).
**Where**: `src/app/design-system.test.ts`
**Depends on**: None (fase anterior concluída)
**Reuses**: -
**Requirement**: DS-03, DS-06, PORT-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste falha se uma das strings proibidas voltar (verificado injetando uma ocorrência temporária)
- [x] Suíte completa verde
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: unit
**Gate**: build

**Commit**: `test(ui): guardas do design system`

---

### T33: Decisão de projeto

**Lane**: F
**What**: Registrar AD-035 (design system Rhema, Poppins+Inter, motion só canvas/CSS, onda só como voz/dados) e o handoff.
**Where**: `.specs/STATE.md`
**Depends on**: T32
**Reuses**: -
**Requirement**: DS-01

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] AD-035 presente e `validate_state.py` sem erro estrutural
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test && npm run build`

**Tests**: none
**Gate**: build

**Commit**: `docs(specs): AD-035 design system Rhema no Diagnos`

---

### T34: Pílula, painel de lista e estados testáveis no CSS

**Lane**: F
**What**: Em `globals.css`: `.rd-toolbar-wrap`/`.rd-toolbar` como pílula flutuante (sticky, `rounded-full`, filete ink/12, fundo `sheet` translúcido, desfoque e a sombra do menu da Rhema); nova `.rd-listbox` (painel flutuante, até 15rem, rolagem própria); `.rd-input--chevron` com a mesma seta do select. Em `globals.test.ts`: `.reveal` (16px, 0.6–0.9s), `.rd-option[data-selected]` e contraste ≥ 4.5:1 de cada pílula de status.
**Where**: `src/app/globals.css`
**Depends on**: None (fase anterior concluída)
**Reuses**: Navbar da Rhema
**Requirement**: NAV-01, SEL-01, SEL-02, PREV-07, WIZ-02, ADM-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Testes novos de `.reveal`, `.rd-option[data-selected="true"]` e contraste das pílulas passam
- [x] `.rd-listbox` sem `height` fixa e com `max-height: 15rem`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `style(ui): menu em pílula, painel de lista e chevron dos campos de busca`

---

### T35: Barra em pílula e rodapé sem atribuição

**Lane**: F
**What**: `Toolbar` usa a pílula; `SiteFooter` sem o link Créditos e sem a linha Localidades (AD-036). Teste LOC-12 do rodapé substituído pela asserção de ausência, porque o requisito foi revogado pelo dono.
**Where**: `src/app/components/PageShell.tsx`
**Depends on**: T34
**Reuses**: -
**Requirement**: NAV-01, BRAND-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: barra com `rounded-full`
- [x] Teste: rodapé sem "Créditos" e sem "Localidades"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ui): barra em pílula e rodapé sem créditos`

---

### T36: Lista de busca sem corte

**Lane**: F
**What**: `SearchableCombobox`: lista em `.rd-listbox` (não `rd-input`), seta à direita, cores por papéis.
**Where**: `src/app/components/SearchableCombobox.tsx`
**Depends on**: T35
**Reuses**: -
**Requirement**: SEL-01, SEL-02, SEL-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: listbox aberta não tem `rd-input` e tem `rd-listbox`
- [x] Teste: seta presente
- [x] Suíte existente verde
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(form): lista de busca sem corte e com seta`

---

### T37: Lista de países sem corte

**Lane**: F
**What**: `CountrySelect`: mesma correção do T36.
**Where**: `src/app/components/CountrySelect.tsx`
**Depends on**: T36
**Reuses**: -
**Requirement**: SEL-01, SEL-02, SEL-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: listbox aberta tem `rd-listbox` e não `rd-input`
- [x] Teste: seta presente
- [x] Suíte existente verde
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(form): lista de países sem corte e com seta`

---

### T38: Faixa de indicadores reutilizável

**Lane**: F
**What**: Extrair a faixa de 4 indicadores do portal para `KpiStrip` (mesmo markup e textos).
**Where**: `src/components/portal/KpiStrip.tsx`
**Depends on**: T37
**Reuses**: `DiagnosticPortal.tsx` (bloco de indicadores)
**Requirement**: PREV-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: 4 rótulos literais e valores calculados (dimensões em risco ≤ 2, maior lacuna, avançadas ≥ 3, desequilíbrio Sim/Não)
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `refactor(portal): faixa de indicadores reutilizável`

---

### T39: Portal usa a faixa de indicadores

**Lane**: F
**What**: `DiagnosticPortal` passa a renderizar `KpiStrip`.
**Where**: `src/components/portal/DiagnosticPortal.tsx`
**Depends on**: T38
**Reuses**: `KpiStrip`
**Requirement**: PORT-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte existente do portal verde sem mudar asserções
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `refactor(portal): usa KpiStrip no relatório`

---

### T40: Fixture com desequilíbrio

**Lane**: F
**What**: Adicionar `imbalance` (regra do contrato: diferença > 3 níveis) ao `REPORT_PREVIEW`.
**Where**: `src/lib/report-preview/fixture.ts`
**Depends on**: T39
**Reuses**: -
**Requirement**: PREV-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: `imbalance` igual a `max - min > 3` dos níveis
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): desequilíbrio na fixture da prévia`

---

### T41: Prévia na ordem do relatório

**Lane**: F
**What**: `ReportPreview` com as 5 seções na ordem do portal, numeradas, divisão clara, índice fixo no desktop, sem texto de posicionamento.
**Where**: `src/components/landing/ReportPreview.tsx`
**Depends on**: T40
**Reuses**: Componentes do portal, `KpiStrip`
**Requirement**: PREV-01, PREV-02, PREV-03, PREV-04, PREV-05, PREV-06, PREV-07, PREV-10, PREV-11

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: 5 títulos na ordem, números 01–05, 5 etiquetas, ≥ 5 `.reveal`, índice com 5 links para âncoras, ausência do texto de posicionamento, CTA foca `#name`, sem `fetch`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): prévia do relatório na ordem do portal do cliente`

---

### T42: Landing: ordem, Como funciona e CTA do menu

**Lane**: F
**What**: `page.tsx`: Como funciona no formato original com estilos novos e antes da prévia; CTA em pílula no menu; placeholder do Cargo com a cor dos demais.
**Where**: `src/app/page.tsx`
**Depends on**: T41
**Reuses**: Layout original de Como funciona
**Requirement**: HOW-01, HOW-02, HOW-03, NAV-02, SEL-02, HERO-07

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: `#como-funciona` antes de `#relatorio`
- [x] Teste: 01/02/03 e títulos originais
- [x] Teste: CTA "Fazer diagnóstico" foca `#name`
- [x] Suíte existente da landing verde
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `feat(landing): como funciona antes da prévia e CTA no menu`

---

### T43: Aba oculta no campo de algarismos

**Lane**: F
**What**: Teste: com `document.hidden = true` e `visibilitychange`, `HeroBackdrop` cancela o quadro e não pede outro.
**Where**: `src/components/motion/HeroBackdrop.test.tsx`
**Depends on**: T42
**Reuses**: `canvas-test-env.ts`
**Requirement**: HERO-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste novo passa e falha se `!document.hidden` for removido
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `test(motion): aba oculta pausa o campo de algarismos`

---

### T44: Aba oculta na onda de maturidade

**Lane**: F
**What**: Mesmo teste do T43 para `MaturityWave`.
**Where**: `src/components/motion/MaturityWave.test.tsx`
**Depends on**: T43
**Reuses**: `canvas-test-env.ts`
**Requirement**: HERO-09

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste novo passa e falha se `!document.hidden` for removido
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `test(motion): aba oculta pausa a onda de maturidade`

---

### T45: Rótulos de metodologia do portal

**Lane**: F
**What**: Adicionar `PORTAL_INDEX_LABEL` ("Índice de Maturidade Rhema") e `PORTAL_SCALE_LEGEND` ("Escala de níveis: …", do contrato) sem DAMA-DMBOK; manter as constantes do PDF.
**Where**: `src/lib/maturity/methodology.ts`
**Depends on**: None (fase anterior concluída)
**Reuses**: `SCALE_LEGEND`
**Requirement**: PORT-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: valores literais das duas constantes e ausência de "DMBOK"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(portal): rótulos de metodologia do portal sem DAMA-DMBOK`

---

### T46: Estágio sem onda

**Lane**: F
**What**: `StageHero`: nome da faixa em cor sólida (`stage.cor`), sem `.wave-text`; rótulo `PORTAL_INDEX_LABEL`.
**Where**: `src/components/portal/StageHero.tsx`
**Depends on**: T45
**Reuses**: -
**Requirement**: PORT-02, PORT-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: faixa sem `.wave-text`, com a cor do estágio
- [x] Teste: rótulo "Índice de Maturidade Rhema"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(portal): estágio em cor sólida, sem onda`

---

### T47: Barras sólidas

**Lane**: F
**What**: `MaturityBars`: barras em `var(--color-primary)` sólido e risco em vermelho sólido; legenda `PORTAL_SCALE_LEGEND`.
**Where**: `src/components/portal/MaturityBars.tsx`
**Depends on**: T46
**Reuses**: -
**Requirement**: PORT-05, PORT-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: nenhuma barra com `gradient` no `background`
- [x] Teste: legenda sem DAMA-DMBOK
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(portal): barras de maturidade em cor sólida`

---

### T48: Legenda da onda sem sobreposição

**Lane**: F
**What**: `MaturityWave`: rótulos alternam em duas linhas quando algum não cabe na coluna.
**Where**: `src/components/motion/MaturityWave.tsx`
**Depends on**: T47
**Reuses**: -
**Requirement**: HERO-10

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: em largura estreita os rótulos de colunas vizinhas ficam em linhas diferentes e nenhum par na mesma linha se sobrepõe
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(motion): legenda da onda em duas linhas sem sobreposição`

---

### T49: Prévia com radar e barras do portal

**Lane**: F
**What**: `ReportPreview`: seção 02 com os painéis "Radar de maturidade" e "Barras de maturidade", empilhados.
**Where**: `src/components/landing/ReportPreview.tsx`
**Depends on**: T48
**Reuses**: Layout do `DiagnosticPortal`
**Requirement**: PREV-12

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: os dois títulos dentro da seção 02, radar antes das barras
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): prévia com radar e barras como no portal`

---

### T50: Uma menção ao DAMA-DMBOK no relatório

**Lane**: F
**What**: Teste do `DiagnosticPortal` público: "DAMA-DMBOK" aparece uma única vez, na nota metodológica.
**Where**: `src/components/portal/DiagnosticPortal.test.tsx`
**Depends on**: T49
**Reuses**: -
**Requirement**: PORT-06

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste novo passa e falha se o rótulo antigo voltar ao `StageHero`
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `test(portal): uma única menção ao DAMA-DMBOK no relatório do cliente`

---

### T51: Insights com cor e hover

**Lane**: F
**What**: `InsightsBoard`: ícone com as cores da prioridade e estado de hover em todos os cartões; cursor de clique só nos que filtram.
**Where**: `src/components/portal/InsightsBoard.tsx`
**Depends on**: None (fase anterior concluída)
**Reuses**: Cores das `rd-pill--*`
**Requirement**: INS-01, INS-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: ícone de cada prioridade com as classes de cor literais
- [x] Teste: todos os cartões com `hover:bg-bg-surface`; `cursor-pointer` só com filtro
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(portal): ícone dos insights na cor da prioridade e hover em todos`

---

### T52: Legenda da onda legível em qualquer largura

**Lane**: F
**What**: `MaturityWave`: fonte da legenda ajustada (9.5–13px), alternância só quando precisa, números 1–10 e legenda em texto abaixo de 768px, barras e algarismos com opacidade ≤ 0.65.
**Where**: `src/components/motion/MaturityWave.tsx`
**Depends on**: T51
**Reuses**: -
**Requirement**: HERO-11, HERO-12, HERO-13

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: fonte maior em largura maior e cabendo nas colunas
- [x] Teste: abaixo de 768px números 1–10 no canvas e legenda em texto com os 10 nomes
- [x] Teste: nenhum `globalAlpha` de barra/algarismo acima de 0.65
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(motion): legenda da onda ajustada à largura e animação translúcida`

---

### T53: Menu hambúrguer e logo Rhema com link

**Lane**: F
**What**: `Toolbar`: prop `links` com navegação inline a partir de 1024px e menu hambúrguer abaixo; `SiteFooter`: logo Rhema com link para rhemadata.com.
**Where**: `src/app/components/PageShell.tsx`
**Depends on**: T52
**Reuses**: Menu móvel da Rhema
**Requirement**: NAV-03, BRAND-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: botão Abrir menu com `aria-expanded`, painel com todos os links, Esc e clique fecham
- [x] Teste: logo Rhema com `href` https://rhemadata.com, `target=_blank` e `rel`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(ui): menu hambúrguer e logo da Rhema com link para o site`

---

### T54: Landing usa os links do menu

**Lane**: F
**What**: `page.tsx` passa Como funciona, O relatório e Painel gerencial em `links`; CTA continua visível.
**Where**: `src/app/page.tsx`
**Depends on**: T53
**Reuses**: -
**Requirement**: NAV-03

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Suíte da landing verde; link O relatório continua com `href=#relatorio`
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(landing): links do menu no hambúrguer em telas menores`

---

### T55: Fontes recolhidas e voltar compacto no portal

**Lane**: F
**What**: `DiagnosticPortal`: fontes do gerente atrás de "Mostrar fontes (N)"; voltar ao painel só com ícone abaixo de 640px.
**Where**: `src/components/portal/DiagnosticPortal.tsx`
**Depends on**: T54
**Reuses**: -
**Requirement**: PORT-07, NAV-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: fontes ocultas até clicar, rótulo alterna, `aria-expanded`
- [x] Teste: link voltar com nome acessível "Voltar ao painel"
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `feat(portal): botão para mostrar e esconder as fontes do gerente`

---

### T56: Voltar compacto na fila

**Lane**: F
**What**: `/admin/fila`: voltar ao painel só com ícone abaixo de 640px, nome acessível mantido.
**Where**: `src/app/admin/fila/page.tsx`
**Depends on**: T55
**Reuses**: -
**Requirement**: NAV-04

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: link com nome acessível "Voltar ao painel" e texto em `hidden sm:inline`
- [x] Gate check passes: `npm run typecheck && npm run lint && npm run test`

**Tests**: unit
**Gate**: full

**Commit**: `fix(admin): voltar ao painel compacto no celular`

---

### T57: Teto de opacidade também nas barras do fundo

**Lane**: F
**What**: Teste do `HeroBackdrop` mede `globalAlpha` também no `fill` das barras.
**Where**: `src/components/motion/HeroBackdrop.test.tsx`
**Depends on**: T56
**Reuses**: -
**Requirement**: HERO-02

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste falha com `MAX_ALPHA` 0.4
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `test(motion): teto de opacidade também nas barras do fundo`

---

### T58: Cor sólida da barra de risco

**Lane**: F
**What**: Teste do `MaturityBars` afirma `var(--color-error)` na barra de risco.
**Where**: `src/components/portal/MaturityBars.test.tsx`
**Depends on**: T57
**Reuses**: -
**Requirement**: PORT-05

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [ ] Teste afirma a cor literal da barra de risco
- [ ] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `test(portal): cor sólida da barra de risco`

---

### T59: Legenda menor e marcador de risco dentro da coluna

**Lane**: F
**What**: `MaturityWave`: legenda entre 9px e 11px; "maior risco" em 9px, quebrando em duas linhas quando não cabe na coluna.
**Where**: `src/components/motion/MaturityWave.tsx`
**Depends on**: T58
**Reuses**: -
**Requirement**: HERO-11, HERO-14

**Tools**:

- MCP: NONE
- Skill: NONE

**Done when**:

- [x] Teste: tamanho da legenda entre 9 e 11px, 11px na maior largura
- [x] Teste: marcador em 9px e mais estreito que a coluna; em coluna estreita sai em duas linhas
- [x] Gate check passes: `npx vitest run <teste da task> && npm run typecheck`

**Tests**: unit
**Gate**: quick

**Commit**: `fix(motion): legenda menor e marcador de risco dentro da coluna`

---
