# Margem de segurança (v3.1)

Câmera base reduzida para 1,12× (9:16) e 1,03× (4:5). Todo texto fica dentro de uma margem fixa, em qualquer quadro:
**9:16** 64 px nas laterais e 96 px em cima/embaixo; **4:5** 64 px em todos os lados. Conferido com
`hf check --safe-zone standard --at-transitions --json` filtrado por essa margem (só elementos em entrada/saída de
transição podem cruzá-la) e com a margem desenhada sobre os quadros. Zooms limitados a: gancho 1,05×, gráfico 1,05×,
close da TV 1,12×, "Erra" 1,03×, óculos 1,4× (títulos e legendas saem antes), prédio do CTA 1,02×.

# Rodada v3 (2026-12-09)

| Pedido | Execução |
| --- | --- |
| Animações e textos maiores, ocupando quase a tela toda (inclusive sobre as ondas do rodapé) | Câmera global `HFX.cam*` (helpers.js): as cenas são desenhadas em `band`/`stage` e ampliadas 1,22× (9:16) / 1,1× (4:5); o mascote usa a mesma câmera, então continua preso ao cenário |
| Zoom in / zoom out antes do produto | `HFX.camKeys`: punch-in no nascimento do mascote, empurrão lento no gráfico e pan para o financeiro, afastamento em "Qual", close no rosto em "aprender", close nos óculos em "confiança", telhado → terreno, leve empurrão em "confiar" |
| IA aprendendo como aluno | `learn.html`: sala escura, TV com "aula" (Comercial ✓, Financeiro ✓, "4,2 = 3,8 ✓", "Aprendido! ⭐"); o mascote numa carteira (camada do mascote) acena, anota no caderno, pula de alegria e ganha uma estrelinha |
| Transição 2D → 3D → 2D | maturidade → dashboards: a cena inteira vira como página (rotateY) e a nova entra pelo verso; o mascote fica plano e pula para a página nova |
| CTA mais atrativo | `cta.html`: o telhado-mascote despenca num terreno vazio e fica tonto; prédio isométrico se monta (1 Inicial → 5 Otimizado), marcador "você está aqui" para no 3º andar, o mascote volta para o topo; o andar marcado vira um botão gigante, íris roxa com raios, cursor clica, selo "R$ 0 · sem custo", pílula do link; a assinatura nasce do botão |

---

# SPEC · Diagnos Data, 60s — redesenho v2 (2026-12-09)

Pedido do dono (melhorias agressivas sobre a v1 abaixo): abertura com as palavras no centro da tela no ritmo da fala;
o mascote "IA" nasce na palavra "IA" e participa de todas as cenas até a demo, moldando-se ao cenário; demo com o
relatório enviado ao cliente por link, num MacBook sobre fundo escuro, com mudanças de ângulo e efeitos nas trocas de
página; "metodologia DAMA" no lugar de DAMA-DMBOK; logo final só com o SVG oficial da Rhema Data (as 5 barras são da
marca do Diagnos); logo e nome do Diagnos na primeira menção, com a pronúncia "Diágnos Data"; narrador Rafael
(fish-audio) com checagem de fluidez; quebras de expectativa alternando claro e escuro.

| Decisão v2 | Execução |
| --- | --- |
| Abertura | "Sua" já entrando no quadro 0; palavras centralizadas, cada uma no quadro em que é falada (blur + escala, 0,22 s) |
| Mascote contínuo | `compositions/mascot.html`, corpo = caminho SVG de 120 pontos que se transforma: quadrado → (cobre a tela) → óculos escuros em "confiança" → telhado → quadrado pulando nos painéis → engole os painéis → selo "auditável" → quadrado no preto → se divide nas 5 barras do Diagnos |
| Claro / escuro | claro (gancho, conflito) → **escuro** (o mascote cobre a tela em "Ninguém sabe") → escuro (whip-pan) → **claro** (íris a partir do mascote em "O problema") → claro (cortina) → **corte seco para o preto** ("O Diagnos Data") → **claro** (voo para dentro da tela) → **escuro** (o botão do CTA vira a tela) |
| Demo | MacBook CSS 3D (tampa com notch, barra de menus, navegador com URL do portal, base com teclado e trackpad); página real `/r/[token]` do lead fictício; ângulos: de cima com a tampa abrindo · 3/4 · frontal fechado · whip-pan · contra-plongée; índice, barra de risco e plano saltam da tela (translateZ) |
| Assinatura | `logo-dark.svg` oficial (mesmo arquivo de `public/` do app), sem a marca de barras; lema palavra a palavra |

A seção abaixo é a v1 e continua valendo onde a v2 não muda nada (tokens, faixa segura, proibições).

---

# SPEC · Diagnos Data, 60s (redesenho HyperFrames)

Modo: **criação livre autônoma** (video-shotcraft `pipeline.md`), render em **HyperFrames**; os cards do
video-shotcraft são o vocabulário de movimento, portados para GSAP com os parâmetros das demos.
Roteiro: `docs/video/diagnos-60s/roteiro.md` (narração intocada). Direção anterior: `video/DIRECTION.md`.

