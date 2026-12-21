# Vídeo Diagnos Data (60s)

> **Versão atual: redesenho v2 em HyperFrames** (`hf-src/`): narração com a voz **Rafael** do fish-audio, abertura em
> tipografia cinética, mascote "IA" contínuo do quadro 0 até o logo do Diagnos, transições sobrepostas alternando
> claro e escuro, demo no **MacBook 3D** com o relatório público (`/r/[token]`) e assinatura só com o logo oficial da
> Rhema Data. A versão em Remotion (`src/`) continua no repositório como fonte de dados (narração, tempos por palavra,
> capturas). Decisões: `hf-src/SPEC.md`.

## Como renderizar

```bash
cd video
source .tools/env.sh                 # ffmpeg/ffprobe do venv local + atalho `hf` para o CLI do HyperFrames
node scripts/make-narration.mjs      # monta a voz (blocos do fish-audio em public/audio/fish-rafael/), -16 LUFS, pausas regularizadas
node scripts/align-narration.mjs     # tempos por palavra (Whisper) → src/data/words-*.json
node hf-src/build.mjs                # gera hf-vertical/ e hf-linkedin/ (NO_MUSIC=1 → sem trilha)
bash out/hf/render-all.sh            # 4 renders base: vertical/linkedin, com e sem trilha
node scripts/sfx-sheet.mjs vertical out/hf/base-vertical.mp4      # folha de SFX a partir das palavras e cenas
(cd ../.claude/skills/real-sfx && python3 scripts/mix.py ../../../video/out/sfx-work/cues-vertical.json \
   --out ../../../video/out/diagnos60-vertical.mp4 --voice-safe --voice-depth light --no-match-layer)
# idem para linkedin e para as bases *-nobgm.mp4 (saídas *-sem-trilha.mp4)
```

- **Cenas**: `hf-src/compositions/*.html`, uma por trecho do roteiro, mais `mascot.html` (camada própria do mascote,
  do quadro 0 até a divisão nas 5 barras do Diagnos). Nenhum tempo é escrito à mão: tudo lê `DIAG.w(fala, palavra)`.
- **Transições**: cada cena entra `lead` s antes da 1ª palavra e a anterior continua 0,7 s por baixo (`SCENES`/`TAIL`
  em `hf-src/build.mjs`): empurrão, mascote cobrindo a tela (claro → escuro), whip-pan, íris (escuro → claro), cortina
  diagonal, corte seco para o preto, voo para dentro da tela do notebook e botão que vira a tela.
- **Demo**: `hf-src/compositions/product.html` monta o MacBook em CSS 3D e usa `public/screens/portal-desk-full.png`
  (página inteira do relatório público do lead fictício, 1440 px a 2x). Para recapturar: app local na porta 3100
  (`NEXT_PUBLIC_APP_URL=http://localhost:3100 npx next dev -p 3100`) e
  `PORTAL_TOKEN=<token local> node scripts/capture-portal-desktop.mjs`.
- **Voz**: fish-audio, voz "Rafael" (`0ffee1af32254090b3630823baade12b`, s3-pro, velocidade 1.15), em 4 blocos longos
  (menos emendas = prosódia contínua). "Diágnos" e "I.A." no texto enviado acertam a pronúncia. A fluidez foi
  conferida com Whisper local (transcrição 100% igual ao roteiro), EBU R128 (blocos normalizados em -16 LUFS) e as
  pausas entre frases regularizadas em 220–400 ms, com respiros maiores só nas viradas de cena (`gapMs`).
- **Efeitos**: gravações reais CC0 do Freesound em `sfx-library/` (créditos em `sfx-library/FREESOUND-CREDITS.md`) e
  cliques do uisfx, posicionados por `scripts/sfx-sheet.mjs` e mixados pelo real-sfx com a voz protegida.
- **Trilha**: Mixkit "House Vibez" (licença Mixkit, uso comercial sem atribuição) a 0,12 sob a voz.

---

## Versão anterior (Remotion)

Motion graphic de divulgação do Diagnos Data, em Remotion (React + TypeScript). Projeto isolado: tem `package.json` próprio e o app Next da raiz não depende dele (`video/` está fora do `tsconfig` e do ESLint da raiz).

