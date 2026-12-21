import { useCurrentFrame } from "remotion";
import { alpha, color, font, tracking, unit } from "../brand";
import { useVideo } from "../context";
import { TargetIcon } from "../components/Icons";
import { Title } from "../components/Title";
import { settle } from "../motion";
import { Window } from "./Window";

// Valores fictícios do roteiro (não são dados de mercado)
const COMERCIAL = 4.2;
const FINANCEIRO = 3.8;
const DOMAIN_MAX = 4.6;

const brl = (v: number) => `R$ ${v.toFixed(1).replace(".", ",")} mi`;

// 4,5–12,5s · "O comercial diz que fez 4,2 milhões e quer receber pela meta. O financeiro diz
// que foi 3,8. Qual dos dois está certo?" Duas barras param em alturas diferentes; o "?" pulsa.
export function Conflict() {
  const frame = useCurrentFrame();
  const { tl, layout } = useVideo();
  const { cue, scenes } = tl;
  const { stage } = layout;
  const vertical = layout.variant === "vertical";

  const barW = vertical ? 290 : 270;
  const gap = vertical ? 150 : 200;
  const maxH = vertical ? 520 : 500;
  const base = stage.y + stage.height - 20;
  const cx = stage.x + stage.width / 2;
  const xs = [cx - gap / 2 - barW, cx + gap / 2];

  // A barra do comercial cresce enquanto ele fala e assenta no "4,2"
  const grow1 = settle(frame, cue.comercial, Math.max(unit.big, cue.comercialValue - cue.comercial + unit.micro));
  const grow2 = settle(frame, cue.financeiroValue, unit.big);
  const bars = [
    { label: "Comercial", value: COMERCIAL, t: grow1, labelAt: cue.comercial, valueAt: cue.comercialValue, fill: color.primaryLight },
    { label: "Financeiro", value: FINANCEIRO, t: grow2, labelAt: cue.financeiro, valueAt: cue.financeiroValue, fill: color.institutional },
  ];

  // O alvo da meta balança sobre a barra do comercial
  const swing = frame >= cue.meta ? Math.sin((frame - cue.meta) * 0.32) * 12 * Math.exp(-(frame - cue.meta) / 60) : 0;
  const targetIn = settle(frame, cue.meta, unit.enter);
  // "?" entre as barras: pulso de escala lento (não é número, pode respirar)
  const qT = settle(frame, cue.qual, unit.enter);
  const pulse = frame >= cue.qual ? 1 + 0.06 * Math.sin((frame - cue.qual) * 0.3) : 1;

  return (
    <Window from={scenes.conflict.from} to={scenes.conflict.to}>
      <Title lines={[["Qual está", { t: "certo?", color: color.red }]]} at={cue.qual} />
      {bars.map((b, i) => {
        const h = (b.value / DOMAIN_MAX) * maxH * b.t;
        // O valor entra quando é falado e assenta em 12 quadros (sem overshoot)
        const count = settle(frame, b.valueAt, unit.enter);
        const shown = b.value * count;
        const labelT = settle(frame, b.labelAt, unit.enter);
        return (
          <div key={b.label}>
            <div
              style={{
                position: "absolute",
                left: xs[i],
                top: base - h,
                width: barW,
                height: h,
                borderRadius: "22px 22px 6px 6px",
                background: b.fill,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: xs[i] - 40,
                width: barW + 80,
                // o rótulo do comercial sobe para dar lugar ao alvo da meta
                top: base - (b.value / DOMAIN_MAX) * maxH - (vertical ? 190 : 175) - (i === 0 ? 96 : 0),
                textAlign: "center",
                opacity: labelT,
                transform: `translateY(${(1 - labelT) * 20}px)`,
              }}
            >
              <div style={{ fontFamily: font.body, fontWeight: 500, fontSize: layout.text.small, color: color.ink }}>{b.label}</div>
              <div
                style={{
                  fontFamily: font.display,
                  fontWeight: 600,
                  fontSize: vertical ? 76 : 68,
                  letterSpacing: tracking,
                  color: color.institutional,
                  fontVariantNumeric: "tabular-nums",
                  opacity: frame >= b.valueAt ? 1 : 0,
                }}
              >
                {brl(shown)}
              </div>
            </div>
          </div>
        );
      })}
      {/* alvo da meta do comercial */}
      <div
        style={{
          position: "absolute",
          left: xs[0] + barW / 2 - 48,
          top: base - (COMERCIAL / DOMAIN_MAX) * maxH * grow1 - 100,
          transform: `rotate(${swing}deg) scale(${targetIn})`,
          transformOrigin: "bottom center",
          opacity: targetIn,
        }}
      >
        <TargetIcon size={96} />
      </div>
      {/* "?" entre as duas barras */}
      <div
        style={{
          position: "absolute",
          left: cx - 70,
          top: base - maxH * 0.55,
          width: 140,
          height: 140,
          borderRadius: 140,
          background: color.red,
          color: color.white,
          fontFamily: font.display,
          fontWeight: 600,
          fontSize: 100,
          lineHeight: "140px",
          textAlign: "center",
          opacity: qT,
          transform: `scale(${qT * pulse})`,
          boxShadow: `0 16px 40px ${alpha(color.red, 0.3)}`,
        }}
      >
        ?
      </div>
    </Window>
  );
}
