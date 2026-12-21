import { Easing } from "remotion";

// Tokens da marca Rhema Data / Diagnos (fonte: src/app/globals.css do app e docs/branding-kit.pdf).
// Nenhuma cena usa hex solto: tudo sai daqui.
export const color = {
  primary: "#4A2C7D",
  institutional: "#3B1F6B",
  primaryLight: "#5B3B93",
  glow: "#9682BD",
  lavender: "#DCD5E6",
  lavenderSoft: "#F0ECF7",
  lavenderElevated: "#E7DEF2",
  paper: "#F8F7FC",
  ink: "#333333",
  white: "#FFFFFF",
  teal: "#0F766E",
  red: "#B91C1C",
  redSoft: "#F9E3E3",
  tealSoft: "#DDF0EE",
} as const;

// Transparências derivadas dos tokens (texto secundário, contornos e sombras)
export const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

export const font = {
  display: "Poppins",
  body: "Inter",
} as const;

export const tracking = "-0.032em";

// Duas curvas só (DIRECTION.md): a da marca para entrar/assentar, uma de aceleração para sair
export const ease = {
  settle: Easing.bezier(0.16, 1, 0.3, 1),
  exit: Easing.bezier(0.7, 0, 0.84, 0),
} as const;

export const FPS = 30;
export const DURATION_SEC = 60;
// 1797 quadros (59,9s): o AAC completa o último bloco de áudio com ~11ms e um vídeo de 1800
// quadros sairia com 60,011s no contêiner, acima do limite de 60,0s
export const DURATION_FRAMES = DURATION_SEC * FPS - 3;

// Unidade de tempo: 0,4s = 12 quadros
export const unit = {
  micro: 6,
  enter: 12,
  big: 18,
  camera: 24,
  stagger: 3,
  groupStagger: 4,
} as const;

export const radius = { card: 28, chip: 999, screen: 54 } as const;

export const shadow = {
  card: `0 18px 48px ${alpha(color.institutional, 0.12)}, 0 2px 6px ${alpha(color.institutional, 0.08)}`,
  device: `0 40px 90px ${alpha(color.institutional, 0.22)}, 0 6px 18px ${alpha(color.institutional, 0.12)}`,
} as const;
