# Prompt para o agente: produção do vídeo Diagnos Data (60s)

Copie tudo abaixo da linha e envie ao agente.

---

Você vai produzir um vídeo de divulgação do **Diagnos Data** (produto da Rhema Data): um motion graphic 2D de **no máximo 60 segundos**, com narração em off, texto animado (kinetic typography) e animações 2D de fundo, para **Instagram Reels, TikTok e LinkedIn**.

O roteiro está aprovado e é a fonte única de verdade: **`docs/video/diagnos-60s/roteiro.md`**. Leia o arquivo inteiro antes de começar. Não reescreva a narração, não acrescente frases e não mude a ordem das cenas. Se algo do roteiro não couber em 60s ou não funcionar na prática, pare e reporte com a sugestão, em vez de decidir sozinho.

## 1. Entenda o produto antes de animar

O vídeo vende uma ferramenta real; entenda como ela funciona para representá-la com fidelidade:

- **O que é:** o lead preenche um cadastro na landing, responde a um questionário sobre **10 dimensões de maturidade de dados** baseadas no DAMA-DMBOK2 (cada uma com 5 níveis: Inicial, Repetível, Definido, Gerenciado, Otimizado) e recebe um **índice de maturidade**, o **ponto mais frágil** (a dimensão mais baixa) e um **relatório com recomendações e plano de ação**.
- **Onde ler:** `AGENTS.md` (seções 1, 4 e 5), `docs/snapshot-maturidade-dados.json` (perguntas, dimensões e níveis) e `src/lib/maturity/methodology.ts` (textos de metodologia).
- Use exatamente os nomes das dimensões e dos níveis desses arquivos. Não invente rótulos.
- A seção "Fatos que o vídeo pode afirmar" do roteiro lista o que pode ser dito.

## 2. Use as telas reais da aplicação

A parte de apresentação do produto (37–56s) deve mostrar **telas reais do Diagnos**, não telas inventadas. É isso que dá credibilidade ao vídeo.

**Telas a capturar:**

| Tela | Rota / origem | Onde entra no roteiro |
| --- | --- | --- |
| Landing com o formulário de cadastro | `/` | "Diagnos Data", "< 10 min" e o fechamento com o CTA |
| Uma pergunta do questionário com os 5 níveis | `/diagnostico` (etapa de uma dimensão) | "10 dimensões" |
| Resultado no portal: faixa de maturidade, 10 dimensões, a mais baixa destacada | `/r/[token]` | "Índice de maturidade" e "Ponto mais frágil" |
| Páginas do relatório PDF (capa, resumo, recomendações / plano de ação) | `npm run pdf:sample` (`scripts/generate-sample-pdf.js`), convertido em PNG com `scripts/pdf-to-png.swift` | "Plano de ação" |

**Como capturar:**
- Rode a aplicação **localmente** (`npm run dev`, Supabase local em Docker). Nunca use o ambiente de produção.
- Crie um lead **fictício** pela própria landing (por exemplo "Empresa Exemplo Ltda", "Ana Souza", e-mail @exemplo.com) e responda o questionário de forma que o resultado fique numa faixa intermediária, com uma dimensão claramente mais baixa (fica melhor no vídeo).
- Capture com um navegador headless (Playwright) em alta resolução (`deviceScaleFactor: 2` ou 3), em viewport de celular (por exemplo 390×844) para o mockup de celular e de desktop para o mockup de notebook. Prefira capturas de tela a gravações de tela: animar a partir de imagens nítidas (zoom, pan, destaque de um elemento, scroll simulado) fica mais limpo e controlável.
- Salve as capturas em `video/public/screens/` com nomes descritivos.

**Como mostrar:**
- Coloque as telas dentro de um mockup simples de celular ou notebook nas cores da marca, com movimentos de câmera suaves (aproximar no elemento que a narração cita). Destaque o elemento citado (um contorno, um realce ou um zoom) no momento exato da fala.
- As telas precisam estar legíveis no celular: aproxime em vez de mostrar a página inteira pequena.

