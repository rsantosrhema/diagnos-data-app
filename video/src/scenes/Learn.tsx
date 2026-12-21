import { useCurrentFrame } from "remotion";
import { alpha, color, font, tracking } from "../brand";
import { useVideo } from "../context";
import { AIIcon } from "../components/Icons";
import { Title } from "../components/Title";
import { hash, linear, settle } from "../motion";
import { Window } from "./Window";

// 12,5–17s · "Ninguém sabe. E é com esses números que a IA vai aprender."
// Os dois números escorrem como dados para dentro da IA, que começa a piscar instável.
export function Learn() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const cx = stage.x + stage.width / 2;
  const ai = 380;
  const aiTop = stage.y + stage.height - ai - 20;
  const aiCx = cx;
  const aiCy = aiTop + ai / 2;
  const chipsY = stage.y + 30;
  const sources = [
    { text: "4,2", x: cx - 230, tint: color.primaryLight },
    { text: "3,8", x: cx + 230, tint: color.institutional },
  ];

  const drain = linear(frame, [cue.numeros, cue.numeros + 40], [0, 1]);
  const unstable = frame >= cue.numeros + 12 ? 1 : 0;

  // Gotas de dígitos descendo pelas curvas até a IA
  const drops = [];
  if (frame >= cue.numeros) {
    for (let s = 0; s < 2; s++) {
      for (let k = 0; k < 14; k++) {
        const born = cue.numeros + k * 3 + s;
        const t = linear(frame, [born, born + 22], [0, 1]);
        if (t <= 0 || t >= 1) continue;
        const src = sources[s];
        const p0 = { x: src.x, y: chipsY + 150 };
        const p1 = { x: src.x, y: aiCy - 40 };
        const p2 = { x: aiCx + (s === 0 ? -40 : 40), y: aiCy - 20 };
        const u = t * t;
        const x = (1 - u) * (1 - u) * p0.x + 2 * (1 - u) * u * p1.x + u * u * p2.x;
        const y = (1 - u) * (1 - u) * p0.y + 2 * (1 - u) * u * p1.y + u * u * p2.y;
        const glyph = src.text.replace(",", "")[k % 2];
        drops.push(
          <div
            key={`${s}-${k}`}
            data-decor
            aria-hidden
            style={{
              position: "absolute",
              left: x - 16 + (hash(k + s * 31) - 0.5) * 30,
              top: y - 24,
              fontFamily: font.display,
              fontWeight: 600,
              fontSize: 56,
              color: src.tint,
              opacity: 1 - t * 0.6,
            }}
          >
            {glyph}
          </div>,
        );
      }
    }
  }

  return (
    <Window from={scenes.learn.from} to={scenes.learn.to}>
      <Title lines={[["Ninguém sabe."]]} at={cue.ninguem} until={cue.learnE - 1} mode="cut" />
      <Title lines={[["E a", { t: "IA", color: color.primary }, "aprende com isso."]]} at={cue.learnE - 1} mode="cut" />
      {sources.map((s) => {
        const chipT = 1 - drain;
        return (
          <div
            key={s.text}
            style={{
              position: "absolute",
              left: s.x - 150,
              top: chipsY,
              width: 300,
              padding: "18px 0",
              textAlign: "center",
              borderRadius: 26,
              background: alpha(color.lavender, 0.6),
              border: `4px solid ${s.tint}`,
              fontFamily: font.display,
              fontWeight: 600,
              letterSpacing: tracking,
              fontSize: 84,
              color: s.tint,
              opacity: 0.25 + 0.75 * chipT,
              transform: `scaleY(${0.6 + 0.4 * chipT})`,
              transformOrigin: "bottom center",
            }}
          >
            {s.text}
          </div>
        );
      })}
      {drops}
      <div style={{ position: "absolute", left: aiCx - ai / 2, top: aiTop, transform: `scale(${settle(frame, cue.ninguem, 12) * 0.04 + 0.96})` }}>
        <AIIcon size={ai} glow={0.8} unstable={unstable} frame={frame} look={{ x: 0, y: -0.8 }} />
      </div>
    </Window>
  );
}
