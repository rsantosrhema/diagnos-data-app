import { describe, expect, it } from "vitest";
import { hash, smoothstep } from "./noise";

describe("hash", () => {
  it("devolve o mesmo valor para a mesma semente", () => {
    expect(hash(42.5)).toBe(hash(42.5));
    expect(hash(1)).not.toBe(hash(2));
  });

  it("fica sempre em [0, 1)", () => {
    for (let seed = -500; seed <= 500; seed += 0.37) {
      const value = hash(seed);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("smoothstep", () => {
  it("é 0 abaixo da borda inicial e 1 acima da final", () => {
    expect(smoothstep(0.2, 0.8, 0.1)).toBe(0);
    expect(smoothstep(0.2, 0.8, 0.2)).toBe(0);
    expect(smoothstep(0.2, 0.8, 0.8)).toBe(1);
    expect(smoothstep(0.2, 0.8, 0.95)).toBe(1);
  });

  it("vale 0.5 no meio", () => {
    expect(smoothstep(0.2, 0.8, 0.5)).toBeCloseTo(0.5, 10);
  });
});