- Roteiro (fonte única da narração e do texto na tela): `docs/video/diagnos-60s/roteiro.md`
- Direção de movimento: `DIRECTION.md`
- Saídas: `out/diagnos60-vertical.mp4` (1080×1920, Reels/TikTok), `out/diagnos60-linkedin.mp4` (1080×1350), `out/diagnos60.srt` (e `out/diagnos60-linkedin.srt`, com o CTA do LinkedIn)
- Revisão: `out/review/` (storyboard, folhas de contato 1 quadro/s e relatório do verificador)

## Renderizar

```bash
cd video
npm install
npm run studio            # pré-visualização interativa
npm run render            # as duas versões em out/
npm run srt               # legendas .srt
npm run review            # storyboard + folhas de contato em out/review/
npm run verify            # zona segura, colisão de textos e sincronia texto × fala
```

Composições: `Diagnos60-Vertical`, `Diagnos60-LinkedIn` e uma por cena (`Vertical-01-Gancho` … `LinkedIn-09-Assinatura`), para revisar cena a cena no Studio.

**Licença do Remotion:** é gratuito para pessoas físicas e empresas com até 3 pessoas. Acima disso, a Rhema Data precisa de uma licença de empresa (remotion.pro) antes de usar comercialmente.

## Como o vídeo é montado

| Arquivo | Papel |
| --- | --- |
| `src/brand.ts` | Tokens da marca (cores, fontes, curvas, unidade de tempo). Nenhuma cena tem hex solto |
| `src/data/narration.json` | As falas do roteiro, na ordem, com a grafia fonética usada só pelo TTS provisório |
| `src/data/words-*.json` | Tempo de cada palavra da narração (gerado por `npm run align`) |
| `src/timeline.ts` | Todos os tempos do vídeo: cada corte e cada texto entra na palavra falada. Nada de número mágico nas cenas |
| `src/layout.ts` | Geometria de cada formato e zonas seguras (9:16: 250px topo, 420px base, 140px direita) |
| `src/scenes/*` | Uma cena por linha do roteiro |
| `src/schema.ts` | Props: gancho, CTA, trilha. Gancho e CTA são props para testes A/B |
| `public/screens/` | Capturas reais do app (lead fictício) + `manifest.json` com a posição dos elementos citados |

### Gancho e CTA (A/B)

Passe props na renderização, sem duplicar cenas:

```bash
npx remotion render Diagnos60-Vertical out/teste-b.mp4 \
  --props='{"variant":"vertical","hook":{"line1":"Outro gancho.","line2":"Segunda linha."},"cta":{"title":"Faça o diagnóstico sem custo","link":"link na bio"},"music":null,"narration":true}'
```

Se o gancho mudar a fala, mude também a linha `hook1`/`hook2` em `src/data/narration.json`, gere a narração e rode `npm run align`.

## Narração

