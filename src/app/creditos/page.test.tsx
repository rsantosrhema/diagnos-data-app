// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import CreditosPage from "./page";
import { SiteFooter } from "@/app/components/PageShell";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

describe("/creditos", () => {
  it("lista as fontes e licenças de terceiros (LOC-29)", () => {
    render(React.createElement(CreditosPage));

    expect(screen.getByRole("heading", { name: "Créditos e licenças" })).toBeTruthy();

    expect(screen.getByRole("heading", { name: "IBGE" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Documentação da API" }).getAttribute("href"),
    ).toBe("https://servicodados.ibge.gov.br/api/docs/localidades");

    expect(
      screen.getByRole("heading", { name: "Countries States Cities Database (dr5hn)" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "ODbL 1.0" }).getAttribute("href"),
    ).toBe("https://opendatacommons.org/licenses/odbl/1-0/");
    expect(
      screen
        .getByRole("link", { name: "repositório do projeto" })
        .getAttribute("href"),
    ).toBe("https://github.com/dr5hn/countries-states-cities-database");

    expect(screen.getByRole("heading", { name: "flag-icons" })).toBeTruthy();
    expect(screen.getByText(/licença MIT/)).toBeTruthy();
  });

  it("o rodapé tem link para /creditos (LOC-12)", () => {
    render(React.createElement(SiteFooter));

    const link = screen.getByRole("link", { name: "Créditos" });
    expect(link.getAttribute("href")).toBe("/creditos");
  });

  it("mostra a logo Diagnos na barra (BRAND-02)", () => {
    render(React.createElement(CreditosPage));

    expect(screen.getByRole("img", { name: "Diagnos by Rhema Data" })).toBeTruthy();
  });
});
