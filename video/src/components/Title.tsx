import type { CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { color, font, tracking, unit } from "../brand";
import { useVideo } from "../context";
import { settle } from "../motion";

export type Seg = string | { t: string; color?: string; strikeAt?: number; size?: number };

type TitleProps = {
  lines: Seg[][];
  // Quadro em que o título entra (a palavra falada)
  at: number;
  // Quadro em que sai (corte seco)
  until?: number;
  // "cut": aparece inteiro no quadro (gancho, sem fade); "rise": palavras sobem em cascata
  mode?: "cut" | "rise";
  y?: number;
  size?: number;
  align?: "left" | "center";
  weight?: number;
  family?: "display" | "body";
  colorDefault?: string;
  style?: CSSProperties;
};

// Texto cinético: o título do roteiro, grande, na zona segura
export function Title({
  lines,
  at,
  until = Infinity,
  mode = "rise",
  y,
  size,
  align = "left",
  weight = 600,
  family = "display",
  colorDefault = color.institutional,
  style,
}: TitleProps) {
  const frame = useCurrentFrame();
  const { layout } = useVideo();
  if (frame < at || frame >= until) return null;

  const fontSize = size ?? layout.text.size;
  let wordIndex = 0;

  const blockId = lines.map((l) => l.map((s) => (typeof s === "string" ? s : s.t)).join(" ")).join(" ");

  return (
    <div
      data-block={blockId}
      style={{
        position: "absolute",
        left: layout.text.x,
        top: y ?? layout.text.y,
        width: layout.text.width,
        fontFamily: family === "display" ? font.display : font.body,
        fontWeight: weight,
        fontSize,
        lineHeight: 1.08,
        letterSpacing: tracking,
        color: colorDefault,
        textAlign: align,
        // Quebra balanceada: nada de palavra órfã na última linha
        textWrap: "balance",
        ...style,
      }}
    >
      {lines.map((line, li) => (
        <div key={li} style={{ display: "block" }}>
          {line.map((seg, si) => {
            const s = typeof seg === "string" ? { t: seg } : seg;
            const words = s.t.split(" ");
            return words.map((w, wi) => {
              const i = wordIndex++;
              const t = mode === "cut" ? 1 : settle(frame, at + i * unit.stagger, unit.enter);
              const struck = s.strikeAt !== undefined ? settle(frame, s.strikeAt, unit.enter) : 0;
              return (
                <span
                  key={`${si}-${wi}`}
                  style={{
                    display: "inline-block",
                    position: "relative",
                    marginRight: wi < words.length - 1 || si < line.length - 1 ? "0.24em" : 0,
                    opacity: t,
                    transform: `translateY(${(1 - t) * 28}px)`,
                    color: s.color ?? colorDefault,
                    fontSize: s.size ?? undefined,
                  }}
                >
                  {w}
                  {s.strikeAt !== undefined && (
                    <span
                      style={{
                        position: "absolute",
                        left: "-0.04em",
                        top: "54%",
                        height: Math.max(6, fontSize * 0.08),
                        width: `${struck * 108}%`,
                        background: color.red,
                        borderRadius: 4,
                      }}
                    />
                  )}
                </span>
              );
            });
          })}
        </div>
      ))}
    </div>
  );
}
