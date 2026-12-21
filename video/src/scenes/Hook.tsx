import { useCurrentFrame } from "remotion";
import { color } from "../brand";
import { useVideo } from "../context";
import { AIIcon, ReportCard } from "../components/Icons";
import { Title } from "../components/Title";
import { settle } from "../motion";
import { Window } from "./Window";

// 0–4,5s · "Sua empresa investe em IA… mas nem sabe se o próprio relatório está certo."
// Quadro 0 já mostra o gancho. Corte seco em "nem": a IA olha para o relatório e o "?" pisca.
export function Hook() {
  const frame = useCurrentFrame();
  const { tl, layout, props } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const cutAt = cue.hookNem - 1;
  const second = frame >= cutAt;
  const cx = stage.x + stage.width / 2;
  const cy = stage.y + stage.height / 2;

  // O olhar da IA vai para o relatório logo depois do corte
  const lookT = settle(frame, cutAt + 6, 9);
  // "?" pisca: aceso 9 quadros, apagado 5
  const blink = frame >= cue.hookCerto ? ((frame - cue.hookCerto) % 14 < 9 ? 1 : 0) : 0;
  const ai = second ? 330 : 520;
  const report = 400;

  return (
    <Window from={scenes.hook.from} to={scenes.hook.to}>
      {/* gancho maior que os demais títulos: é o que segura o scroll */}
      <Title lines={[[props.hook.line1]]} at={0} until={cutAt} mode="cut" size={layout.text.size * 1.6} />
      <Title lines={[[props.hook.line2]]} at={cutAt} mode="cut" size={layout.text.size * 1.12} />
      {!second ? (
        <div style={{ position: "absolute", left: cx - ai / 2, top: cy - ai / 2 }}>
          <AIIcon size={ai} glow={1} frame={frame} look={{ x: 0, y: -0.4 }} />
        </div>
      ) : (
        <>
          <div style={{ position: "absolute", left: cx - 420, top: cy - ai / 2 + 40 }}>
            <AIIcon size={ai} glow={0.9} frame={frame} look={{ x: lookT, y: 0.1 * lookT }} />
          </div>
          <div style={{ position: "absolute", left: cx - 30, top: cy - report * 0.64 }}>
            <ReportCard width={report} question={blink} tilt={3} />
          </div>
          {/* linha do olhar: a IA "olha" para o relatório */}
          <svg width={layout.width} height={layout.height} style={{ position: "absolute", inset: 0 }}>
            <line
              x1={cx - 420 + ai + 14}
              y1={cy + 40}
              x2={cx - 420 + ai + 14 + 60 * lookT}
              y2={cy + 40}
              stroke={color.glow}
              strokeWidth={6}
              strokeDasharray="4 14"
              strokeLinecap="round"
              opacity={lookT}
            />
          </svg>
        </>
      )}
    </Window>
  );
}
