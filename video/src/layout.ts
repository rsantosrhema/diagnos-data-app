import type { Variant } from "./timeline";

// Geometria de cada formato. O 4:5 é recomposto (texto mais alto, palco mais largo e baixo),
// não um corte do 9:16.
export type Layout = {
  variant: Variant;
  width: number;
  height: number;
  // Zona segura para TEXTO. No 9:16: 250px no topo, 420px embaixo e 140px à direita
  // ficam livres para a interface do Reels/TikTok.
  safe: { top: number; bottom: number; left: number; right: number };
  text: { x: number; y: number; width: number; size: number; small: number };
  // Palco das animações: caixa onde o objeto herói é desenhado
  stage: { x: number; y: number; width: number; height: number };
};

export const LAYOUTS: Record<Variant, Layout> = {
  vertical: {
    variant: "vertical",
    width: 1080,
    height: 1920,
    safe: { top: 250, bottom: 420, left: 80, right: 140 },
    text: { x: 90, y: 300, width: 850, size: 92, small: 44 },
    stage: { x: 80, y: 760, width: 860, height: 760 },
  },
  linkedin: {
    variant: "linkedin",
    width: 1080,
    height: 1350,
    safe: { top: 80, bottom: 80, left: 80, right: 80 },
    text: { x: 90, y: 110, width: 900, size: 80, small: 40 },
    stage: { x: 80, y: 470, width: 920, height: 820 },
  },
};
