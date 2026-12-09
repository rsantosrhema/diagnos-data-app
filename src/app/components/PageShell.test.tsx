// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SiteFooter, Toolbar } from "./PageShell";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

describe("SiteFooter", () => {
  it("exibe a atribuição ODbL com link para o dataset de localidades (LOC-12)", () => {
    render(React.createElement(SiteFooter));

    const link = screen.getByRole("link", {
      name: /Countries States Cities Database/,
    });

    expect(link.getAttribute("href")).toBe(
      "https://github.com/dr5hn/countries-states-cities-database",
    );
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("target")).toBe("_blank");

    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("Localidades: IBGE");
    expect(footer.textContent).toContain("ODbL 1.0");
  });
});

describe("marca Diagnos", () => {
  it("a barra leva para / com a logo Diagnos by Rhema Data (BRAND-02)", () => {
    render(React.createElement(Toolbar));
    const logo = screen.getByRole("img", { name: "Diagnos by Rhema Data" });
    expect(logo.closest("a")?.getAttribute("href")).toBe("/");
  });

  it("o rodapé mostra a logo da Rhema e a frase de produto (BRAND-04)", () => {
    render(React.createElement(SiteFooter));
    expect(screen.getByRole("img", { name: "Rhema Data" })).toBeTruthy();
    expect(screen.getByText("Diagnos é um produto Rhema Data")).toBeTruthy();
  });
});
