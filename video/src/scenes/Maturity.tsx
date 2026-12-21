import { useCurrentFrame } from "remotion";
import { alpha, color } from "../brand";
import { useVideo } from "../context";
import { Brick, Roof } from "../components/House";
import { Title } from "../components/Title";
import { settle } from "../motion";
import { Window } from "./Window";

// 24–33s · "O problema não é falta de dado. É falta de maturidade de dados: indicador sem dono,
// regra que muda de área pra área, acesso liberado pra qualquer um."
// A casa construída pelo telhado: o telhado com a IA flutua sem paredes; as tags caem soltas.
export function Maturity() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const vertical = layout.variant === "vertical";
  const cx = stage.x + stage.width / 2;
  const roofW = vertical ? 700 : 620;
  const bob = Math.sin((frame - scenes.maturity.from) * 0.09) * 10;
  const roofIn = settle(frame, scenes.maturity.from, 18);
  const lotY = stage.y + stage.height - 30;
  const roofTop = stage.y - (vertical ? 30 : 60);
  const roofBottom = roofTop + roofW * 0.42 + 10;
  const brick = vertical ? 56 : 52;

  const bricks = [
    // empilham de baixo para cima: a primeira cai mais embaixo e nenhuma atravessa a outra
    { label: "sem dono", at: cue.tagDono, x: cx - 330, y: lotY - 150, rotate: -6 },
    { label: "regra divergente", at: cue.tagRegra, x: cx - 300, y: lotY - 270, rotate: 4 },
    { label: "acesso aberto", at: cue.tagAcesso, x: cx - 110, y: lotY - 390, rotate: -3 },
  ];

  return (
    <Window from={scenes.maturity.from} to={scenes.maturity.to}>
      <Title lines={[[{ t: "Maturidade", color: color.primary }], ["de dados"]]} at={cue.maturidade} />
      <div
        style={{
          position: "absolute",
          left: cx - roofW / 2,
          top: roofTop + bob,
          opacity: roofIn,
          transform: `translateY(${(1 - roofIn) * -60}px)`,
        }}
      >
        <Roof width={roofW} frame={frame} glow={0.7} />
      </div>
      {/* terreno sem fundação: só o contorno tracejado */}
      <div
        style={{
          position: "absolute",
          left: cx - roofW / 2,
          top: lotY + 30,
          width: roofW,
          height: 22,
          borderRadius: 10,
          border: `4px dashed ${alpha(color.institutional, 0.35)}`,
        }}
      />
      {bricks.map((b) => (
        // caem de logo abaixo do telhado: o telhado não tem nada embaixo para segurá-las
        <Brick key={b.label} label={b.label} at={b.at} x={b.x} y={b.y} rotate={b.rotate} size={brick} fallFrom={roofBottom} />
      ))}
    </Window>
  );
}
