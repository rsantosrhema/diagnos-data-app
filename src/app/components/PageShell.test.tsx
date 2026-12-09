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
  // AD-036: o dono decidiu tirar do rodapé o link Créditos e a atribuição de localidades (revoga a parte de rodapé do LOC-12)
  it("não mostra o link Créditos nem a linha de Localidades (BRAND-04)", () => {
    render(React.createElement(SiteFooter));
    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).not.toContain("Créditos");
    expect(footer.textContent).not.toContain("Localidades");
    expect(screen.queryByRole("link", { name: /Countries States Cities Database/ })).toBeNull();
  });
});

describe("marca Diagnos", () => {
  it("a barra leva para / com a logo Diagnos by Rhema Data (BRAND-02)", () => {
    render(React.createElement(Toolbar));
    const logo = screen.getByRole("img", { name: "Diagnos by Rhema Data" });
    expect(logo.closest("a")?.getAttribute("href")).toBe("/");
  });

  it("a barra é a pílula do menu (NAV-01)", () => {
    const { container } = render(React.createElement(Toolbar));
    expect(container.querySelector(".rd-toolbar-wrap > header.rd-toolbar")).not.toBeNull();
  });

  it("o rodapé mostra a logo da Rhema e a frase de produto (BRAND-04)", () => {
    render(React.createElement(SiteFooter));
    expect(screen.getByRole("img", { name: "Rhema Data" })).toBeTruthy();
    expect(screen.getByText("Diagnos é um produto Rhema Data")).toBeTruthy();
  });
});
