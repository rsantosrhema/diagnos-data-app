import { AbsoluteFill, useCurrentFrame } from "remotion";
import { alpha, color } from "../brand";
import { useVideo } from "../context";

// Fundo do vídeo inteiro: papel off-white e as ondas lavanda do manual da marca no rodapé.
// Textura: deriva lenta e contínua, nunca corta.
export function Background() {
  const frame = useCurrentFrame();
  const { layout } = useVideo();
  const { width: W, height: H } = layout;
  const bands = [
    { y: H * 0.8, amp: 26, len: 1.4, speed: 0.0021, fill: alpha(color.lavender, 0.35) },
    { y: H * 0.86, amp: 20, len: 1.1, speed: -0.0016, fill: alpha(color.lavender, 0.45) },
    { y: H * 0.92, amp: 14, len: 0.9, speed: 0.0012, fill: alpha(color.lavenderElevated, 0.6) },
  ];
  const path = (b: (typeof bands)[number]) => {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 24) {
      const y = b.y + Math.sin((x / W) * Math.PI * 2 * b.len + frame * b.speed * 2 * Math.PI) * b.amp;
      pts.push(`${x},${y.toFixed(1)}`);
    }
    return `M0,${H} L${pts.join(" L")} L${W},${H} Z`;
  };
  return (
    <AbsoluteFill style={{ backgroundColor: color.paper }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {bands.map((b, i) => (
          <path key={i} d={path(b)} fill={b.fill} />
        ))}
      </svg>
    </AbsoluteFill>
  );
}
