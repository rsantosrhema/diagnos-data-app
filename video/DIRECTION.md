# Direção de movimento: Diagnos Data, 60s

Linguagem de movimento do vídeo. Toda cena segue esta folha; um desvio precisa estar anotado aqui com o motivo.

## Intenção

- **Mensagem:** antes de investir em IA, confie nos próprios dados; o Diagnos mostra em que andar você está.
- **Três adjetivos:** firme, preciso, confiável. Eles excluem overshoot em números, brilho decorativo e transições "de template".
- **Matriz de tom:** calmo + preciso (personalidade **Corporate**) do meio ao fim. De 0 a 24s o vídeo vai para o lado cinético: cortes secos no ritmo da fala, sem trocar de curva.

## Especificação

| Propriedade | Escolha |
| --- | --- |
| Curva de entrada (≈90% dos movimentos) | Easing da marca `cubic-bezier(0.16, 1, 0.3, 1)`: chega rápido e assenta |
| Curva de saída | `cubic-bezier(0.7, 0, 0.84, 0)`, só para o que sai de cena |
| Unidade de tempo | 0,4s (12 quadros a 30fps). Micro = 6q, entrada = 12q, objeto grande = 18q, câmera = 24q |
| Transição entre cenas | **Corte seco** na palavra falada, 1 quadro antes dela, o vídeo todo. De 24s em diante a continuidade vem de dentro da cena: o dashboard se desmonta e vira a métrica, o notebook sai quando o celular entra, as páginas do relatório saem do celular, a casa sobe e o celular entra. Sem wipe, giro ou crossfade decorativo |
| Stagger | 3 quadros (100ms) entre palavras de um mesmo título; 4 quadros entre barras e tags |
| Intensidade | Texto sobe no máximo 28px; escala 0,96→1; **zero overshoot em números e telas** |
| Pausa | Pelo menos 0,3s parado depois de cada batida; o lema final segura até o último quadro |

## Hierarquia

- **Herói:** a ideia que está sendo falada naquele momento (um título ou um objeto, nunca os dois disputando).
- **Apoio:** o objeto que dá contexto ao título; entra antes ou depois dele, nunca no mesmo quadro.
- **Textura:** as ondas lavanda do manual da marca no rodapé e a marca de voz (5 barras) acompanhando o narrador. Sem partículas, sem grade, sem brilho.

## Cor com significado (nunca reatribuída)

- Roxo `#4A2C7D` / `#3B1F6B`: a marca, estrutura, o que está certo.
- Vermelho `#B91C1C`: erro, divergência, o "?" e o ponto mais frágil.
- Verde-azulado `#0F766E`: auditável, confiança.
- Fundo off-white `#F8F7FC` o vídeo todo (o assunto é clareza; nada de fundo escuro com neon).

## O que fica parado

- O fundo e as ondas (só derivam devagar, sem cortes).
- Texto que está sendo lido: entra uma vez e não pulsa.
- As telas reais do produto: nada dentro delas se mexe. Só a câmera aproxima e um contorno desenha o elemento citado.
- O logo da Rhema Data: entra uma vez, sem giro nem brilho.

## Desvios deliberados

- **Brilho:** só no ícone da IA, porque ele significa "hype". Quando a IA recebe os números divergentes, o brilho fica instável. Não aparece em nenhum outro lugar.
- **Peso físico nas tags:** as três tags caem como tijolos (aceleram ao cair e assentam com 3% de compressão). É o único quique do vídeo, porque a fala é sobre peso solto sem estrutura.
- **Um "uau" só:** a casa se remontando na ordem certa (50–56s). Nenhum outro momento compete com ele.

## Mapa de energia

Gancho seco (0–4s) → tensão crescente com cortes a cada 1,5–3s (4–24s) → virada para o diagnóstico, mais calma (24–37s) → produto em passos legíveis (37–50s) → a casa se monta, o pico (50–54s) → assinatura parada, segura até o fim.
