import { useMemo } from "react";
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Background } from "./components/Background";
import { VoiceMark } from "./components/VoiceMark";
import { VideoProvider } from "./context";
import { loadFonts } from "./fonts";
import { LAYOUTS } from "./layout";
import type { VideoProps } from "./schema";
import { makeTimeline, type SceneId } from "./timeline";
import { Conflict } from "./scenes/Conflict";
import { Cta } from "./scenes/Cta";
import { Faster } from "./scenes/Faster";
import { Hook } from "./scenes/Hook";
import { Learn } from "./scenes/Learn";
import { Maturity } from "./scenes/Maturity";
import { Product } from "./scenes/Product";
import { Signature } from "./scenes/Signature";
import { Trust } from "./scenes/Trust";

loadFonts();

export const SCENES: { id: SceneId; name: string; Component: () => JSX.Element }[] = [
  { id: "hook", name: "01-Gancho", Component: Hook },
  { id: "conflict", name: "02-Comercial-x-Financeiro", Component: Conflict },
  { id: "learn", name: "03-IA-Aprende", Component: Learn },
  { id: "faster", name: "04-Erra-Mais-Rapido", Component: Faster },
  { id: "maturity", name: "05-Maturidade", Component: Maturity },
  { id: "trust", name: "06-Confiar-No-Numero", Component: Trust },
  { id: "product", name: "07-Diagnos", Component: Product },
  { id: "cta", name: "08-Em-Que-Andar", Component: Cta },
  { id: "signature", name: "09-Assinatura", Component: Signature },
];

// Trilha abaixo da voz: cai para 35% enquanto há fala (a voz sempre inteligível)
function musicVolumeAt(f: number, base: number, voice: { from: number; to: number }[]) {
  const speaking = voice.some((v) => f >= v.from - 6 && f <= v.to + 6);
  return speaking ? base * 0.35 : base;
}

export function Main(props: VideoProps & { only?: SceneId }) {
  const frame = useCurrentFrame();
  const layout = LAYOUTS[props.variant];
  const tl = useMemo(() => makeTimeline(props.variant), [props.variant]);
  const scenes = props.only ? SCENES.filter((s) => s.id === props.only) : SCENES;
  const showVoiceMark = frame < tl.scenes.signature.from;
  const markY = props.variant === "vertical" ? layout.text.y - 76 : 36;

  return (
    <VideoProvider value={{ layout, tl, props }}>
      <AbsoluteFill style={{ width: layout.width, height: layout.height, overflow: "hidden" }}>
        <Background />
        {scenes.map(({ id, Component }) => (
          <Component key={id} />
        ))}
        {showVoiceMark && <VoiceMark x={layout.text.x} y={markY} height={48} />}
        {props.narration && <Audio src={staticFile(`audio/narration-${props.variant}.wav`)} />}
        {props.music && (
          <Audio
            src={staticFile(props.music.src)}
            volume={(f) =>
              musicVolumeAt(f, props.music!.volume, tl.voice) *
              interpolate(f, [tl.durationInFrames - 45, tl.durationInFrames], [1, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })
            }
          />
        )}
      </AbsoluteFill>
    </VideoProvider>
  );
}
