const BAR_LEVELS = [0.3, 0.48, 0.66, 0.84, 1] as const;

const SIZES = {
  sm: { mark: 18, word: "text-[18px]", by: "text-[10px]", gap: "gap-2" },
  md: { mark: 24, word: "text-[23px]", by: "text-[11px]", gap: "gap-2.5" },
  lg: { mark: 44, word: "text-[42px]", by: "text-[16px]", gap: "gap-4" },
} as const;

type DiagnosLogoProps = {
  size?: keyof typeof SIZES;
  className?: string;
};

// Cinco barras crescentes: os níveis 1→5 de maturidade, no degradê da onda da logo Rhema
function Mark({ height }: { height: number }) {
  const barWidth = 3.2;
  const pitch = 5;
  const width = pitch * (BAR_LEVELS.length - 1) + barWidth;
  return (
    <svg
      width={(height / 20) * width}
      height={height}
      viewBox={`0 0 ${width} 20`}
      aria-hidden="true"
      data-testid="diagnos-mark"
    >
      <defs>
        <linearGradient id="diagnos-mark-gradient" x1="0" y1="0" x2="0" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9682BD" />
          <stop offset="1" stopColor="#3B1F6B" />
        </linearGradient>
      </defs>
      {BAR_LEVELS.map((level, index) => {
        const barHeight = 20 * level;
        return (
          <rect
            key={level}
            x={index * pitch}
            y={20 - barHeight}
            width={barWidth}
            height={barHeight}
            rx={1.6}
            fill="url(#diagnos-mark-gradient)"
          />
        );
      })}
    </svg>
  );
}

export function DiagnosLogo({ size = "md", className }: DiagnosLogoProps) {
  const s = SIZES[size];
  return (
    <span
      role="img"
      aria-label="Diagnos by Rhema Data"
      className={`inline-flex items-end ${s.gap} leading-none ${className ?? ""}`}
    >
      <Mark height={s.mark} />
      <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
        <span className={`font-poppins font-semibold tracking-[-0.032em] text-heading ${s.word}`}>
          Diagnos
        </span>
        <span className={`font-inter font-medium text-ink/60 ${s.by}`}>by Rhema Data</span>
      </span>
    </span>
  );
}
