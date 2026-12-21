import { useCurrentFrame } from "remotion";
import { color } from "../brand";
import { useVideo } from "../context";

const REST = [0.45, 0.8, 1, 0.65, 0.35];

type VoiceMarkProps = {
  x: number;
  y: number;
  height?: number;
  tint?: string;
};

// Marca de voz da Rhema: cinco barras que "falam" quando o narrador fala
export function VoiceMark({ x, y, height = 56, tint = color.primary }: VoiceMarkProps) {
  const frame = useCurrentFrame();
  const { tl } = useVideo();
  const speaking = tl.voice.some((v) => frame >= v.from && frame <= v.to + 2);
  const barW = height * 0.16;
  const gap = height * 0.12;
  return (
    <div style={{ position: "absolute", left: x, top: y, height, display: "flex", alignItems: "center", gap }}>
      {REST.map((rest, i) => {
        const talk = speaking ? 0.3 + 0.7 * Math.abs(Math.sin(frame * 0.42 + i * 1.7)) * rest : 0.28;
        const h = talk * height;
        return (
          <div
            key={i}
            style={{
              width: barW,
              height: Math.max(barW, h),
              borderRadius: barW,
              background: tint,
            }}
          />
        );
      })}
    </div>
  );
}
