// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DiagnosLogo } from "./DiagnosLogo";

describe("DiagnosLogo (BRAND-01)", () => {
  it("tem o nome acessível Diagnos by Rhema Data", () => {
    render(<DiagnosLogo />);
    expect(screen.getByRole("img", { name: "Diagnos by Rhema Data" })).toBeTruthy();
  });

  it("mostra o nome do produto e a assinatura da Rhema", () => {
    const { container } = render(<DiagnosLogo size="lg" />);
    const texts = Array.from(container.querySelectorAll("span")).map((el) => el.textContent);
    expect(texts).toContain("Diagnos");
    expect(texts).toContain("by Rhema Data");
  });

  it("desenha 5 barras com alturas crescentes", () => {
    render(<DiagnosLogo size="sm" />);
    const bars = Array.from(screen.getByTestId("diagnos-mark").querySelectorAll("rect"));
    expect(bars).toHaveLength(5);
    const heights = bars.map((bar) => Number(bar.getAttribute("height")));
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]).toBeGreaterThan(heights[i - 1]);
    }
  });
});
