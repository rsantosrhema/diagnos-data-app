// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { installCanvasEnv, resetCanvasEnv } from "./canvas-test-env";
import { MaturityWave, columnIndexLabel, shortDimensionLabel } from "./MaturityWave";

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

  it("em largura estreita alterna os rótulos em duas linhas, sem sobreposição (HERO-10)", () => {
    const env = installCanvasEnv({ reduce: true, width: 500, height: 260 });
    Object.defineProperty(window, "innerWidth", { value: 1100, configurable: true });
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    const labelSet = new Set(DIMENSIONS.map((d) => shortDimensionLabel(d.nome)));
    const placed = env.ctx!.fillText.mock.calls
      .filter((call) => labelSet.has(String(call[0])))
      .map((call) => ({ text: String(call[0]), x: Number(call[1]), y: Number(call[2]), w: String(call[0]).length * 7 }))
      .slice(-10); // último quadro desenhado
    expect(placed.map((p) => p.text)).toEqual(DIMENSIONS.map((d) => shortDimensionLabel(d.nome)));
    // colunas vizinhas em linhas diferentes
    for (let i = 1; i < placed.length; i++) {
      expect(placed[i].y).not.toBe(placed[i - 1].y);
    }
    // nenhum par na mesma linha se sobrepõe (medida do contexto falso: 7px por caractere)
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        if (placed[i].y !== placed[j].y) continue;
        expect(Math.abs(placed[i].x - placed[j].x)).toBeGreaterThanOrEqual((placed[i].w + placed[j].w) / 2);
      }
    }
  });

  it("com espaço sobrando mantém todos os rótulos numa linha só", () => {
    const env = installCanvasEnv({ reduce: true, width: 1400, height: 300 });
    Object.defineProperty(window, "innerWidth", { value: 1600, configurable: true });
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    const labelSet = new Set(DIMENSIONS.map((d) => shortDimensionLabel(d.nome)));
    const ys = new Set(
      env.ctx!.fillText.mock.calls.filter((call) => labelSet.has(String(call[0]))).map((call) => Number(call[2])),
    );
    expect(ys.size).toBe(1);
  });
});

type Drawn = { text: string; x: number; y: number; font: string; alpha: number };

function recordText(env: ReturnType<typeof installCanvasEnv>): Drawn[] {
  const drawn: Drawn[] = [];
  env.ctx!.fillText.mockImplementation((text: string, x: number, y: number) => {
    drawn.push({ text: String(text), x, y, font: env.ctx!.font, alpha: env.ctx!.globalAlpha });
  });
  return drawn;
}

function lastLabels(drawn: Drawn[]): Drawn[] {
  const names = new Set(DIMENSIONS.map((d) => shortDimensionLabel(d.nome)));
  return drawn.filter((d) => names.has(d.text)).slice(-10);
}

const fontPx = (font: string) => Number(font.match(/(\d+(?:\.\d+)?)px/)?.[1]);

