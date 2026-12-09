// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SiteFooter } from "./PageShell";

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

  it("na landing (showAttribution=false) não exibe Créditos nem a atribuição de localidades", () => {
    render(React.createElement(SiteFooter, { showAttribution: false }));

    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("Todos os direitos reservados");
    expect(screen.queryByRole("link", { name: "Créditos" })).toBeNull();
    expect(footer.textContent).not.toContain("ODbL");
    expect(footer.textContent).not.toContain("Localidades");
  });
});