**O que não pode aparecer nas telas:**
- Nenhum dado real de cliente ou lead: só o lead fictício.
- Nada do painel `/admin`.
- Nenhuma página do **Arsenal Comercial** no PDF (são as páginas finais do relatório; descarte-as).
- Nenhuma menção visível a agentes, pesquisa automatizada ou LLM.

## 3. Identidade visual (design system da Rhema Data)

- **Manual da marca:** `docs/branding-kit.pdf`. Se eu entregar uma versão mais nova do manual na conversa, ela prevalece sobre o PDF e os tokens abaixo.
- **Tokens já usados no produto** (`src/app/globals.css`):
  - Roxo principal `#4A2C7D`, roxo institucional `#3B1F6B`, roxo claro `#5B3B93`, glow `#9682BD`
  - Lavanda `#DCD5E6` e `#F0ECF7`, off-white `#F8F7FC`, texto `#333333`, branco `#FFFFFF`
  - Verde-azulado `#0F766E` (positivo/"auditável"), vermelho `#B91C1C` (erro/alerta: "?", números divergentes)
  - Fontes: **Poppins** (títulos) e **Inter** (texto), tracking de marca `-0.032em`, easing da marca `cubic-bezier(0.16, 1, 0.3, 1)`
- **Referências de movimento que já existem:** `src/components/motion/` (`MaturityWave`, `VoiceMark`, `HeroBackdrop`, `Reveal`) e `src/app/brandkit/page.tsx`. O `VoiceMark` (5 barras que "falam", o gesto de onda de voz da Rhema) é um ótimo elemento recorrente para acompanhar o narrador. A `MaturityWave` é referência para as barras e as dimensões. Reaproveite a linguagem dessas peças.
- Evite o visual genérico de vídeo gerado por agente (fundo navy/preto com neon e glow, diagrama pequeno no centro, numeração de etapas no canto). Roxo com glow é o risco óbvio desta marca: use o glow com moderação e só onde tiver significado.

## 4. Skills: carregue nesta ordem e siga cada uma

1. **`motion-art-direction`**: antes de animar qualquer coisa, defina a linguagem de movimento: posição na matriz de tom, uma personalidade (sugestão: Corporate no meio e no fim, com cortes mais secos nos primeiros 24s), uma família de easing, uma unidade de tempo, um tipo de transição, o ritmo de stagger e a hierarquia (herói / apoio / textura). Inclua também o que fica parado. Registre isso num `video/DIRECTION.md` curto.
2. **`explainer-video`**: pipeline roteiro → storyboard → construção das cenas → sincronia narração/legenda → edição → acabamento. O roteiro já existe: comece pelo storyboard.
3. **`animation-principles`**: easing, overshoot, stagger e timing de cada entrada e saída.
4. **`animated-infographic`**: escada de 5 níveis, tags que caem como tijolos, a casa sendo montada.
5. **`chart-animation`**: as barras R$ 4,2 mi × R$ 3,8 mi, os medidores de velocidade × precisão e contadores numéricos.
6. **`remotion-video`**: ferramenta de construção e render (detalhes abaixo).

Não use `javascript-animation`, `lower-thirds`, `talking-head-b-roll` nem `repo-launch-video`: não se aplicam a este vídeo.

## 5. Implementação técnica

