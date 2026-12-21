// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import BrandKitPage, { metadata } from "./page";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const DS01_HEX = [
  "#F8F7FC",
  "#F0ECF7",
  "#E7DEF2",
  "#333333",
  "#4A2C7D",
  "#3B1F6B",
  "#0F766E",
];

describe("/brandkit", () => {
  it("declara noindex, nofollow e nenhum canonical (IDX-03)", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toEqual({ canonical: null });
  });

  it("mostra a logo Diagnos e os sete hex de DS-01 (BRAND-01, DS-01)", () => {
    render(<BrandKitPage />);

    expect(screen.getAllByRole("img", { name: "Diagnos by Rhema Data" }).length).toBeGreaterThan(0);
    for (const hex of DS01_HEX) {
      expect(screen.getByText(hex)).toBeTruthy();
    }
    expect(screen.getByText("Poppins")).toBeTruthy();
    expect(screen.getByText("Inter")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ação principal" }).className).toContain("rd-btn");
    expect(screen.getByRole("button", { name: "Ação secundária" }).className).toContain(
      "rd-btn-ghost",
    );
    expect(document.querySelector(".wave-text")?.textContent).toBe("já falam");
    expect(document.querySelector(".voice-mark")).toBeTruthy();
  });
});
