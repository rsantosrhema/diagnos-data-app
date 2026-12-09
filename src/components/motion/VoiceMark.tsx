import type { CSSProperties } from "react";

const VOICE_BARS = [0.45, 0.8, 1, 0.65, 0.35] as const;

// Cinco barras "falando": o gesto da onda de voz da Rhema, em miniatura
export function VoiceMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`voice-mark flex h-9 items-center gap-1.5 ${className ?? ""}`}>
      {VOICE_BARS.map((level, index) => (
        <span
          key={index}
          className="w-1.5 rounded-full bg-action"
          style={{ height: `${level * 100}%`, "--bar": index } as CSSProperties}
        />
      ))}
    </span>
  );
}
