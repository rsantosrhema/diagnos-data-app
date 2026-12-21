import { alpha, color, font, tracking } from "../brand";

type AIIconProps = {
  size: number;
  // Direção do olhar (-1..1)
  look?: { x: number; y: number };
  // Intensidade do brilho (0..1). O brilho só existe aqui: significa "hype".
  glow?: number;
  // 0..1: quanto o ícone está instável (piscando, deslocado)
  unstable?: number;
  frame?: number;
};

// Ícone da IA: um bloco roxo com olhos que olham para o que a fala cita
export function AIIcon({ size, look = { x: 0, y: 0 }, glow = 0, unstable = 0, frame = 0 }: AIIconProps) {
  const flicker = unstable > 0 ? (Math.sin(frame * 2.3) > 0.35 ? 1 : 0.55) : 1;
  const glowNow = glow * (unstable > 0 ? flicker : 1);
  const jitter = unstable * Math.sin(frame * 3.1) * size * 0.02;
  const eye = size * 0.13;
  const pupil = eye * 0.5;
  return (
    <div style={{ width: size, height: size, position: "relative", transform: `translateX(${jitter}px)` }}>
      {/* brilho como gradiente radial: sombras com desfoque grande saem em blocos no Chrome headless */}
      {glowNow > 0 && (
        <div
          style={{
            position: "absolute",
            left: -size * 0.6,
            top: -size * 0.6,
            width: size * 2.2,
            height: size * 2.2,
            background: `radial-gradient(closest-side, ${alpha(color.glow, 0.7 * glowNow)} 45%, ${alpha(color.glow, 0.28 * glowNow)} 68%, ${alpha(color.glow, 0)} 100%)`,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: size * 0.28,
          background: `linear-gradient(160deg, ${color.primaryLight}, ${color.institutional})`,
          boxShadow: `0 ${size * 0.05}px ${size * 0.12}px ${alpha(color.institutional, 0.22)}`,
          opacity: 0.85 + 0.15 * flicker,
        }}
      />
      {[0.33, 0.67].map((cx) => (
        <div
          key={cx}
          style={{
            position: "absolute",
            left: size * cx - eye / 2,
            top: size * 0.4 - eye / 2,
            width: eye,
            height: eye,
            borderRadius: eye,
            background: color.white,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: eye / 2 - pupil / 2 + look.x * eye * 0.22,
              top: eye / 2 - pupil / 2 + look.y * eye * 0.22,
              width: pupil,
              height: pupil,
              borderRadius: pupil,
              background: color.institutional,
            }}
          />
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: size * 0.58,
          textAlign: "center",
          fontFamily: font.display,
          fontWeight: 600,
          letterSpacing: tracking,
          fontSize: size * 0.24,
          color: color.white,
        }}
      >
        IA
      </div>
    </div>
  );
}

type ReportProps = { width: number; question?: number; tilt?: number };

// Relatório genérico (um card com título, números e um gráfico), com o "?" vermelho
export function ReportCard({ width, question = 0, tilt = 0 }: ReportProps) {
  const h = width * 1.28;
  const line = (w: number, top: number, c: string = color.lavender, hh = width * 0.045) => (
    <div style={{ position: "absolute", left: width * 0.1, top, width: width * w, height: hh, borderRadius: hh, background: c }} />
  );
  const bars = [0.45, 0.7, 0.55, 0.9, 0.62];
  return (
    <div
      style={{
        width,
        height: h,
        position: "relative",
        background: color.white,
        borderRadius: width * 0.08,
        boxShadow: `0 ${width * 0.06}px ${width * 0.16}px ${alpha(color.institutional, 0.16)}`,
        transform: `rotate(${tilt}deg)`,
      }}
    >
      {line(0.5, width * 0.1, color.primary, width * 0.06)}
      {line(0.75, width * 0.22)}
      {line(0.62, width * 0.3)}
      <div style={{ position: "absolute", left: width * 0.1, right: width * 0.1, bottom: width * 0.12, height: width * 0.5, display: "flex", alignItems: "flex-end", gap: width * 0.05 }}>
        {bars.map((b, i) => (
          <div key={i} style={{ flex: 1, height: `${b * 100}%`, borderRadius: width * 0.02, background: i === 3 ? color.primary : color.lavender }} />
        ))}
      </div>
      {question > 0 && (
        <div
          style={{
            position: "absolute",
            right: -width * 0.14,
            top: -width * 0.14,
            width: width * 0.42,
            height: width * 0.42,
            borderRadius: width,
            background: color.red,
            color: color.white,
            fontFamily: font.display,
            fontWeight: 600,
            fontSize: width * 0.3,
            lineHeight: `${width * 0.42}px`,
            textAlign: "center",
            opacity: question,
            boxShadow: `0 ${width * 0.03}px ${width * 0.08}px ${alpha(color.red, 0.35)}`,
          }}
        >
          ?
        </div>
      )}
    </div>
  );
}

// Alvo de meta (no lugar do emoji 🎯, que o Chrome headless não desenha igual em toda máquina)
export function TargetIcon({ size, tint = color.red }: { size: number; tint?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <circle cx="20" cy="20" r="18" fill={color.white} stroke={tint} strokeWidth="4" />
      <circle cx="20" cy="20" r="11" fill="none" stroke={tint} strokeWidth="4" />
      <circle cx="20" cy="20" r="4.5" fill={tint} />
    </svg>
  );
}

// Selo de "auditável"
export function SealIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <path d="M20 2 L24.5 6.2 L30.6 5.4 L31.9 11.4 L37.4 14.3 L34.8 19.9 L37.4 25.6 L31.9 28.5 L30.6 34.5 L24.5 33.7 L20 38 L15.5 33.7 L9.4 34.5 L8.1 28.5 L2.6 25.6 L5.2 19.9 L2.6 14.3 L8.1 11.4 L9.4 5.4 L15.5 6.2 Z" fill={color.teal} />
      <path d="M12.5 20.5 L17.8 25.6 L28 14.8" fill="none" stroke={color.white} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
