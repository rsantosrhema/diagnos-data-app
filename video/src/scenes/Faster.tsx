import { useCurrentFrame } from "remotion";
import { alpha, color, font, unit } from "../brand";
import { useVideo } from "../context";
import { AIIcon } from "../components/Icons";
import { Title } from "../components/Title";
import { hash, linear, settle } from "../motion";
import { Window } from "./Window";

// Gráfico torto que a IA cospe: eixos certos, linha errada
function CrookedChart({ w, seed }: { w: number; seed: number }) {
  const h = w * 0.68;
  const pts = Array.from({ length: 6 }, (_, i) => {
    const x = w * 0.12 + (i / 5) * w * 0.78;
    const y = h * (0.25 + 0.55 * hash(seed * 7 + i));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <div style={{ width: w, height: h, borderRadius: w * 0.08, background: color.white, boxShadow: `0 10px 26px ${alpha(color.institutional, 0.14)}` }}>
      <svg width={w} height={h}>
        <line x1={w * 0.12} y1={h * 0.86} x2={w * 0.92} y2={h * 0.86} stroke={color.lavender} strokeWidth={4} />
        <line x1={w * 0.12} y1={h * 0.12} x2={w * 0.12} y2={h * 0.86} stroke={color.lavender} strokeWidth={4} />
        <polyline points={pts.join(" ")} fill="none" stroke={color.red} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function Gauge({ label, value, size, tone }: { label: string; value: number; size: number; tone: string }) {
  const r = size / 2 - 14;
  const angle = Math.PI * (1 - value);
  const nx = size / 2 + Math.cos(angle) * r * 0.82;
  const ny = size / 2 - Math.sin(angle) * r * 0.82;
  const arcEnd = { x: size / 2 + Math.cos(angle) * r, y: size / 2 - Math.sin(angle) * r };
  return (
    <div style={{ width: size, textAlign: "center" }}>
      <svg width={size} height={size / 2 + 16}>
        <path d={`M14,${size / 2} A${r},${r} 0 0 1 ${size - 14},${size / 2}`} fill="none" stroke={color.lavender} strokeWidth={22} strokeLinecap="round" />
        <path d={`M14,${size / 2} A${r},${r} 0 0 1 ${arcEnd.x.toFixed(1)},${arcEnd.y.toFixed(1)}`} fill="none" stroke={tone} strokeWidth={22} strokeLinecap="round" />
        <line x1={size / 2} y1={size / 2} x2={nx} y2={ny} stroke={color.ink} strokeWidth={8} strokeLinecap="round" />
        <circle cx={size / 2} cy={size / 2} r={13} fill={color.ink} />
      </svg>
      <div style={{ fontFamily: font.body, fontWeight: 500, fontSize: 44, color: color.ink, marginTop: 6 }}>{label}</div>
    </div>
  );
}

// 17–24s · "Só que IA em cima de dado que ninguém consegue auditar não erra menos.
// Erra mais rápido. E com confiança." A IA cospe gráficos tortos cada vez mais rápido;
// velocidade sobe, precisão cai.
export function Faster() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const vertical = layout.variant === "vertical";
  const ai = 290;
  const aiX = stage.x + 20;
  const aiY = stage.y + (vertical ? 40 : 30);

  // Ritmo de emissão acelera: o intervalo entre gráficos cai de 14 para 3 quadros
  const charts = [];
  let t0 = scenes.faster.from + 4;
  for (let k = 0; t0 < scenes.faster.to; k++) {
    const age = frame - t0;
    const interval = Math.max(3, 14 - k * 1.2);
    if (age >= 0 && age < 40) {
      const p = settle(frame, t0, 30);
      const dx = (vertical ? 470 : 560) * p * (0.7 + 0.5 * hash(k));
      const dy = (hash(k + 9) - 0.5) * 300 * p;
      charts.push(
        <div
          key={k}
          style={{
            position: "absolute",
            left: aiX + ai * 0.7 + dx,
            top: aiY + ai * 0.2 + dy,
            transform: `rotate(${(hash(k + 3) - 0.5) * 40 * p}deg) scale(${0.5 + 0.5 * p})`,
            opacity: age > 30 ? 1 - (age - 30) / 10 : 1,
          }}
        >
          <CrookedChart w={250} seed={k} />
        </div>,
      );
    }
    t0 += interval;
  }

  const speed = linear(frame, [cue.auditar, cue.confianca + 10], [0.15, 0.95]);
  const precision = linear(frame, [cue.auditar, cue.confianca + 10], [0.8, 0.1]);
  const gaugesIn = settle(frame, cue.auditar, unit.enter);
  // "E com confiança": a IA volta a brilhar firme, mesmo errando
  const glow = frame >= cue.confianca ? 1 : 0.5;
  const gaugeSize = vertical ? 390 : 360;

  return (
    <Window from={scenes.faster.from} to={scenes.faster.to}>
      <Title lines={[["Não erra menos."]]} at={cue.naoErra} until={cue.rapido - 1} mode="cut" />
      <Title lines={[["Erra mais", { t: "rápido.", color: color.red }]]} at={cue.rapido - 1} mode="cut" />
      <Title lines={[["E com confiança."]]} at={cue.confianca} y={layout.text.y + layout.text.size * 1.12} />
      {charts}
      <div style={{ position: "absolute", left: aiX, top: aiY }}>
        <AIIcon size={ai} glow={glow} frame={frame} look={{ x: 1, y: 0 }} unstable={frame < cue.confianca ? 0.6 : 0} />
      </div>
      <div
        style={{
          position: "absolute",
          left: stage.x,
          width: stage.width,
          top: stage.y + stage.height - gaugeSize / 2 - (vertical ? 170 : 140),
          display: "flex",
          justifyContent: "center",
          gap: vertical ? 60 : 140,
          opacity: gaugesIn,
          transform: `translateY(${(1 - gaugesIn) * 28}px)`,
        }}
      >
        <Gauge label="Velocidade" value={speed} size={gaugeSize} tone={color.primary} />
        <Gauge label="Precisão" value={precision} size={gaugeSize} tone={color.red} />
      </div>
    </Window>
  );
}
