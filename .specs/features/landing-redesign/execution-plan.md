# Plano de execução — Diagnos by Rhema Data

Spec única: `.specs/features/landing-redesign/` (prefixos `BRAND-`, `DS-`, `HERO-`, `PREV-`, `WIZ-`, `PORT-`, `ADM-`).

## 0. Regras para quem executa (leia antes de qualquer lane)

1. Branch de integração: `feat/landing-redesign` (de `origin/dev`), worktree `~/orca/workspaces/diagnos-data-app/landing-redesign`. Cada lane trabalha na própria worktree `~/orca/workspaces/diagnos-data-app/landing-redesign-lane-<x>`, branch `feat/landing-redesign-<x>`, criada do head atual de `feat/landing-redesign`. Nada de push; nada de PR.
2. Uma lane só edita os arquivos da sua tabela (§2) e os `*.test.ts(x)` ao lado deles. Precisa de outro arquivo? Pare e reporte.
3. Leia `AGENTS.md`, `spec.md` e `design.md` antes de codar. Referência visual obrigatória: `~/orca/workspaces/rhema-data-landing/feature-new-designer/DESIGN.md` e `app/globals.css` (só leitura).
4. Feature só de apresentação: não mude rotas, serviços, repositórios, DTOs, schemas, chamadas `fetch`/`submit*`, estado de formulário nem textos de rótulo usados nos testes.
5. Use os papéis de cor (`text-ink`, `text-ink/70`, `text-heading`, `text-accent`, `bg-action`, `text-on-action`, `bg-bg-surface`, `border-ink/15`). Nada de `shadow-*`, hex solto, `uppercase` em títulos, gradiente de fundo, blur ou brilho. Poppins em títulos (`font-poppins`), Inter no corpo.
6. Componentes de canvas: DPR máx. 2, pausa fora da tela e com aba oculta, quadro estático com `prefers-reduced-motion`, retorno silencioso sem contexto 2D. Nos testes, mock de `HTMLCanvasElement.prototype.getContext`, `matchMedia`, `IntersectionObserver` e `requestAnimationFrame`.
7. Testes de componente com `// @vitest-environment jsdom` no topo. Textos e valores da spec são asseridos como literais.
8. Um commit por task, mensagem da task (Conventional Commits) com a linha `Co-Authored-By` exigida; marque os checkboxes da task no mesmo commit.
9. Gate de task: `npx vitest run <teste> && npm run typecheck`. Gate de fim de lane: `npm run typecheck && npm run lint && npm run test`.

## 1. Contratos compartilhados (entregues pela lane F, usados pelas demais)

| Contrato | Arquivo | Interface |
| --- | --- | --- |
| Tokens e classes | `src/app/globals.css` | Ver `design.md` › Tokens e base |
| Logo | `src/app/components/DiagnosLogo.tsx` | `DiagnosLogo({ size?: "sm" \| "md" \| "lg"; className?: string })` |
| Barra/rodapé | `src/app/components/PageShell.tsx` | `Toolbar`, `SiteFooter`, `PageShell`, `Icon` (assinaturas atuais mantidas) |
| Ruído | `src/lib/motion/noise.ts` | `hash(n: number): number`, `smoothstep(a: number, b: number, x: number): number` |
| Marca de voz | `src/components/motion/VoiceMark.tsx` | `VoiceMark({ className?: string })` |
| Entrada | `src/components/motion/Reveal.tsx` | `Reveal({ children, delay?: number, as?: "div" \| "section", className?: string })` |

## 2. Lanes

| Lane | Fase | Tasks | Arquivos | Depende de |
| --- | --- | --- | --- | --- |
| F | 1 | T1–T7 | `src/lib/motion/noise.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/components/DiagnosLogo.tsx`, `src/app/components/PageShell.tsx`, `src/components/motion/VoiceMark.tsx`, `src/components/motion/Reveal.tsx` | — |
| L | 2 | T8–T13 | `src/components/motion/HeroBackdrop.tsx`, `src/components/motion/MaturityWave.tsx`, `src/components/landing/ExampleTag.tsx`, `src/lib/report-preview/fixture.ts`, `src/components/landing/ReportPreview.tsx`, `src/app/page.tsx` | F |
| P | 3 | T14–T22 | `src/components/portal/{StageHero,MaturityBars,RadarSpider,InsightsBoard,CompetitorsGrid,AnswersTable,AnalysisPlaceholder,SourcesList,DiagnosticPortal}.tsx` | F |
| W | 4 | T23–T31 | `src/app/diagnostico/page.tsx`, `src/app/admin/page.tsx`, `src/app/admin/fila/page.tsx`, `src/app/admin/leads/[leadId]/perfil/page.tsx`, `src/app/admin/components.tsx`, `src/components/admin/BusinessProfileEditor.tsx`, `src/app/admin/leads/[leadId]/page.tsx`, `src/app/brandkit/page.tsx`, `src/app/creditos/page.tsx` | F |
| F | 5 | T32–T33 | `src/app/design-system.test.ts`, `.specs/STATE.md` | L, P, W integradas |

Ondas: **1** lane F (T1–T7) → merge em `feat/landing-redesign` → **2** lanes L, P e W em paralelo → merges → **3** lane F (T32–T33) → revisão, teste, evidências.

## 3. Evidências (tester)

Capturas em `.specs/features/landing-redesign/evidence/` a 1280×800 e 390×844: `/`, `/#relatorio`, `/diagnostico` (uma etapa de perfil e uma de dimensão), `/r/<token>` de um lead local, `/admin`, `/admin/fila`. Uma captura de `/` com `prefers-reduced-motion: reduce`. Checagem de rolagem horizontal a 360px nas telas públicas.