## 0 · Produto e decisões

**Briefing.** Diagnos Data (Rhema Data): diagnóstico de maturidade de dados em 10 dimensões DAMA-DMBOK2,
5 níveis (Inicial → Otimizado), índice + ponto mais frágil + relatório com plano de ação. Público: diretores
e líderes de dados/BI. Ideia central: antes da IA, confiar nos próprios dados. Metáfora única: a casa
construída pelo telhado.

| Requisito | Decisão de execução |
| --- | --- |
| ≤ 60,0s, Reels/TikTok + LinkedIn | 1797 quadros a 30fps (59,9s). Duas saídas: 1080×1920 e 1080×1350 recomposta |
| Narração em off | fish-audio, voz "Narrador Propagandas" (s3-pro, speed 1.2), tom: provocativo → firme → confiante. **A voz é o relógio**: todo texto entra na palavra falada (±3 quadros) |
| Quadro 0 = gancho | "Investe em IA." já na tela, sem fade nem logo |
| Telas reais (37–50s) | Capturas do app local com lead fictício (`public/screens/`), PDF do gerador real sem Arsenal |
| Zonas seguras 9:16 | Faixa do HyperFrames: 288–1248 px na vertical, 120–888 px na horizontal, para todo texto e produto |
| ≤ 6 palavras na tela | Títulos curtos do roteiro; legenda queimada não repete a voz |
| SFX reais | Freesound CC0 (via video-shotcraft `sfx-source.py`) mixados com o real-sfx; nada sintetizado |
| Trilha | Mixkit (licença livre de uso comercial, sem atribuição) a ~0,14 sob a voz; entrega com e sem trilha |
| Proibido | agentes, pesquisa automatizada, LLM, Arsenal, estatística de mercado; R$ 4,2/3,8 mi são fictícios |

## 1 · Direção visual (tokens do produto, não "pele de promo")

Fonte: `src/app/globals.css` e `docs/branding-kit.pdf`.

- **Chão**: papel `#F8F7FC` (o fundo do próprio app), sem textura. Superfícies: cartão branco `#FFFFFF`, borda `#DCD5E6` 2 px, raio 28 px (o `rd-card` do app).
- **Tinta**: títulos `#3B1F6B`, texto `#333333`. **Acento**: o degradê de onda da marca (`#9682BD → #3B1F6B`, listras horizontais do logo "rhema"), só na palavra que carrega a ideia de cada cena. Vermelho `#B91C1C` só para erro/divergência/ponto frágil. Verde-azulado `#0F766E` só para "auditável".
- **Tipo**: Poppins 600, tracking −0.032em. Títulos 9:16 em 118 px (6,1% da altura), gancho 170 px; 4:5 em 96 px. Corpo Inter 500, ≥ 40 px.
- **Meio**: a interface do Diagnos. Cartões do app, a marca de voz de 5 barras (os 5 níveis) e as listras de onda. Movimento do meio: **dados que falam** — barras sobem como níveis, cartões pousam na sua vaga real.
- **Luz e profundidade**: sombra de cartão `0 24px 60px rgba(59,31,107,.14)`; sem brilho, sem neon, sem vinheta, sem grão.

**Tokens de movimento** (preset "专业信赖 / B2B" ajustado pela easing da marca):

| Papel | Curva | Duração |
| --- | --- | --- |
| Entrada / pouso | `expo.out` ≈ easing da marca `cubic-bezier(.16,1,.3,1)` | 0,45–0,6 s (13–18 q) |
| Câmera / reposição | `power2.inOut` | 0,8 s (24 q) |
| Saída / mergulho | `power3.in` | 0,25–0,35 s |
| Queda com peso (tijolos, gancho) | `power2.in` + pouso com 2 q de congelamento | 10 q |
| Sem overshoot em números e telas; mola só em posição (amortecimento 0,8). Stagger: palavras 3 q, itens 4 q. Título pousado fica parado até sair. |

## 2 · Funções → cards (um card herói por cena, nenhum repetido)

| Cena (fala) | Card video-shotcraft (variante) | Por quê |
| --- | --- | --- |
| Gancho "investe em IA" | `gradient-word-sweep` | carregar UMA palavra-chave ("IA") com a onda da marca, rápido (15–20 q) e com frente de onda mais clara |
| "…se o relatório está certo" | `crash-zoom-punch` (rebote) | apontar à força o "?" no número do relatório: 6 q de empurrão, rebote 4% |
| Comercial × Financeiro | `chart-live-moves` (contexto real de gráfico) | gráfico de verdade com eixos e leituras grandes; o acento só no evento (a divergência) |
| "a IA vai aprender" | `bezier-source-converge-merge` | os dois números correm pelas curvas e são engolidos pela IA (encolhem em 3 fases) |
| "erra mais rápido" | `gauge-readout-moves` A (needle-sweep) | velocidade e precisão: varredura de autoteste e queda ao valor |
| Maturidade de dados | `impact-feedback` B (só o congelamento de 2 q, sem números de dano) + `marker-underline-title` | as tags caem como tijolos soltos; o traço de marcador sublinha "maturidade" |
| "ter dashboard" → "confiar no número" | `cloner-depth-echo` (metade "absorver") | muitos painéis são sugados para UMA métrica com selo "auditável" |
| Diagnos Data (telas reais) | `graze-face-tour` | câmera rasante sobre as telas reais; os elementos citados flutuam com sombra e pousam na sua vaga |
| "plano de ação" | `card-flip-reveal` (1 cartão) | a página do relatório vira e mostra o plano |
| CTA + casa | `ui-strip-away-outro` | a interface evapora do perímetro ao centro e só sobra o botão "Iniciar diagnóstico" |
| Assinatura | `logo-shrink-wordmark-lockup` (adaptado) | o botão vira a marca de voz e entrega para o logo; lema palavra a palavra na voz |

