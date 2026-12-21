// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

  it("exibe o link Privacidade apontando para /privacidade (ANL-27)", () => {
    render(React.createElement(SiteFooter));
    const link = screen.getByRole("link", { name: "Privacidade" });
    expect(link.getAttribute("href")).toBe("/privacidade");
  });

  it("exibe o link Metodologia apontando para /metodologia (CONT-12)", () => {
    render(React.createElement(SiteFooter));
    const link = screen.getByRole("link", { name: "Metodologia" });
    expect(link.getAttribute("href")).toBe("/metodologia");
  });

  it("mantém o rodapé sem Créditos e sem a atribuição de localidades (AD-036)", () => {
    render(React.createElement(SiteFooter));
    const footer = screen.getByRole("contentinfo");
    expect(screen.queryByRole("link", { name: "Créditos" })).toBeNull();
    expect(footer.textContent).not.toMatch(/ODbL|Localidades|Countries States Cities Database/);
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

  it("a logo da Rhema no rodapé leva ao site rhemadata.com em nova aba (BRAND-05)", () => {
    render(React.createElement(SiteFooter));
    const link = screen.getByRole("link", { name: /Rhema Data/ });
    expect(link.getAttribute("href")).toBe("https://rhemadata.com");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.querySelector('img[alt="Rhema Data"]')).not.toBeNull();
  });
});

describe("Toolbar - menu hambúrguer (NAV-03)", () => {
  const LINKS = [
    { href: "#como-funciona", label: "Como funciona" },
    { href: "#relatorio", label: "O relatório" },
    { href: "/admin", label: "Painel gerencial" },
  ];

  it("mostra os links em linha só a partir de 1024px e um botão de menu abaixo disso", () => {
    render(React.createElement(Toolbar, { links: LINKS }));
    const inline = screen.getByRole("navigation", { name: "Principal" });
    expect(inline.className).toContain("hidden");
    expect(inline.className).toContain("lg:flex");
    const button = screen.getByRole("button", { name: "Abrir menu" });
    expect(button.className).toContain("lg:hidden");
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("abre um painel com todos os links e fecha com Esc e ao escolher um link", () => {
    render(React.createElement(Toolbar, { links: LINKS }));
    const button = screen.getByRole("button", { name: "Abrir menu" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const panel = screen.getByRole("navigation", { name: "Menu" });
    expect(button.getAttribute("aria-controls")).toBe(panel.id);
    const items = Array.from(panel.querySelectorAll("a"));
    expect(items.map((a) => [a.textContent, a.getAttribute("href")])).toEqual(LINKS.map((l) => [l.label, l.href]));

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Menu" })).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir menu" }).getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    fireEvent.click(within(screen.getByRole("navigation", { name: "Menu" })).getByText("O relatório"));
    expect(screen.queryByRole("navigation", { name: "Menu" })).toBeNull();
  });

  it("sem links não mostra botão de menu", () => {
    render(React.createElement(Toolbar));
    expect(screen.queryByRole("button", { name: "Abrir menu" })).toBeNull();
  });

  // AD-036: nenhum rodapé exibe Créditos ou a atribuição de localidades (a landing incluída)
  it("não exibe Créditos nem a atribuição de localidades em nenhuma página", () => {
    render(React.createElement(SiteFooter));

    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("Todos os direitos reservados");
    expect(screen.queryByRole("link", { name: "Créditos" })).toBeNull();
    expect(footer.textContent).not.toContain("ODbL");
    expect(footer.textContent).not.toContain("Localidades");
  });
});
