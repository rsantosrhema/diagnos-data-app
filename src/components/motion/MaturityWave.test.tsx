// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { installCanvasEnv, resetCanvasEnv } from "./canvas-test-env";
import { MaturityWave } from "./MaturityWave";

const DIMENSIONS = SCREENER_CONTRACT.dimensoes.map((d) => ({ id: d.id, nome: d.nome }));
const LEVELS = [3, 2, 4, 3, 2, 3, 4, 3, 1, 2];

afterEach(resetCanvasEnv);

function drawnTexts(env: ReturnType<typeof installCanvasEnv>): string[] {
  return env.ctx!.fillText.mock.calls.map((call) => String(call[0]));
}

describe("MaturityWave", () => {
  it("rotula as 10 colunas com as dimensões do contrato (HERO-04)", () => {
    const env = installCanvasEnv({ reduce: true, width: 900, height: 300 });
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    // Um rótulo longo pode ser desenhado em duas linhas consecutivas
    const joined = drawnTexts(env).join("\n");
    for (const label of [
      "Governança",
      "Patrocínio",
      "Arquitetura",
      "Qualidade",
      "Metadados",
      "Dados Mestres",
      "Segurança",
      "Consumo",
      "IA",
      "Time",
    ]) {
      const asLines = joined.split("\n").includes(label) || joined.includes(label.replace(" ", "\n"));
      expect(asLines, label).toBe(true);
    }
  });

  it("com movimento reduzido desenha um quadro com a faixa e não anima (HERO-05)", () => {
    const env = installCanvasEnv({ reduce: true, width: 900, height: 300 });
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    expect(drawnTexts(env)).toContain("Estruturado");
    expect(drawnTexts(env)).toContain("maior risco");
    expect(env.raf).not.toHaveBeenCalled();
  });

  it("é acessível: canvas escondido e descrição em texto (HERO-03)", () => {
    installCanvasEnv({ reduce: true });
    const { container } = render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Animação: dados de 10 dimensões se organizam em níveis de maturidade")).toBeTruthy();
  });

  it("para de animar fora da tela (HERO-06)", () => {
    const env = installCanvasEnv({ reduce: false });
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    expect(env.raf).toHaveBeenCalled();
    act(() => env.observers[0]([{ isIntersecting: false }]));
    expect(env.caf).toHaveBeenCalledWith(7);
  });

  it("sem contexto 2D renderiza sem erro e sem animar", () => {
    const env = installCanvasEnv({ reduce: false });
    env.ctx = null;
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    expect(screen.getByText(/Animação/)).toBeTruthy();
    expect(env.raf).not.toHaveBeenCalled();
  });

  it("abaixo de 768px esconde os rótulos e usa metade dos algarismos", () => {
    const wide = installCanvasEnv({ reduce: true, width: 900, height: 300 });
    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });
    const first = render(<MaturityWave dimensions={DIMENSIONS} levels={[1, 1, 1, 1, 1, 1, 1, 1, 1, 1]} band="Inicial" />);
    const wideTexts = drawnTexts(wide);
    first.unmount();
    resetCanvasEnv();

    const narrow = installCanvasEnv({ reduce: true, width: 360, height: 220 });
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    render(<MaturityWave dimensions={DIMENSIONS} levels={[1, 1, 1, 1, 1, 1, 1, 1, 1, 1]} band="Inicial" />);
    const narrowTexts = drawnTexts(narrow);
    expect(narrowTexts).not.toContain("Governança");
    const digits = (texts: string[]) => texts.filter((text) => /^[0-9%+]$/.test(text) && !/^[1-5]$/.test(text)).length;
    expect(digits(narrowTexts)).toBeLessThanOrEqual(digits(wideTexts) / 2);
  });

  it("pausa quando a aba fica oculta e não pede novo quadro (HERO-09)", () => {
    const env = installCanvasEnv({ reduce: false });
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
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
