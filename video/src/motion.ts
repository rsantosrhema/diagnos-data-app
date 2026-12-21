import { interpolate } from "remotion";
import { ease, unit } from "./brand";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Progresso 0→1 com a curva da marca, começando no quadro `start`
export function settle(frame: number, start: number, duration: number = unit.enter) {
  return interpolate(frame, [start, start + duration], [0, 1], { ...clamp, easing: ease.settle });
}

// Progresso 0→1 de saída (acelera ao sair)
export function leave(frame: number, start: number, duration: number = unit.micro) {
  return interpolate(frame, [start, start + duration], [0, 1], { ...clamp, easing: ease.exit });
}

// Valor linear limitado (só para derivas contínuas e contadores de tempo)
export function linear(frame: number, input: [number, number], output: [number, number]) {
  return interpolate(frame, input, output, clamp);
}

// Pseudoaleatório determinístico (nada de Math.random)
export function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