- **Remotion (React + TypeScript)**, em um diretório isolado **`video/`** na raiz do repositório, com `package.json` próprio. O app Next não pode passar a depender do Remotion: confirme que `npm run lint`, `npm run typecheck` e `npm run build` da raiz continuam passando (exclua `video/` do `tsconfig`/ESLint da raiz se for preciso).
- **Tokens da marca em um único módulo** (`video/src/brand.ts`), com cores, fontes, easing e tracking. Nenhum hex solto nas cenas.
- **Uma composição por cena** do roteiro, montadas numa sequência principal. Toda animação deriva de `useCurrentFrame()` (nada de `setState` ou `requestAnimationFrame`).
- **Tempos vêm de dados, não de números mágicos:** um arquivo `video/src/timeline.ts` com o início e o fim de cada fala e de cada texto na tela, preenchido a partir dos timestamps por palavra da narração.
- **Narração:** a locução final ainda não existe. Gere uma **narração provisória por TTS** em pt-BR só para marcar o tempo, extraia os timestamps por palavra (por exemplo com Whisper) e alimente `timeline.ts`. Quando a locução real chegar, troca-se o áudio e regeram-se os timestamps, sem mexer nas cenas. Não clone nem imite a voz de nenhuma pessoa real.
- **Legendas embutidas sempre:** a maioria assiste sem som. O texto na tela do roteiro é a camada principal. Gere também um `.srt` com a narração completa para upload nas plataformas.
- **Trilha e efeitos sonoros:** deixe o espaço para trilha e SFX com mixagem abaixo da voz (a voz sempre inteligível). Marque os pontos de impacto: o corte seco do gancho, o "?", a casa se montando e a entrada do logo da Rhema Data.
- **Formatos (composições parametrizadas):**
  - `Diagnos60-Vertical`: 1080×1920, 30 fps, CTA "link na bio" (Reels/TikTok)
  - `Diagnos60-LinkedIn`: 1080×1350 (4:5), CTA "link no primeiro comentário". Recomponha o layout para 4:5; não basta cortar o vertical.
  - Deixe o gancho e o CTA como props, para testes A/B futuros de gancho sem duplicar cenas.
- **Zonas seguras no 9:16:** nenhum texto nos 250px de cima, nos 420px de baixo e nos 140px da direita (interface do Reels/TikTok).

## 6. Regras de conteúdo (não negociáveis)

- Duração final **≤ 60,0s** em todas as versões.
- Não mencionar agentes, pesquisa automatizada, LLM ou "IA que analisa sua empresa". Não mencionar o Arsenal Comercial.
- Não usar estatísticas de mercado. R$ 4,2 mi e R$ 3,8 mi são valores fictícios.
- O primeiro quadro (frame 0) já precisa mostrar o gancho ("Investe em IA."): sem fade de entrada, sem logo no começo.
- **O vídeo termina com a assinatura da Rhema Data** (56–60s): o logo entra quando o narrador diz "Rhema Data". Logo abaixo, o lema **"Onde os dados falam, as decisões prosperam"** é escrito na tela palavra por palavra, cada palavra no exato momento em que é falada (use os timestamps por palavra da narração). O lema termina completo e o quadro segura até o fim. Escreva o lema exatamente assim, com vírgula e sem ponto final. Use os arquivos de logo do repositório (`public/logo-light.svg`, `public/logo-dark.svg` ou `public/rhemadata-logo.png`, conforme o fundo) e siga as regras de uso do logo do manual da marca (área de proteção, tamanho mínimo, versões permitidas).
- No máximo cerca de 6 palavras na tela por vez, em fonte grande. Troca de imagem pelo menos a cada 2–3s nos primeiros 24s.
- Contraste de texto AA no mínimo sobre qualquer fundo animado.

## 7. Autoverificação antes de me entregar

1. Folha de contato com 1 frame por segundo de cada versão, mais um still no momento de ação de cada cena. Confira cada um contra a linha correspondente do roteiro.
2. Confirme que nenhum texto invade as zonas seguras nem colide com outro texto, e que as telas do produto estão legíveis num celular.
3. Confirme que nenhuma captura mostra dados reais, o painel admin ou páginas do Arsenal.
4. Confirme a duração de cada MP4 (`ffprobe`).
5. Confira a sincronia: cada texto na tela entra no máximo cerca de 3 frames antes ou depois da palavra falada correspondente, inclusive cada palavra do lema na assinatura final.
6. Faça o passe de diretor da skill `motion-art-direction`: cada cena segue a linguagem de movimento definida? Algum movimento está ali só por decoração?

## 8. Entregáveis

- `video/` com o projeto Remotion e um README de como renderizar e como trocar a narração
- `video/public/screens/` com as capturas usadas
- `video/out/diagnos60-vertical.mp4`, `video/out/diagnos60-linkedin.mp4` e `video/out/diagnos60.srt`
- `video/out/review/` com o storyboard (stills por cena) e as folhas de contato

Ao terminar, me mande: os caminhos dos arquivos, a duração de cada versão, uma lista curta das decisões de direção de arte e o que ainda depende de mim (locução final, trilha licenciada, manual da marca atualizado).