## 3 · Storyboard (9:16; tempos = palavra falada, `words-vertical.json`)

| # | Janela | Herói (um movimento) | Texto na tela (entra na palavra) | Som | Passagem |
| --- | --- | --- | --- | --- | --- |
| 1 | 0–1,8 s | "Investe em IA." gigante; a onda varre "IA" em 18 q (0,95→1,55 s) | "Investe em IA." (q0) | — | corte seco em "nem" |
| 2 | 1,8–4,4 | relatório em cartão; empurrão de 6 q no "?" vermelho em "certo" (3,47 s) | "Nem sabe se o relatório está certo." | hit no "?" | corte em "O comercial" |
| 3 | 4,4–12,3 | gráfico de receita: barra do comercial sobe (4,47→5,80), alvo pousa em "meta", barra do financeiro em "3,8"; colchete vermelho na diferença em "Qual" | "Comercial R$ 4,2 mi" · "Financeiro R$ 3,8 mi" · "Qual está certo?" | 2 pops de valor, whoosh curto no colchete | as barras viram os dois nós "4,2" e "3,8" |
| 4 | 12,3–16,1 | curvas desenham, nós deslizam e são engolidos pela IA em "aprender" (15,0 s) | "Ninguém sabe." → "E a IA aprende com isso." | whoosh de sucção + baque | a IA sobe e os medidores montam |
| 5 | 16,1–22,9 | dois medidores; varredura de autoteste em "auditar" (18,72): velocidade fica alta, precisão cai ao vermelho | "Não erra menos." → "Erra mais rápido." + "E com confiança." | 2 "tsss" de agulha, tique no pouso | corte em "O problema" |
| 6 | 22,9–31,6 | telhado com a IA flutuando sobre um terreno vazio; 3 tags caem e travam 2 q no pouso | "Maturidade de dados" (marcador em "maturidade") · "sem dono" · "regra divergente" · "acesso aberto" | 3 baques de tijolo | corte em "Data driven" |
| 7 | 31,6–35,6 | 6 painéis enfeitados; risco em "dashboard"; em "confiar" todos são sugados para uma métrica com selo | "ter dashboard" (riscado) → "confiar no número" | whoosh reverso + "tum" na fusão | a métrica cresce e vira a tela |
| 8 | 35,6–46,6 | voo rasante sobre telas reais (landing → pergunta com 5 níveis → índice → barras); cada elemento citado pousa na vaga; a página do PDF vira em "plano" | "Diagnos Data" · "< 10 min" · "10 dimensões" + "DAMA-DMBOK2, referência mundial" · "Índice de maturidade" · "Ponto mais frágil" · "Plano de ação" | toques de pouso suaves, 1 flip | a página encolhe para a fundação da casa |
| 9 | 46,6–53,7 | a casa se monta na ordem certa (fundação, 5 andares, telhado com a IA); em "Faça" a landing real evapora em camadas e sobra o botão | "Em que andar você está?" · "Faça o diagnóstico sem custo" · "link na bio" | riser → impacto no telhado (o único da peça) | o botão vira a marca de voz |
| 10 | 53,7–59,9 | marca de voz → logo rhemadata (revela da esquerda), lema palavra a palavra | "Onde os dados falam, as decisões prosperam" | acorde/pad curto no logo | segura até o fim (≥ 1,5 s parado) |

**4:5 (LinkedIn)**: mesmas cenas, recompostas na faixa 90–1260 × 90–990; título acima, objeto abaixo; os tempos vêm de `words-linkedin.json`.

## BANNED

Fundo escuro com neon/brilho; partículas; glass; três cartões em fila; logo no canto; título que continua
deslizando depois de pousar; tudo entrando junto; cada elemento entrando com fade+sobe; o mesmo whoosh em
todo corte; números de "dano"/combo (impact-feedback B é jogo demais para B2B); quadro 0 vazio.

## QA (quadros a conferir)

0 (gancho na tela) · 54 (onda completa em "IA") · 110 (empurrão no "?") · 330 (colchete "Qual") · 450 (sucção) ·
600 (medidores pousados) · 900 (tags) · 1030 (métrica com selo) · 1160/1220/1300/1350/1385 (telas) ·
1500 (casa) · 1590 (botão sozinho) · 1796 (lema completo). Sincronia texto × fala ≤ 3 q; texto dentro da faixa segura.
