# Diagnos by Rhema Data — Design

**Spec**: `.specs/features/landing-redesign/spec.md`
**Status**: Approved

---

## Architecture Overview

Feature só de apresentação. Nenhuma rota, serviço, repositório, DTO ou migration muda (conforma ADR-007 e todas as ADs ativas; nenhuma AD é substituída).

A abordagem escolhida, entre três, é **tokens primeiro, com apelidos `rd-*`**:

| Abordagem | Como | Por que não / por que sim |
| --- | --- | --- |
| **A. Tokens da Rhema + `rd-*` reestilizadas (escolhida)** | `globals.css` recebe os tokens e papéis de cor da Rhema; as classes `rd-*` e os tokens `rhema-*` antigos passam a apontar para os novos valores; telas públicas são retocadas em seguida | Muda o app inteiro de uma vez sem reescrever as ≈200 ocorrências; cada tela é retocada em lane própria |
| B. Reescrever cada tela com utilitários `text-ink`/`bg-action` e apagar `rd-*` | Migração completa | Diff enorme, alto risco de regressão nos testes do wizard e do admin |
| C. Pacote de design compartilhado entre os dois repos | Biblioteca publicada | Infra nova (registry privado, versionamento) sem ganho imediato |

Motion: **canvas 2D sem dependência nova** (mesma técnica do `HeroBackdrop`/`VoiceWave` da Rhema), entradas de seção com CSS + `IntersectionObserver`. framer-motion não entra.

