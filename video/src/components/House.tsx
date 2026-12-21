import { useCurrentFrame } from "remotion";
import { alpha, color, font, tracking, unit } from "../brand";
import { leave, settle } from "../motion";
import { AIIcon } from "./Icons";

// Os 5 níveis de cada dimensão (meta.escala_niveis em docs/snapshot-maturidade-dados.json)
export const LEVELS = ["Inicial", "Repetível", "Definido", "Gerenciado", "Otimizado"] as const;

type RoofProps = { width: number; frame: number; glow?: number };

// Telhado com a IA: o "investimento em IA" que a empresa quer pôr no topo
export function Roof({ width, frame, glow = 0.6 }: RoofProps) {
  const h = width * 0.42;
  return (
    <div style={{ position: "relative", width, height: h }}>
      <svg width={width} height={h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <path
          d={`M${width * 0.02},${h} L${width / 2},${h * 0.04} L${width * 0.98},${h} Z`}
          fill={color.primary}
          stroke={color.institutional}
          strokeWidth={6}
          strokeLinejoin="round"
        />
      </svg>
      <div style={{ position: "absolute", left: width / 2 - width * 0.14, top: h * 0.4 }}>
        <AIIcon size={width * 0.28} glow={glow} frame={frame} />
      </div>
    </div>
  );
}

type HouseProps = {
  width: number;
  // Quadros de montagem: fundação, cada andar (1→5) e telhado
  foundationAt: number;
  floorsAt: number[];
  roofAt: number;
  // Varredura dos andares (pergunta "em que andar você está?")
  scanAt?: number;
  labelSize: number;
};

// A casa na ordem certa: fundação, os 5 andares (níveis de maturidade) e só então o telhado
export function House({ width, foundationAt, floorsAt, roofAt, scanAt, labelSize }: HouseProps) {
  const frame = useCurrentFrame();
  const floorH = width * 0.15;
  const roofW = width * 1.08;
  const roofH = roofW * 0.42;
  const foundationH = width * 0.07;
  const total = roofH + floorH * 5 + foundationH;

  const f = settle(frame, foundationAt, unit.enter);
  const roofT = settle(frame, roofAt, unit.big);
  // Varredura: cada andar acende uma vez, de baixo para cima
  const scanIndex = scanAt !== undefined && frame >= scanAt ? Math.floor((frame - scanAt) / 7) : -1;

  return (
    <div style={{ position: "relative", width, height: total }}>
      {/* fundação */}
      <div
        style={{
          position: "absolute",
          left: -width * 0.06,
          width: width * 1.12,
          bottom: 0,
          height: foundationH,
          borderRadius: 10,
          background: color.institutional,
          transform: `scaleX(${f})`,
          opacity: f,
        }}
      />
      {/* andares 1→5 */}
      {LEVELS.map((label, i) => {
        const t = settle(frame, floorsAt[i], unit.enter);
        const lit = scanIndex === i;
        return (
          <div
            key={label}
            style={{
              position: "absolute",
              left: 0,
              width,
              bottom: foundationH + floorH * i + 4,
              height: floorH - 8,
              borderRadius: 14,
              background: lit ? color.primary : color.white,
              border: `5px solid ${color.primary}`,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              gap: labelSize * 0.5,
              paddingLeft: labelSize * 0.7,
              opacity: t,
              transform: `translateY(${(1 - t) * -60}px)`,
              fontFamily: font.display,
              fontWeight: 600,
              letterSpacing: tracking,
              fontSize: labelSize,
              color: lit ? color.white : color.institutional,
            }}
          >
            <span style={{ opacity: 0.6, fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
            <span>{label}</span>
          </div>
        );
      })}
      {/* telhado com a IA: só depois dos andares */}
      <div
        style={{
          position: "absolute",
          left: (width - roofW) / 2,
          bottom: foundationH + floorH * 5 - 6,
          opacity: roofT,
          transform: `translateY(${(1 - roofT) * -120}px)`,
        }}
      >
        <Roof width={roofW} frame={frame} glow={0.25} />
      </div>
    </div>
  );
}

type BrickProps = { label: string; at: number; x: number; y: number; rotate: number; size: number; fallFrom: number };

// Tag que cai como tijolo solto: acelera ao cair e assenta com uma compressão curta
export function Brick({ label, at, x, y, rotate, size, fallFrom }: BrickProps) {
  const frame = useCurrentFrame();
  if (frame < at) return null;
  const fall = leave(frame, at, 10);
  const landed = frame - (at + 10);
  const squash = landed >= 0 && landed < 6 ? 0.97 + 0.03 * (landed / 6) : 1;
  const top = fallFrom + (y - fallFrom) * fall;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top,
        transform: `rotate(${rotate * fall}deg) scaleY(${squash})`,
        transformOrigin: "center bottom",
        padding: `${size * 0.32}px ${size * 0.6}px`,
        borderRadius: size * 0.36,
        background: color.white,
        border: `5px solid ${color.red}`,
        color: color.red,
        fontFamily: font.display,
        fontWeight: 600,
        letterSpacing: tracking,
        fontSize: size,
        whiteSpace: "nowrap",
        boxShadow: `0 14px 30px ${alpha(color.red, 0.14)}`,
      }}
    >
      {label}
    </div>
  );
}