A narração atual é **provisória**: voz neural pt-BR **Thalita** (`pt-BR-ThalitaMultilingualNeural`) gerada pelo [edge-tts](https://github.com/rany2/edge-tts), gratuito e sem chave, a +12% de velocidade. Serve para marcar o tempo; não imita nenhuma pessoa real. O edge-tts usa o serviço de leitura em voz alta do Microsoft Edge (não é uma API oficial): para a peça publicada, prefira a locução real ou um TTS com licença comercial.

### Trocar pela locução real

1. Grave um WAV PCM 16 bits (mono ou estéreo, qualquer taxa) por versão, com o texto exato do roteiro. A única diferença entre as duas é o CTA ("Link na bio." × "Link no primeiro comentário.").
2. Salve como `public/audio/narration-vertical.wav` e `public/audio/narration-linkedin.wav`.
3. Rode `npm run align` (atualiza `src/data/words-*.json`), depois `npm run verify`, `npm run srt` e `npm run render`.

As cenas não mudam: todos os tempos são recalculados a partir das palavras. Se a locução real passar de ~58,5s, o lema não termina antes dos 60s; nesse caso, veja "Duração" abaixo.

### Alinhamento (Whisper)

`npm run align` usa o whisper.cpp com timestamps por token (DTW). O áudio é cortado nas pausas e cada trecho é transcrito separadamente, porque o DTW erra perto de pausas longas; as palavras transcritas são casadas com o texto do roteiro por distância de edição.

Instalação (uma vez; fica em `video/whisper.cpp` e `video/.tools`, ignorados pelo git):

```bash
python3 -m venv .tools && .tools/bin/pip install cmake
git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp whisper.cpp
cd whisper.cpp && PATH="$PWD/../.tools/bin:$PATH" cmake -B build -DCMAKE_BUILD_TYPE=Release && \
  PATH="$PWD/../.tools/bin:$PATH" cmake --build build -j 8 --target whisper-cli
```

Modelo: `ggml-large-v3-turbo.bin` em `whisper.cpp/` (ou aponte `WHISPER_MODEL` para outro caminho). O download do Hugging Face é bloqueado pelo proxy TLS da rede da Rhema; nesta máquina foi usado o modelo já instalado pelo Meetily (`~/Library/Application Support/com.meetily.ai/models/`, por link simbólico). Em outra rede: `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin`.

### Narração provisória

`npm run narration` gera os WAVs a partir de `src/data/narration.json` (voz, velocidade e pausas estão no próprio JSON; o campo `tts` traz a grafia usada só pela voz sintética, por exemplo "I.A." e "DAMA D M BOK"). Requer o edge-tts no venv local:

```bash
python3 -m venv .tools && .tools/bin/pip install edge-tts
```

Outras vozes pt-BR do edge-tts: `pt-BR-AntonioNeural` (masculina) e `pt-BR-FranciscaNeural`. Para trocar, mude `voice.name` no JSON e rode `npm run narration && npm run align`.

## Trilha e efeitos sonoros

Não há trilha licenciada no projeto. Para incluir uma:

```bash
npx remotion render Diagnos60-Vertical out/diagnos60-vertical.mp4 \
  --props='{"variant":"vertical","hook":{"line1":"Investe em IA.","line2":"Nem sabe se o relatório está certo."},"cta":{"title":"Faça o diagnóstico sem custo","link":"link na bio"},"music":{"src":"audio/trilha.mp3","volume":0.25},"narration":true}'
```

A trilha cai para 35% do volume enquanto há fala e sai em fade nos últimos 1,5s, para a voz ficar sempre inteligível. Pontos de impacto para SFX (`timeline.impacts`, quadros a 30fps, versão vertical com a narração provisória):

| Momento | Quadro | Segundo |
| --- | --- | --- |
| Corte seco do gancho ("nem") | 61 | 2,03 |
| O "?" entre as barras ("Qual") | 326 | 10,87 |
| A casa começa a se montar ("Antes") | 1408 | 46,93 |
| Entrada do logo da Rhema Data | 1621 (LinkedIn: 1641) | 54,03 (54,70) |

## Capturas de tela

`node scripts/capture-screens.mjs` (com `npm run dev` na raiz, Supabase local em Docker, `APP_URL=http://localhost:3100`). O script:

- recusa qualquer URL que não seja local;
- apaga e recria só o lead fictício (`ana.souza@exemplo.com`, "Empresa Exemplo Ltda"), pela própria landing;
- responde o questionário com índice 2,82 (Estruturado) e Qualidade de Dados no nível 1 (o ponto mais frágil);
- cria o link do portal `/r/[token]` direto no banco local, sem passar pelo `/admin`;
- grava as capturas e o `manifest.json` com as caixas dos elementos que a narração cita.

As páginas do relatório (`report-p*.png`) saem do **gerador real** do app (`src/lib/report`) com os dados do mesmo lead fictício, sem análise de mercado e sem Arsenal Comercial:

```bash
# na raiz do repositório
REPORT_OUT_DIR=video/out/report npx vitest run --config video/scripts/report/vitest.config.mts
PDF_SCALE=4 swift video/scripts/pdf-to-png.swift video/out/report/relatorio-exemplo.pdf video/out/report/pages4
```

O `npm run pdf:sample` da raiz não foi usado: ele grava num caminho fixo do Windows e usa um layout próprio, diferente do relatório atual.

## Duração

Narração provisória: 57,7s (vertical) e 58,4s (LinkedIn). Os dois MP4 têm 59,9s (1797 quadros: com 1800 o AAC fecharia o contêiner em 60,011s) e o lema segura até o fim. O roteiro tem cerca de 171 palavras (não 165). Na velocidade natural, a voz Thalita leva 63,8s (vertical) e 64,6s (LinkedIn); só cabe a +12%. Se a locução real ficar mais lenta, o corte previsto no roteiro é "regra que muda de área pra área" (economiza ~1,3s).
