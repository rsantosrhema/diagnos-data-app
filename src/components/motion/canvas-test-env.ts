import { vi } from "vitest";

// Ambiente falso de canvas para testes jsdom (sem pacote canvas): contexto 2D, observadores,
// matchMedia e requestAnimationFrame controláveis.

export type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

export function fakeContext() {
  return {
    clearRect: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    setTransform: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    globalAlpha: 1,
    fillStyle: "" as unknown,
    font: "",
    textAlign: "",
    textBaseline: "",
  };
}

export type FakeContext = ReturnType<typeof fakeContext>;

export function installCanvasEnv({ reduce, width = 800, height = 600 }: { reduce: boolean; width?: number; height?: number }) {
  const env = {
    ctx: fakeContext() as FakeContext | null,
    observers: [] as ObserverCallback[],
    raf: vi.fn(() => 7),
    caf: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => env.ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({ width, height } as DOMRect);
  class FakeIntersectionObserver {
    constructor(cb: ObserverCallback) {
      env.observers.push(cb);
    }
    observe() {}
    disconnect() {}
  }
  class FakeResizeObserver {
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("requestAnimationFrame", env.raf);
  vi.stubGlobal("cancelAnimationFrame", env.caf);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  return env;
}

export function resetCanvasEnv() {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
}
