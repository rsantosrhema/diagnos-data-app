# Diagnos by Rhema Data — marca, design system e prévia do relatório — Specification

## Problem Statement

O lead chega ao Diagnos pelo botão de diagnóstico do rhemadata.com e encontra outra identidade: o nome do produto não aparece, as fontes, botões em pílula, sombras e rótulos em caixa-alta contradizem o design system da Rhema, e não há nada que mostre o que ele vai receber. A landing pede 7 campos sem provar o valor do relatório. Precisamos que a aplicação inteira (landing, wizard, portal e admin) fale a língua visual da Rhema, tenha o nome Diagnos e mostre, de forma palpável, por que o diagnóstico é necessário.

## Goals

- [ ] O nome "Diagnos" com "by Rhema Data" aparece na barra de todas as telas (landing, `/diagnostico`, `/admin`, `/admin/fila`, `/admin/leads/[leadId]`, `/r/[token]`).
- [ ] Landing, wizard, portal e admin usam só os tokens, fontes (Poppins + Inter) e componentes do design system da Rhema; zero ocorrência de Plus Jakarta Sans, Instrument Serif, botões em pílula com sombra ou rótulos em caixa-alta acima de títulos nas telas públicas.
- [ ] A landing tem, abaixo da dobra, uma prévia do relatório com os quatro blocos (maturidade, insights de melhoria, concorrentes, posicionamento no setor) e o significado de cada um.
- [ ] O hero tem a onda da marca (`.wave-text`, campo de algarismos e a onda de maturidade) sem atrasar o formulário nem quebrar com movimento reduzido.
- [ ] O fluxo de cadastro e de envio do questionário continua igual: os testes existentes de `src/app/page.test.tsx` e `src/app/diagnostico/page.test.tsx` passam sem mudar o comportamento testado.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Mudar campos, validação ou fluxo do formulário de cadastro | Decisão do dono: "o formulário deixe como está". |
| Redesenho do PDF (`src/lib/report/`) | O PDF usa @react-pdf com estilos próprios; fica para uma spec seguinte. |
| Tema escuro | A Rhema tem tema escuro com alternador; aqui só o tema claro. Os tokens ficam prontos para ele. |
| Benchmark numérico contra outros players do setor | O relatório não produz esse dado; a prévia não promete o que o relatório não entrega. |
| Mudanças de API, banco, agentes ou scoring | Feature puramente de apresentação. |
| Navegação do site institucional (Serviços, Cases etc.) | O Diagnos tem só "Como funciona", "O relatório" e o acesso ao painel. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Título do hero | "Quanto os seus dados já falam?" com "dados já falam" em `.wave-text` | Escolha do dono (segundo lema); conversa com o "onde os dados falam" do site da Rhema. | y |
| Logo do produto | Componente SVG `DiagnosLogo`: marca de 5 barras crescentes (níveis 1→5) no degradê da onda da logo Rhema (#9682BD → #3B1F6B) + "Diagnos" em Poppins 600 cor `heading` + "by Rhema Data" em Inter, ~40% do corpo do nome, `ink/60` | Pedido do dono (nome com "by Rhema Data" pequeno); as barras ligam maturidade (1–5) à voz da marca. | y |
| Origem do design system | Copiar tokens, regras de cor por tom (`tone-*`, `ink`, `heading`, `accent`, `action`), `.wave-text`, `hero-rise`, `voice-mark`, `HeroBackdrop`, `VoiceWave`-like e `lib/noise.ts` do repositório `rhema-data-landing` (branch `feature-new-designer`) | Não há pacote compartilhado; cópia controlada mantém os dois repos independentes. | y |
| Classes `rd-*` existentes | Permanecem como apelidos reestilizados com os novos tokens; telas migram para os papéis de cor sem renomear tudo de uma vez | O app inteiro usa `rd-*` (≈200 usos); trocar o visual sem quebrar telas não migradas. | y |
| Fontes | Poppins + Inter via `next/font/google` (self-hosted no build); remover Plus Jakarta Sans, Instrument Serif e JetBrains Mono | Regra da Rhema: no máximo duas famílias. `next/font` evita a requisição externa em runtime. | y |
| Uso de mono no admin | Onde houver `font-mono` (ids, tokens), usar a pilha `ui-monospace` do sistema | Não adiciona família web. | y |
| Dados da prévia | Empresa fictícia "Exemplo Indústria Ltda." em arquivo estático, com a etiqueta "Exemplo ilustrativo" em todos os blocos; sem chamada de API | Nunca expor dados de lead real; a prévia tem que ser fiel ao formato real. | y |
| Componentes da prévia | Reusar `RadarSpider`, `MaturityBars`, `InsightsBoard` e `CompetitorsGrid` do portal com os dados fictícios | Mostra exatamente o que o cliente recebe; um ajuste visual vale para portal e prévia. | y |
| "Comparação com outros players do setor" | Bloco "Posicionamento no setor" = concorrentes diretos e indiretos mapeados (cidade/UF + modelo de negócio) com contexto e diferencial, mais a leitura do estágio CMMI | É o que o relatório entrega hoje; sem placar inventado. | n |
| Onda de maturidade (motion principal) | Canvas com 10 colunas (d01–d10, nomes do contrato): algarismos soltos se alinham e viram barras que sobem até níveis 1–5 de um perfil fictício; ao fim, mostra a faixa ("Estruturado") e recomeça; ciclo de 9 s | Mesmo gesto "dados viram voz" da Rhema, aplicado ao diagnóstico. | y |
| Rótulos de metodologia do PDF | O PDF continua com "base DAMA-DMBOK2" e a legenda com DAMA-DMBOK2 (`INDEX_LABEL`, `SCALE_LEGEND`); o portal ganha rótulos próprios | O PDF está fora desta spec; mudar as constantes compartilhadas alteraria o PDF sem pedido | y |
| Página `/brandkit` | Atualizada para os novos tokens e a logo Diagnos | É a referência visual interna do app. | y |
| Admin | Recebe tokens, fontes, barra com a logo e botões novos via apelidos `rd-*`; sem mudança de estrutura | "A aplicação toda se converse" sem reescrever telas de operação. | y |

| Atribuição ODbL no rodapé | Removida do rodapé por decisão do dono; a página `/creditos` continua existindo, sem link | Decisão explícita do dono após aviso de que a licença ODbL pede atribuição visível (AD-036 supersede a parte de rodapé da AD-024); risco jurídico registrado como pendência | y |
| Ordem da prévia | Igual à do relatório do cliente em `/r/[token]`: indicadores e estágio, maturidade por dimensão, respostas por dimensão, concorrentes e referências de mercado, insights | Pedido do dono: a prévia mostra exatamente o que o cliente recebe, na mesma ordem; o texto de posicionamento setorial sai porque o portal não o exibe | y |
| "Primeira dobra" (HERO-07) | Em 1280×800 o título, o subtítulo e o início do formulário (rótulo e campo "Nome completo") ficam visíveis sem rolar; o botão de envio pode ficar abaixo | O dono pediu para não mexer no formulário; precisão pedida pelo Verifier | y |
| Menu | Pílula flutuante como a do site da Rhema (`rounded-full`, filete `ink/12`, fundo translúcido com desfoque e a sombra do menu da Rhema), fixa no topo ao rolar; é a exceção de sombra/desfoque, como no site | Pedido do dono; mesmo componente da Rhema | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Marca Diagnos em todas as telas ⭐ MVP

**User Story**: As a lead vindo do rhemadata.com, I want ver o nome do produto e a assinatura da Rhema so that eu saiba o que estou usando e confie nele.

**Why P1**: Sem nome não há produto; é o pedido central do dono.

**Acceptance Criteria**:

1. The `DiagnosLogo` component SHALL render the text "Diagnos" and the text "by Rhema Data" with an accessible name "Diagnos by Rhema Data".
2. The toolbar of `/`, `/diagnostico`, `/admin`, `/admin/fila`, `/admin/leads/[leadId]` and `/r/[token]` SHALL render `DiagnosLogo` linking to `/`.
3. The root layout SHALL set the document title to "Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados".
4. The site footer SHALL render the Rhema Data logo and the text "Diagnos é um produto Rhema Data", and SHALL NOT render the "Créditos" link nor the "Localidades" attribution (decisão do dono, AD-036).
5. The Rhema Data logo in the footer SHALL link to `https://rhemadata.com`, opening in a new tab with `rel="noopener noreferrer"`.

**Independent Test**: Render de cada página mostra a logo com nome acessível "Diagnos by Rhema Data"; teste de componente do `DiagnosLogo`.

---

### P1: Design system da Rhema na aplicação inteira ⭐ MVP

**User Story**: As a lead, I want que o Diagnos tenha a mesma cara do site da Rhema so that a passagem de um para o outro pareça a mesma empresa.

**Why P1**: Sem isso, o redesign da landing ficaria isolado do resto do fluxo.

**Acceptance Criteria**:

1. The global stylesheet SHALL define the Rhema tokens `--color-bg #F8F7FC`, `--color-bg-surface #F0ECF7`, `--color-bg-elevated #E7DEF2`, `--color-fg #333333`, `--color-primary #4A2C7D`, `--color-primary-deep #3B1F6B`, `--color-secondary-deep #0F766E` and the role variables `--ink`, `--heading`, `--accent`, `--action`, `--on-action`.
2. The root layout SHALL load only Poppins and Inter, through `next/font/google`.
3. The stylesheet and `src/**/*.tsx` SHALL contain no reference to "Plus Jakarta Sans", "Instrument Serif" or "JetBrains Mono".
4. The primary button (`rd-btn`) SHALL have border-radius 0.75rem, Poppins 600, background `--action`, and no box-shadow in any state.
5. Cards (`rd-card`) SHALL use a 1px border in `ink` at 15% opacity and no box-shadow.
6. The pages `/`, `/diagnostico` and `/r/[token]` SHALL render no element with class `rd-eyebrow`.
7. Every `h1`–`h4` SHALL use Poppins with letter-spacing -0.032em.
8. Every focusable element SHALL show a 2px outline in `--accent` with 3px offset on `:focus-visible`.

**Independent Test**: Grep nas fontes para os critérios 3 e 6; teste que lê `globals.css` para 1, 4, 5; capturas das seis telas em `evidence/`.

---

### P1: Hero com a onda da marca ⭐ MVP

**User Story**: As a lead, I want um primeiro impacto sério e vivo so that eu me interesse em começar o diagnóstico.

**Why P1**: É a primeira impressão e o pedido de motion do dono.

**Acceptance Criteria**:

1. The landing hero SHALL render an `h1` with the text "Quanto os seus dados já falam?" where "dados já falam" has class `wave-text`.
2. The landing hero SHALL render the `HeroBackdrop` canvas behind the title with `aria-hidden="true"` and opacity at most 15%.
3. The landing hero SHALL render the `MaturityWave` canvas with `aria-hidden="true"` and a visually hidden text describing it ("Animação: dados de 10 dimensões se organizam em níveis de maturidade").
4. The `MaturityWave` SHALL draw 10 columns labeled with the dimension names read from `SCREENER_CONTRACT`, never hardcoded.
5. WHILE `prefers-reduced-motion: reduce` is active the `HeroBackdrop` and `MaturityWave` SHALL draw one static frame and request no animation frame.
6. WHILE a canvas is outside the viewport or the tab is hidden the canvas SHALL stop its animation loop.
9. WHEN the tab becomes hidden THEN `HeroBackdrop` and `MaturityWave` SHALL cancel the pending animation frame and request no new one.
10. IF a dimension label of `MaturityWave` is wider than its column THEN the labels SHALL alternate between two rows (even columns on the first, odd on the second), so that no two labels overlap.
11. The `MaturityWave` label font SHALL be the largest size between 9px and 11px at which every label fits its available width (one column, or two columns when alternating), recalculated on resize (decisão do dono, 2026-12-09: legenda menor).
12. WHILE the viewport is below 768px the `MaturityWave` SHALL draw the numbers 1–10 under the columns and render, below the canvas, a text legend pairing each number with the dimension name.
13. The `MaturityWave` bars and digits SHALL be drawn with opacity of at most 0.65, so the animation reads as a translucent layer; labels keep at least 0.75.
14. The "maior risco" marker SHALL be drawn at 9px and fit inside its own column width (minus 4px), breaking into two lines ("maior" / "risco") when one line does not fit, so it never overlaps the neighbor columns.
7. The lead form SHALL stay in the first viewport at 1280×800 and SHALL be interactive without waiting for any canvas.
8. The lead form SHALL keep its current fields, labels, validation and submit behavior unchanged.

**Independent Test**: Teste de componente com `matchMedia` reduzido (nenhum `requestAnimationFrame`); teste da landing para o `h1` e os rótulos do formulário; gravação curta do hero em `evidence/`.

---

### P1: Prévia do relatório abaixo da dobra ⭐ MVP

**User Story**: As a lead, I want ver como é o relatório que vou receber, na mesma ordem em que ele chega, e o que cada parte significa so that eu entenda por que o diagnóstico é necessário.

**Why P1**: É o argumento de conversão pedido pelo dono.

**Acceptance Criteria**:

1. The landing SHALL render a section with `id="relatorio"` titled "O que você recebe" after the "Como funciona" section.
2. The section SHALL render five report sections in the order of the client report (`/r/[token]`): "Indicadores e estágio", "Maturidade por dimensão", "Respostas por dimensão", "Concorrentes e referências do setor", "Insights de melhoria priorizados".
3. Each report section SHALL render its number ("01" to "05"), a visual built from the same portal components the client report uses (`KpiStrip` + `StageHero`, `RadarSpider` + `MaturityBars`, `AnswersTable`, `CompetitorsGrid` with direct competitors and market references, `InsightsBoard`) fed by the static fixture, and a "O que isso significa" text of at most 45 words.
4. Each report section SHALL render the tag "Exemplo ilustrativo".
5. The preview SHALL make no network request.
6. The section SHALL end with a call to action "Fazer meu diagnóstico" that moves focus to the first field of the lead form.
7. WHEN a report section enters the viewport THEN it SHALL animate in once (opacity and a 16px rise, 600–900 ms), through `Reveal`.
8. WHILE `prefers-reduced-motion: reduce` is active the report sections SHALL render already visible, without animation.
9. The toolbar SHALL have a link "O relatório" that scrolls to `#relatorio`.
10. WHERE the viewport is at least 1024px wide the section SHALL show a sticky index of the five report sections, each linking to its section anchor.
11. The preview SHALL NOT render the sector-positioning text, which the client report does not show.
12. The "Maturidade por dimensão" section SHALL render the radar and the bars in two panels titled "Radar de maturidade" and "Barras de maturidade", as the client report does, stacked so each legend has the full width of the sheet.

**Independent Test**: Teste da prévia verifica os cinco títulos na ordem, os números, as cinco etiquetas, o índice, o CTA e a ausência de rede.

---

### P1: Como funciona antes da prévia ⭐ MVP

**User Story**: As a lead, I want entender os três passos antes de ver o relatório so that eu saiba quanto esforço o diagnóstico pede.

**Why P1**: Pedido do dono; reduz a incerteza antes do argumento do relatório.

**Acceptance Criteria**:

1. The landing SHALL render the section `id="como-funciona"` between the hero and `#relatorio`.
2. The section SHALL keep the original format: a header line with the title "Como funciona", a 1px rule and the text "Sem custo para começar", followed by one panel with three columns separated by 1px vertical rules.
3. Each column SHALL render the number ("01", "02", "03") in Poppins 600 at 72px in `--voice-tip`, the step title and its description, with the original texts.

**Independent Test**: Teste da landing verifica a ordem das seções e os três passos.

---

### P1: Campos de seleção do formulário consistentes ⭐ MVP

**User Story**: As a lead, I want que País, Estado, Cidade e Cargo se comportem e pareçam iguais so that o formulário pareça cuidadoso e funcione.

**Why P1**: A lista de País/Estado aparecia cortada em uma linha (a classe `rd-input` com altura fixa de 48px vencia o `max-h-60`).

**Acceptance Criteria**:

1. WHEN a searchable list (País, Estado, Cidade) opens THEN its options SHALL render in a floating panel below the field with up to 15rem of height and its own scroll, and SHALL NOT use the class `rd-input`.
2. The searchable fields and the Cargo select SHALL render the same chevron icon at the right, the same 48px height and the same placeholder color.
3. The searchable fields SHALL keep their current keyboard behavior, ARIA roles and selection logic.

**Independent Test**: Testes dos componentes verificam a classe do painel e o ícone; suítes existentes de localização verdes.

---

### P1: Menu em pílula ⭐ MVP

**User Story**: As a lead vindo do rhemadata.com, I want o mesmo menu em pílula do site so that a navegação pareça a mesma empresa.

**Why P1**: Pedido do dono.

**Acceptance Criteria**:

1. The `Toolbar` SHALL render a floating bar with `rounded-full`, a 1px border in `ink` at 12%, translucent `sheet` background and backdrop blur, sticky at the top of the viewport.
2. WHERE the page is the landing the `Toolbar` SHALL render a pill call to action "Fazer diagnóstico" with the `VoiceMark` that moves focus to the first field of the lead form.
3. WHILE the viewport is below 1024px the `Toolbar` navigation links SHALL be reachable through a menu button ("Abrir menu", `aria-expanded`, `aria-controls`) that opens a panel listing every link; Esc and choosing a link close it.
4. The `Toolbar` SHALL fit in a 360px viewport on every page without horizontal overflow; back links in the manager screens show only the arrow icon below 640px, keeping their accessible name.

**Independent Test**: Teste do `PageShell` verifica as classes da pílula; teste da landing verifica o CTA.

---

### P1: Wizard no novo design ⭐ MVP

**User Story**: As a lead respondendo o questionário, I want a mesma identidade e um progresso claro so that eu termine sem sentir que mudei de site.

**Why P1**: O dono incluiu o wizard no escopo; é onde o lead passa mais tempo.

**Acceptance Criteria**:

1. The `/diagnostico` page SHALL render the progress as 5-bar voice marks or a 1px bar in `--action`, with the text "Etapa X de Y".
2. The answer options SHALL render as selectable rows with 1px border, radius 0.75rem, and selected state (`data-selected="true"`) with border in `--action` and background `--color-bg-surface`.
3. The `/diagnostico` page SHALL keep step order, draft persistence, validation and submission unchanged.
4. The existing tests in `src/app/diagnostico/page.test.tsx` SHALL pass without changing their assertions about behavior.

**Independent Test**: Suíte do wizard verde; capturas de cada tipo de etapa em `evidence/`.

---

### P1: Portal no novo design ⭐ MVP

**User Story**: As a cliente abrindo o link compartilhado, I want um relatório com a mesma identidade so that a entrega pareça premium e coerente.

**Why P1**: O dono incluiu o portal; a prévia reusa os mesmos componentes.

**Acceptance Criteria**:

1. The components `StageHero`, `MaturityBars`, `RadarSpider`, `InsightsBoard`, `CompetitorsGrid`, `AnswersTable`, `AnalysisPlaceholder` and `SourcesList` SHALL use the role colors and contain no box-shadow utility.
2. The `/r/[token]` and `/admin/leads/[leadId]` pages SHALL render the `DiagnosLogo` toolbar, and `StageHero` SHALL render the band name in a solid color (`stage.cor`), without the `wave-text` treatment (decisão do dono, 2026-12-09).
3. The public portal SHALL keep hiding email, phone, market sources and internal next steps.
4. The existing portal tests SHALL pass without changing their assertions about behavior.
5. `MaturityBars` SHALL fill every non-risk bar with the solid color `var(--color-primary)` and the risk bar with the solid risk color, with no gradient.
7. WHILE in manager mode the market sources SHALL start collapsed behind a button "Mostrar fontes (N)", which toggles to "Esconder fontes" and back (`aria-expanded`).
6. The client report (`DiagnosticPortal` in public mode) SHALL mention "DAMA-DMBOK" exactly once, in the methodology note; the index label SHALL read "Índice de Maturidade Rhema" and the scale legend SHALL read "Escala de níveis: 1 Inicial · 2 Repetível · 3 Definido · 4 Gerenciado · 5 Otimizado".

**Independent Test**: Suítes do portal verdes; captura de `/r/[token]` com um lead local em `evidence/`.

---

### P1: Insights legíveis no relatório ⭐ MVP

**User Story**: As a cliente lendo o relatório, I want ver a prioridade de cada insight pela cor do ícone e ter retorno ao passar o mouse em qualquer cartão so that a lista seja fácil de percorrer.

**Why P1**: Pedido do dono; a reestilização tirou a cor do ícone.

**Acceptance Criteria**:

1. The insight icon SHALL use the priority colors of the pills: high on `#FBEAE8`/`#9F2F2D`, medium on `#FAF1DF`/`#7A4F06`, low on `#EFEAF7`/`#4A2C7D`.
2. WHEN the pointer is over any insight card THEN the card SHALL show the hover state (border `action` at 50% and background `bg-surface`), whether or not it filters dimensions; only cards that filter show the pointer cursor.

**Independent Test**: Teste do `InsightsBoard` verifica classes de cor do ícone por prioridade e de hover em todos os cartões.

---

### P2: Admin alinhado

**User Story**: As a gerente comercial, I want o painel com a mesma identidade so that a ferramenta pareça uma só.

**Why P2**: Operação interna; muda só pela troca de tokens e da barra.

**Acceptance Criteria**:

1. The `/admin` and `/admin/fila` pages SHALL render with the new tokens and toolbar and keep all current actions working.
2. Status pills (`rd-pill--*`, `status-pill--*`) SHALL keep distinct, legible colors with text contrast of at least 4.5:1, checked by a test that computes the ratio of each pair.

**Independent Test**: Capturas do admin; suítes existentes do admin verdes.

---

## Edge Cases

- IF the canvas 2D context is unavailable THEN `HeroBackdrop` and `MaturityWave` SHALL render nothing and the page SHALL keep working.
- WHEN the viewport is 360px wide THEN `/`, `/diagnostico` and `/r/[token]` SHALL have no horizontal scroll.
- WHEN the viewport is below 768px THEN the `MaturityWave` SHALL render below the hero text and above the form, with at most 50% of the desktop particle count.
- IF the web fonts fail to load THEN text SHALL render in the sans-serif fallback with no layout shift from the canvases.

---

## Implicit-requirement dimensions

| Dimension | Coverage |
| --- | --- |
| Input validation & bounds | N/A because the form and its validation are unchanged (HERO-08). |
| Failure / partial-failure states | Canvas without context degrades to nothing (Edge Cases). |
| Idempotency / retry / duplicate handling | N/A because no new writes or requests. |
| Auth boundaries & rate limits | N/A because no new routes; portal sanitization kept (PORT-03). |
| Concurrency / ordering | N/A because there is no shared state. |
| Data lifecycle / expiry | N/A because the preview uses a static fixture. |
| Observability | N/A because no new server behavior. |
| External-dependency failure | Fonts self-hosted by `next/font`; preview makes no request (PREV-05). |
| State-transition integrity | N/A because wizard steps and submission are unchanged (WIZ-03). |

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| BRAND-01 | P1: Marca — logo e nome acessível | Tasks | In Tasks |
| BRAND-02 | P1: Marca — barra em todas as telas | Tasks | In Tasks |
| BRAND-03 | P1: Marca — título do documento | Tasks | In Tasks |
| BRAND-04 | P1: Marca — rodapé | Tasks | In Tasks |
| BRAND-05 | P1: Marca — logo Rhema leva ao site | Tasks | In Tasks |
| DS-01 | P1: Design system — tokens | Tasks | In Tasks |
| DS-02 | P1: Design system — Poppins + Inter via next/font | Tasks | In Tasks |
| DS-03 | P1: Design system — fontes removidas | Tasks | In Tasks |
| DS-04 | P1: Design system — botão primário | Tasks | In Tasks |
| DS-05 | P1: Design system — cartões sem sombra | Tasks | In Tasks |
| DS-06 | P1: Design system — sem rótulo em caixa-alta | Tasks | In Tasks |
| DS-07 | P1: Design system — títulos Poppins -0.032em | Tasks | In Tasks |
| DS-08 | P1: Design system — foco | Tasks | In Tasks |
| HERO-01 | P1: Hero — título com onda | Tasks | In Tasks |
| HERO-02 | P1: Hero — HeroBackdrop | Tasks | In Tasks |
| HERO-03 | P1: Hero — MaturityWave acessível | Tasks | In Tasks |
| HERO-04 | P1: Hero — dimensões do contrato | Tasks | In Tasks |
| HERO-05 | P1: Hero — movimento reduzido | Tasks | In Tasks |
| HERO-06 | P1: Hero — pausa fora da tela | Tasks | In Tasks |
| HERO-07 | P1: Hero — formulário na primeira dobra | Tasks | In Tasks |
| HERO-08 | P1: Hero — formulário inalterado | Tasks | In Tasks |
| HERO-09 | P1: Hero — aba oculta cancela o quadro | Tasks | In Tasks |
| HERO-10 | P1: Hero — rótulos sem sobreposição | Tasks | In Tasks |
| HERO-11 | P1: Hero — fonte da legenda ajustada | Tasks | In Tasks |
| HERO-12 | P1: Hero — legenda em texto no celular | Tasks | In Tasks |
| HERO-13 | P1: Hero — animação translúcida | Tasks | In Tasks |
| HERO-14 | P1: Hero — marcador de maior risco dentro da coluna | Tasks | In Tasks |
| PREV-01 | P1: Prévia — seção `#relatorio` | Tasks | In Tasks |
| PREV-02 | P1: Prévia — cinco seções na ordem do relatório | Tasks | In Tasks |
| PREV-03 | P1: Prévia — visual real + significado | Tasks | In Tasks |
| PREV-04 | P1: Prévia — etiqueta "Exemplo ilustrativo" | Tasks | In Tasks |
| PREV-05 | P1: Prévia — sem rede | Tasks | In Tasks |
| PREV-06 | P1: Prévia — CTA para o formulário | Tasks | In Tasks |
| PREV-07 | P1: Prévia — entrada animada | Tasks | In Tasks |
| PREV-08 | P1: Prévia — movimento reduzido | Tasks | In Tasks |
| PREV-09 | P1: Prévia — link "O relatório" | Tasks | In Tasks |
| PREV-10 | P1: Prévia — índice fixo | Tasks | In Tasks |
| PREV-11 | P1: Prévia — sem texto de posicionamento | Tasks | In Tasks |
| PREV-12 | P1: Prévia — radar e barras como no portal | Tasks | In Tasks |
| HOW-01 | P1: Como funciona — antes da prévia | Tasks | In Tasks |
| HOW-02 | P1: Como funciona — formato original | Tasks | In Tasks |
| HOW-03 | P1: Como funciona — colunas numeradas | Tasks | In Tasks |
| SEL-01 | P1: Seleção — painel flutuante | Tasks | In Tasks |
| SEL-02 | P1: Seleção — mesmo visual do Cargo | Tasks | In Tasks |
| SEL-03 | P1: Seleção — comportamento mantido | Tasks | In Tasks |
| NAV-01 | P1: Menu — pílula | Tasks | In Tasks |
| NAV-02 | P1: Menu — CTA da landing | Tasks | In Tasks |
| NAV-03 | P1: Menu — hambúrguer abaixo de 1024px | Tasks | In Tasks |
| NAV-04 | P1: Menu — cabe em 360px em todas as telas | Tasks | In Tasks |
| INS-01 | P1: Insights — ícone na cor da prioridade | Tasks | In Tasks |
| INS-02 | P1: Insights — hover em todos os cartões | Tasks | In Tasks |
| WIZ-01 | P1: Wizard — progresso | Tasks | In Tasks |
| WIZ-02 | P1: Wizard — opções | Tasks | In Tasks |
| WIZ-03 | P1: Wizard — comportamento inalterado | Tasks | In Tasks |
| WIZ-04 | P1: Wizard — testes verdes | Tasks | In Tasks |
| PORT-01 | P1: Portal — componentes nos papéis de cor | Tasks | In Tasks |
| PORT-02 | P1: Portal — barra e estágio com onda | Tasks | In Tasks |
| PORT-03 | P1: Portal — sanitização mantida | Tasks | In Tasks |
| PORT-04 | P1: Portal — testes verdes | Tasks | In Tasks |
| PORT-05 | P1: Portal — barras em cor sólida | Tasks | In Tasks |
| PORT-06 | P1: Portal — uma menção ao DAMA-DMBOK | Tasks | In Tasks |
| PORT-07 | P1: Portal — fontes recolhidas no modo gerente | Tasks | In Tasks |
| ADM-01 | P2: Admin — tokens e barra | Tasks | In Tasks |
| ADM-02 | P2: Admin — contraste das pílulas | Tasks | In Tasks |

**Coverage:** 64 total, 64 mapped to tasks (T1–T59), 0 unmapped

---

## Success Criteria

- [ ] As seis telas listadas em BRAND-02 mostram a logo Diagnos e passam pela revisão visual do dono em `http://localhost:3010`.
- [ ] `npm run typecheck`, `npm run lint`, `npm run test` e `npm run build` verdes no worktree.
- [ ] Nenhuma rolagem horizontal a 360px nas telas públicas.
- [ ] Com movimento reduzido, nenhuma animação contínua na landing.
