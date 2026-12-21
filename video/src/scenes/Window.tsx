import type { ReactNode } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";

// As cenas usam o quadro ABSOLUTO do vídeo (os tempos vêm de timeline.ts);
// a janela só decide quando a cena está no ar.
export function Window({ from, to, children }: { from: number; to: number; children: ReactNode }) {
  const frame = useCurrentFrame();
  if (frame < from || frame >= to) return null;
  return <AbsoluteFill>{children}</AbsoluteFill>;
}