describe("MaturityWave - legenda legível em qualquer largura", () => {
  it("alterna colunas pares na 1ª linha e ímpares na 2ª (HERO-10)", () => {
    const env = installCanvasEnv({ reduce: true, width: 500, height: 260 });
    Object.defineProperty(window, "innerWidth", { value: 1100, configurable: true });
    const drawn = recordText(env);
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    const labels = lastLabels(drawn);
    const evenY = new Set(labels.filter((_, i) => i % 2 === 0).map((l) => l.y));
    const oddY = new Set(labels.filter((_, i) => i % 2 === 1).map((l) => l.y));
    expect(evenY.size).toBe(1);
    expect(oddY.size).toBe(1);
    expect([...evenY][0]).toBeLessThan([...oddY][0]);
  });

  it("usa o maior tamanho que cabe, entre 9px e 11px, e cresce com a largura (HERO-11)", () => {
    const sizes: number[] = [];
    for (const width of [500, 900, 1400]) {
      const env = installCanvasEnv({ reduce: true, width, height: 300 });
      Object.defineProperty(window, "innerWidth", { value: 1600, configurable: true });
      const drawn = recordText(env);
      const { unmount } = render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
      const labels = lastLabels(drawn);
      const size = fontPx(labels[0].font);
      expect(labels.every((l) => fontPx(l.font) === size)).toBe(true);
      expect(size).toBeGreaterThanOrEqual(9);
      expect(size).toBeLessThanOrEqual(11);
      // cabe na largura disponível (contexto falso: 7px por caractere a 10px, proporcional ao tamanho)
      const colWidth = (width - 26) / 10;
      const staggered = new Set(labels.map((l) => l.y)).size === 2;
      const available = staggered ? 2 * colWidth - 8 : colWidth - 4;
      const widest = Math.max(...labels.map((l) => (l.text.length * 7 * size) / 10));
      expect(widest).toBeLessThanOrEqual(available + 0.01);
      sizes.push(size);
      unmount();
      resetCanvasEnv();
    }
    expect(sizes[0]).toBe(9.5);
    expect(sizes[2]).toBe(11);
    expect(sizes[2]).toBeGreaterThan(sizes[0]);
  });

  it("abaixo de 768px desenha 01–10 e mostra a legenda em texto (HERO-12)", () => {
    const env = installCanvasEnv({ reduce: true, width: 360, height: 220 });
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    const drawn = recordText(env);
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    const texts = drawn.map((d) => d.text);
    for (let i = 0; i < 10; i++) expect(texts).toContain(columnIndexLabel(i));
    const legend = screen.getByTestId("maturity-wave-legend");
    expect(legend.className).toContain("md:hidden");
    const items = Array.from(legend.querySelectorAll("li")).map((li) => li.textContent);
    expect(items).toEqual(DIMENSIONS.map((d, i) => `${columnIndexLabel(i)}${shortDimensionLabel(d.nome)}`));
  });

  it("barras e algarismos ficam translúcidos (≤ 0.65) e a legenda firme (≥ 0.75) (HERO-13)", () => {
    const env = installCanvasEnv({ reduce: false, width: 900, height: 300 });
    Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });
    const drawn = recordText(env);
    const fillAlphas: number[] = [];
    env.ctx!.fill.mockImplementation(() => fillAlphas.push(env.ctx!.globalAlpha));
    render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
    const loop = (env.raf.mock.calls[0] as unknown[])[0] as (now: number) => void;
    for (const seconds of [1, 3, 4.5, 6.5, 8.2]) act(() => loop(performance.now() + seconds * 1000));
    expect(fillAlphas.length).toBeGreaterThan(0);
    expect(Math.max(...fillAlphas)).toBeLessThanOrEqual(0.65);
    const glyphs = drawn.filter((d) => /^[0-9%+]$/.test(d.text) && !/^[1-5]$/.test(d.text) );
    expect(glyphs.length).toBeGreaterThan(0);
    expect(Math.max(...glyphs.map((g) => g.alpha))).toBeLessThanOrEqual(0.65);
    const labels = lastLabels(drawn);
    expect(labels.every((l) => l.alpha >= 0.75)).toBe(true);
  });

  it("o marcador de maior risco usa 9px e cabe na própria coluna (HERO-14)", () => {
    for (const [width, expectSplit] of [[1400, false], [500, true]] as const) {
      const env = installCanvasEnv({ reduce: true, width, height: 300 });
      Object.defineProperty(window, "innerWidth", { value: 1600, configurable: true });
      const drawn = recordText(env);
      const { unmount } = render(<MaturityWave dimensions={DIMENSIONS} levels={LEVELS} band="Estruturado" />);
      const colWidth = (width - 26) / 10;
      const risk = drawn.filter((d) => ["maior risco", "maior", "risco"].includes(d.text)).slice(expectSplit ? -2 : -1);
      expect(risk.map((d) => d.text)).toEqual(expectSplit ? ["maior", "risco"] : ["maior risco"]);
      for (const d of risk) {
        expect(fontPx(d.font)).toBe(9);
        // contexto falso: 7px por caractere
        expect(d.text.length * 7).toBeLessThanOrEqual(colWidth - 4);
      }
      unmount();
      resetCanvasEnv();
    }
  });
});
