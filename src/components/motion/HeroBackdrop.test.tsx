// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { installCanvasEnv, resetCanvasEnv } from "./canvas-test-env";
import { HeroBackdrop } from "./HeroBackdrop";

afterEach(resetCanvasEnv);

describe("HeroBackdrop", () => {
  it("é decorativo: canvas com aria-hidden (HERO-02)", () => {
    installCanvasEnv({ reduce: false });
    const { container } = render(<HeroBackdrop />);
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("nunca desenha algarismos acima de 15% de opacidade (HERO-02)", () => {
    const env = installCanvasEnv({ reduce: true });
    const alphas: number[] = [];
    const barAlphas: number[] = [];
    env.ctx!.fillText.mockImplementation(() => alphas.push(env.ctx!.globalAlpha));
    env.ctx!.fill.mockImplementation(() => barAlphas.push(env.ctx!.globalAlpha));
    render(<HeroBackdrop />);
    expect(alphas.length).toBeGreaterThan(0);
    expect(Math.max(...alphas)).toBeLessThanOrEqual(0.15);
    // as barras curtas que a faixa forma também ficam abaixo de 15%
    expect(barAlphas.length).toBeGreaterThan(0);
    expect(Math.max(...barAlphas)).toBeLessThanOrEqual(0.15);
  });

  it("com movimento reduzido desenha um quadro e não anima (HERO-05)", () => {
    const env = installCanvasEnv({ reduce: true });
    render(<HeroBackdrop />);
    expect(env.ctx!.fillText).toHaveBeenCalled();
    expect(env.raf).not.toHaveBeenCalled();
  });

  it("anima quando visível e para quando sai da tela (HERO-06)", () => {
    const env = installCanvasEnv({ reduce: false });
    render(<HeroBackdrop />);
    expect(env.raf).toHaveBeenCalled();
    act(() => env.observers[0]([{ isIntersecting: false }]));
    expect(env.caf).toHaveBeenCalledWith(7);
    const callsAfterLeaving = env.raf.mock.calls.length;
    act(() => env.observers[0]([{ isIntersecting: false }]));
    expect(env.raf.mock.calls.length).toBe(callsAfterLeaving);
  });

  it("sem contexto 2D renderiza sem erro e sem animar", () => {
    const env = installCanvasEnv({ reduce: false });
    env.ctx = null;
    const { container } = render(<HeroBackdrop />);
    expect(container.querySelector("canvas")).not.toBeNull();
    expect(env.raf).not.toHaveBeenCalled();
  });

  it("pausa quando a aba fica oculta e não pede novo quadro (HERO-09)", () => {
    const env = installCanvasEnv({ reduce: false });
    render(<HeroBackdrop />);
    expect(env.raf).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    try {
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(env.caf).toHaveBeenCalledWith(7);
      expect(env.raf).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(document, "hidden", { value: false, configurable: true });
    }
  });
});