```mermaid
graph TD
  G[globals.css: tokens Rhema, tone roles, rd-* apelidos, wave-text, hero-rise, voice-mark, reveal] --> L[layout.tsx: next/font Poppins+Inter, metadata Diagnos]
  N[lib/motion/noise.ts] --> HB[HeroBackdrop canvas]
  N --> MW[MaturityWave canvas]
  C[SCREENER_CONTRACT dimensões] --> MW
  DL[DiagnosLogo SVG] --> PS[PageShell: Toolbar + SiteFooter]
  PS --> P1[/ landing/]
  PS --> P2[/diagnostico/]
  PS --> P3[/admin, /admin/fila, /admin/leads/.../]
  PS --> P4[/r/token via DiagnosticPortal/]
  F[report-preview fixture] --> RP[ReportPreview]
  PC[Componentes do portal: RadarSpider, MaturityBars, InsightsBoard, CompetitorsGrid, StageHero] --> RP
  PC --> P4
  RV[Reveal] --> RP
  HB --> P1
  MW --> P1
  RP --> P1
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Tokens, `tone-*`, `.wave-text`, `hero-rise`, `voice-mark` | `~/orca/workspaces/rhema-data-landing/feature-new-designer/app/globals.css` | Copiar só o tema claro (dark fica fora) |
| `HeroBackdrop` | `rhema-data-landing/.../components/ui/HeroBackdrop.tsx` | Copiar; sem `MutationObserver` de tema |
| `hash`, `smoothstep` | `rhema-data-landing/.../lib/noise.ts` | Copiar para `src/lib/motion/noise.ts` |
| `VoiceMark` | `rhema-data-landing/.../components/ui/VoiceMark.tsx` | Copiar; usado no CTA da prévia e no progresso do wizard |
| `VoiceWave` (ritmo de fala, dados → barras) | `rhema-data-landing/.../components/ui/VoiceWave.tsx` | Referência de técnica para `MaturityWave` (loop, resize, `IntersectionObserver`, movimento reduzido) |
| Portal UI | `src/components/portal/*.tsx` | Reusados pela prévia com dados fictícios; props não mudam |
| `PageShell`, `Toolbar`, `SiteFooter`, `Icon` | `src/app/components/PageShell.tsx` | `Brand` passa a ser `DiagnosLogo`; rodapé com logo Rhema |
| Contrato do questionário | `src/lib/screener/contract.ts` (`SCREENER_CONTRACT`) | Nomes das 10 dimensões na `MaturityWave` e na fixture |
| Logo Rhema | `public/rhemadata-logo.png` | Rodapé |

### Integration Points

| System | Integration Method |
| --- | --- |
| Formulário de cadastro (`src/app/page.tsx`) | Inalterado; só a moldura do hero e as seções em volta mudam |
| Wizard (`src/app/diagnostico/page.tsx`) | Só classes e marcação de progresso; estado e envio intocados |
| Portal (`DiagnosticPortal`) | Só estilos; `stripPii` e DTO intocados |

---

## Components

### Tokens e base (`src/app/globals.css`)
- **Purpose**: design system da Rhema como fonte única de estilo.
- **Interfaces**: variáveis `--color-bg|bg-surface|bg-elevated|fg|primary|primary-deep|secondary-deep`; papéis `--ink|--heading|--accent|--action|--action-hover|--on-action|--voice-core|--voice-tip` em `:root`/`.tone-*`; utilitários Tailwind `text-ink`, `text-heading`, `text-accent`, `bg-action`, `text-on-action`, `bg-sheet`; classes `.tone`, `.wave-text`, `.hero-rise`, `.voice-mark`, `.reveal`/`.is-visible`, `section-y`.
- **Apelidos**: `--color-rhema-institutional` → `#3B1F6B`, `--color-rhema-primary` → `#4A2C7D`, `--color-rhema-lavender*` → filetes `ink/15`, `--color-rhema-offwhite` → `#F8F7FC`. `rd-btn` (0.75rem, sem sombra, sem translate), `rd-btn-ghost` = botão secundário Rhema, `rd-card` (filete 1px `ink/15`, fundo `bg`, raio 1.5rem, sem sombra), `rd-option` (linha selecionável), `rd-input` (raio 0.75rem, foco com contorno `accent`), `rd-eyebrow` mantida só para o admin. Classes legadas sem uso público (`card-premium`, `glass-panel`, `double-bezel`, `noise-overlay`, `animate-glow`) perdem sombra/brilho.
- **Reuses**: `rhema-data-landing/app/globals.css`.

### `layout.tsx`
- Poppins (400–700) e Inter (400–600) via `next/font/google` com `variable: --font-poppins/--font-inter`; remove os `<link>` do Google Fonts; `metadata.title` = "Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados".

### `src/lib/motion/noise.ts`
- `hash(n: number): number` (0–1, determinístico) e `smoothstep(a, b, x): number`.

### `DiagnosLogo` (`src/app/components/DiagnosLogo.tsx`)
- **Purpose**: logo do produto.
- **Interfaces**: `DiagnosLogo({ size?: "sm" | "md" | "lg"; className?: string })`. SVG inline `role="img"` `aria-label="Diagnos by Rhema Data"`: marca de 5 barras com alturas 30/48/66/84/100% (níveis 1→5), cantos 2px, degradê vertical `#9682BD → #3B1F6B`; ao lado "Diagnos" (Poppins 600, `heading`, -0.032em) e, alinhado à base, "by Rhema Data" (Inter 500, 0.4× o corpo, `ink/60`). Texto em `<text>` dentro do SVG não; usa HTML (`<span>`) ao lado do `<svg>` para herdar `next/font`.
- **Reuses**: degradê da `.wave-text`.

### `PageShell` (`src/app/components/PageShell.tsx`)
- `Toolbar` usa `DiagnosLogo` (link para `/`); barra fixa no fundo `bg`, filete inferior `ink/10`.
- `SiteFooter`: logo Rhema (`/rhemadata-logo.png`, largura 111) + "Diagnos é um produto Rhema Data" + copyright.

### `HeroBackdrop` (`src/components/motion/HeroBackdrop.tsx`)
- Canvas de algarismos com faixa diagonal que os vira barras; cor `--voice-core`; opacidade de glifo ≤ 0.14; sem loop com movimento reduzido (desenha `STILL_TIME`); pausa fora da tela/aba oculta; sem contexto 2D → retorna sem desenhar.

### `MaturityWave` (`src/components/motion/MaturityWave.tsx`)
- **Purpose**: motion principal do hero: dados viram diagnóstico.
- **Interfaces**: `MaturityWave({ dimensions: { id: string; nome: string }[]; levels: number[]; band: string; className?: string })`.
- **Cena (ciclo 9 s)**: 0–2.5 s algarismos soltos em 10 colunas escorrem e se alinham; 2.5–5 s cada coluna vira uma pilha de barras de voz que sobe até `levels[i]` (1–5) com ondulação de fala (mesma função `phrase` da `VoiceWave`); 5–8 s barras estáveis respirando, rótulo curto da dimensão abaixo de cada coluna e a faixa (`band`) acima em `.wave-text`-like (canvas com o degradê); 8–9 s dissolve em algarismos. Ponteiro (só `pointer: fine`) levanta as barras num raio de 110px. Abaixo de 768px: rótulos ocultos e metade das partículas.
- **Acessibilidade**: canvas `aria-hidden`; `<p className="sr-only">` com a descrição do HERO-03.
- **Reuses**: técnica de `VoiceWave`, `noise.ts`.

### `VoiceMark` (`src/components/motion/VoiceMark.tsx`)
- Cinco barras CSS animadas (`.voice-mark`); `aria-hidden`.

### `Reveal` (`src/components/motion/Reveal.tsx`)
- `Reveal({ children, delay?: number, as?: "div" | "section" })`: adiciona `.is-visible` uma vez ao entrar na tela (`IntersectionObserver`, `threshold 0.2`); com movimento reduzido ou sem `IntersectionObserver`, nasce visível.

### Fixture da prévia (`src/lib/report-preview/fixture.ts`)
- `REPORT_PREVIEW: { empresa: string; segmento: string; cidade: string; dimensions: PortalDimension[]; score; stage; insights; competitors: { diretos; indiretos } }` com nomes das dimensões vindos de `SCREENER_CONTRACT` e valores fixos; tipado pelos tipos exportados dos componentes do portal / `PortalDTO` (sem tipo manual duplicado: `Pick<PortalDTO, ...>`).

### `ReportPreview` (`src/components/landing/ReportPreview.tsx`)
- Seção `id="relatorio"`, título "O que você recebe", subtítulo sobre o porquê ("Sem um diagnóstico, investimento em dados vira aposta…").
- Quatro blocos alternando visual/texto (desktop 7/5 colunas; mobile empilhado), cada um em `Reveal`, com `ExampleTag` ("Exemplo ilustrativo") e "O que isso significa" (≤ 45 palavras):
  1. "Maturidade em 10 dimensões" — `RadarSpider` + `MaturityBars`.
  2. "Insights de melhoria priorizados" — `InsightsBoard`.
  3. "Análise de concorrentes" — `CompetitorsGrid` (diretos e indiretos).
  4. "Posicionamento no setor" — cartão do estágio CMMI (`StageHero` compacto) + leitura frente aos concorrentes mapeados.
- Molduras do visual como "folha do relatório": painel `bg-surface`, raio 1.5rem, filete `ink/15`, cabeçalho com `DiagnosLogo size="sm"` e "Relatório de maturidade · Exemplo Indústria Ltda.".
- Fecha com `VoiceMark` + "Fazer meu diagnóstico" (`rd-btn`) que rola até o formulário e foca `#name`.

### `ExampleTag` (`src/components/landing/ExampleTag.tsx`)
- Etiqueta pequena "Exemplo ilustrativo" (Inter 500, 12px, `accent`, filete 1px).

### Landing (`src/app/page.tsx`)
- Hero `min-h-svh`: `HeroBackdrop` atrás (máscara até 78%), coluna esquerda com `h1` ("Quanto os seus <span class=wave-text>dados já falam</span>?"), subtítulo, provas curtas (10 dimensões DAMA-DMBOK · menos de 10 min · relatório executivo) e `MaturityWave` abaixo do texto; coluna direita com o formulário atual em painel `rd-card`. Toolbar: "Como funciona", "O relatório", "Painel gerencial". "Como funciona" vira lista de 3 passos com filete, sem rótulo em caixa-alta. Ordem: Hero → O que você recebe → Como funciona → Rodapé.

### Wizard (`src/app/diagnostico/page.tsx`)
- Cabeçalho: `VoiceMark` + "Etapa X de Y" (Poppins 500, sem caixa-alta) + barra de 1px `ink/15` com preenchimento `action` (2px).
- Cartão da pergunta: `rd-card` novo; `rd-badge` vira texto `accent` com a área DMBOK; opções `rd-option` (linha com filete, número do nível em Poppins, selecionada com borda `action` e fundo `bg-surface`).
- Tela de sucesso: `rd-pill` sem caixa-alta, título com `.wave-text` em "enviado".

### Portal (`src/components/portal/*`)
- Trocar `shadow-*`, `rhema-*` e hex soltos por papéis (`text-heading`, `text-ink/70`, `border-ink/15`, `bg-bg-surface`); `h3` em caixa-alta viram título normal; `StageHero` com o nome da faixa em `.wave-text`. `RadarSpider` e `MaturityBars` usam `--color-primary`/degradê da logo.

### Admin (`src/app/admin/**`, `src/components/admin/*`)
- Só hex soltos → papéis/tokens e pílulas com contraste ≥ 4.5:1; estrutura igual.

---

## Data Models

Apenas a fixture estática da prévia (acima). Nenhum dado persistido.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| `getContext("2d")` nulo (jsdom, navegador antigo) | Componente de canvas retorna sem desenhar | Hero sem animação, resto intacto |
| Sem `IntersectionObserver` | `Reveal` nasce visível; canvases animam sempre (sem pausa) | Nenhum conteúdo escondido |
| Fonte web não carregou | Fallback sans-serif; `next/font` aplica `adjustFontFallback` | Sem salto de layout relevante |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Testes da landing buscam rótulos por texto (`getByLabelText("Empresa")`, `getByText("Informe a cidade")`) | `src/app/page.test.tsx:117` | A prévia pode repetir textos e gerar múltiplas correspondências | Fixture e textos da prévia não usam "Empresa", "Cidade", "Telefone" como rótulo; rodar a suíte em cada tarefa da landing |
| Wizard com 536 linhas e estado complexo | `src/app/diagnostico/page.tsx:170` | Retoque visual pode tocar lógica | Tarefa limitada a `className`/marcação; diff revisado só para JSX de apresentação |
| `next/font/google` baixa as fontes no build | `src/app/layout.tsx` | Build Docker sem rede falha | O build do Coolify tem rede (já baixa pacotes npm); registrar no PR |
| Canvas contínuo no hero custa CPU em celular | `MaturityWave`, `HeroBackdrop` | Bateria/jank | DPR máx. 2, metade das partículas < 768px, pausa fora da tela e com aba oculta |
| jsdom sem canvas | testes de componente | `getContext` nulo/aviso | Mock de `HTMLCanvasElement.prototype.getContext` nos testes; caminho nulo também testado |
| Hex soltos espalhados (≈190) | `src/app/admin/fila/page.tsx`, `src/app/admin/leads/[leadId]/perfil/page.tsx` | Telas ficam fora do tom | Lanes do portal e do admin trocam por papéis; tarefa de fechamento faz grep |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Biblioteca de animação | Nenhuma (canvas 2D + CSS) | Paridade com a Rhema e zero dependência nova |
| Onde moram componentes de motion | `src/components/motion/` | Reuso entre landing, wizard e portal |
| Logo | SVG + HTML, não imagem | Nítida em qualquer escala e herda `next/font` |
| Prévia com componentes reais | Sim, com fixture tipada pelo DTO do portal | Fidelidade ao entregável; ajuste visual vale para os dois |

> Project-level decision registrada em `.specs/STATE.md`: AD-035 — o design system do Diagnos segue o da Rhema (`rhema-data-landing/DESIGN.md`): Poppins + Inter, papéis de cor, sem sombras/rótulos em caixa-alta; motion só em canvas/CSS; ondas só como voz/dados.
