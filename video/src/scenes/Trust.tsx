import { useCurrentFrame } from "remotion";
import { alpha, color, font, shadow, tracking, unit } from "../brand";
import { useVideo } from "../context";
import { SealIcon } from "../components/Icons";
import { Title } from "../components/Title";
import { hash, settle } from "../motion";
import { Window } from "./Window";

// Widget enfeitado do dashboard (decoração, não informação)
function Widget({ kind, w, h, seed }: { kind: number; w: number; h: number; seed: number }) {
  const palette = [color.primaryLight, color.glow, color.lavender, color.teal, color.red];
  const c = (i: number) => palette[(i + seed) % palette.length];
  let body = null;
  if (kind === 0) {
    body = (
      <svg width={w} height={h}>
        <circle cx={w / 2} cy={h / 2} r={h * 0.32} fill="none" stroke={c(0)} strokeWidth={h * 0.14} strokeDasharray={`${h * 0.9} ${h * 2}`} />
        <circle cx={w / 2} cy={h / 2} r={h * 0.32} fill="none" stroke={c(1)} strokeWidth={h * 0.14} strokeDasharray={`${h * 0.5} ${h * 2}`} strokeDashoffset={-h * 0.9} />
      </svg>
    );
  } else if (kind === 1) {
    body = (
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: h * 0.7, padding: `0 ${w * 0.12}px`, marginTop: h * 0.18 }}>
        {[0.4, 0.8, 0.55, 0.95, 0.3, 0.7].map((v, i) => (
          <div key={i} style={{ flex: 1, height: `${v * 100}%`, borderRadius: 6, background: c(i) }} />
        ))}
      </div>
    );
  } else {
    const pts = Array.from({ length: 7 }, (_, i) => `${(w * 0.1 + (i / 6) * w * 0.8).toFixed(0)},${(h * (0.25 + 0.5 * hash(seed + i))).toFixed(0)}`);
    body = (
      <svg width={w} height={h}>
        <polyline points={pts.join(" ")} fill="none" stroke={c(2)} strokeWidth={7} strokeLinejoin="round" />
      </svg>
    );
  }
  return <div style={{ width: w, height: h, borderRadius: 22, background: color.white, boxShadow: shadow.card, overflow: "hidden" }}>{body}</div>;
}

// 33–37s · "Data driven não é ter dashboard. É confiar no número."
// O dashboard enfeitado se desmonta e vira uma métrica sólida com selo de "auditável".
export function Trust() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const cx = stage.x + stage.width / 2;
  const cy = stage.y + stage.height / 2;
  const cols = 3;
  const w = 270;
  const h = 220;
  const gap = 24;
  const collapse = settle(frame, cue.confiar - 4, unit.big);
  const metricIn = settle(frame, cue.confiar + 6, unit.big);
  const sealIn = settle(frame, cue.confiar + 16, unit.enter);
  const enter = settle(frame, scenes.trust.from, unit.enter);

  const widgets = Array.from({ length: 6 }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = cx - (cols * w + (cols - 1) * gap) / 2 + col * (w + gap);
    const y = cy - (2 * h + gap) / 2 + row * (h + gap) - 40;
    // Desmonta: cada widget encolhe para o centro, onde nasce a métrica
    const tx = x + (cx - w / 2 - x) * collapse;
    const ty = y + (cy - h / 2 - y) * collapse;
    return (
      <div
        key={i}
        style={{
          position: "absolute",
          left: tx,
          top: ty + (1 - enter) * 30,
          opacity: enter * (1 - collapse),
          transform: `scale(${1 - collapse * 0.6}) rotate(${(hash(i) - 0.5) * 8 * collapse}deg)`,
        }}
      >
        <Widget kind={i % 3} w={w} h={h} seed={i} />
      </div>
    );
  });

  const mw = 800;
  const mh = 480;
  return (
    <Window from={scenes.trust.from} to={scenes.trust.to}>
      <Title lines={[[{ t: "ter dashboard", strikeAt: cue.dashboard }]]} at={cue.ter} until={cue.confiar - 1} colorDefault={color.ink} />
      <Title lines={[["confiar no", { t: "número", color: color.teal }]]} at={cue.confiar - 1} mode="cut" />
      {widgets}
      {/* a métrica única, sólida */}
      <div
        style={{
          position: "absolute",
          left: cx - mw / 2,
          top: cy - mh / 2 - 20,
          width: mw,
          height: mh,
          borderRadius: 36,
          background: color.white,
          border: `5px solid ${color.teal}`,
          boxShadow: `0 30px 70px ${alpha(color.teal, 0.16)}`,
          opacity: metricIn,
          transform: `scale(${0.96 + 0.04 * metricIn})`,
          padding: 48,
          boxSizing: "border-box",
        }}
      >
        <div style={{ fontFamily: font.body, fontWeight: 500, fontSize: 48, color: color.ink }}>Receita</div>
        <svg width={mw - 96} height={200} viewBox="0 0 544 150" preserveAspectRatio="none" style={{ marginTop: 24 }}>
          <polyline
            points="0,120 90,104 180,108 270,84 360,76 450,52 544,40"
            fill="none"
            stroke={color.teal}
            strokeWidth={10}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        <div
          style={{
            position: "absolute",
            right: 40,
            bottom: 36,
            display: "flex",
            alignItems: "center",
            gap: 14,
            opacity: sealIn,
            transform: `scale(${0.96 + 0.04 * sealIn})`,
            fontFamily: font.display,
            fontWeight: 600,
            letterSpacing: tracking,
            fontSize: 40,
            color: color.teal,
          }}
        >
          <SealIcon size={64} />
          auditável
        </div>
      </div>
    </Window>
  );
}
