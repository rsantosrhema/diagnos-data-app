// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VoiceMark } from "./VoiceMark";

describe("VoiceMark", () => {
  it("desenha 5 barras com --bar de 0 a 4, escondidas de leitores de tela", () => {
    const { container } = render(<VoiceMark />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.classList.contains("voice-mark")).toBe(true);
    const bars = Array.from(root.children) as HTMLElement[];
    expect(bars).toHaveLength(5);
    expect(bars.map((bar) => bar.style.getPropertyValue("--bar"))).toEqual(["0", "1", "2", "3", "4"]);
  });
});
