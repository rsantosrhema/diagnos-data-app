// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Reveal } from "./Reveal";

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function mockObserver() {
  const callbacks: Callback[] = [];
  class FakeObserver {
    constructor(cb: Callback) {
      callbacks.push(cb);
    }
    observe() {}
    disconnect() {}
    unobserve() {}
  }
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  return callbacks;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Reveal (PREV-07, PREV-08)", () => {
  it("só ganha is-visible ao entrar na tela e não perde ao sair", () => {
    mockMatchMedia(false);
    const callbacks = mockObserver();
    render(<Reveal>bloco</Reveal>);
    const el = screen.getByText("bloco");
    expect(el.classList.contains("reveal")).toBe(true);
    expect(el.classList.contains("is-visible")).toBe(false);

    act(() => callbacks[0]([{ isIntersecting: true }]));
    expect(el.classList.contains("is-visible")).toBe(true);

    act(() => callbacks[0]([{ isIntersecting: false }]));
    expect(el.classList.contains("is-visible")).toBe(true);
  });

  it("com movimento reduzido nasce visível", () => {
    mockMatchMedia(true);
    mockObserver();
    render(<Reveal>reduzido</Reveal>);
    expect(screen.getByText("reduzido").classList.contains("is-visible")).toBe(true);
  });

  it("sem IntersectionObserver nasce visível", () => {
    mockMatchMedia(false);
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Reveal as="section">sem observador</Reveal>);
    const el = screen.getByText("sem observador");
    expect(el.tagName).toBe("SECTION");
    expect(el.classList.contains("is-visible")).toBe(true);
  });
});
