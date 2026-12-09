// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourcesList } from "./SourcesList";

const SOURCES = [
  { url: "https://exa.com/relatorio", titulo: "Relatório setorial 2025" },
  { url: "https://ibge.gov.br/dados" },
];

describe("SourcesList", () => {
  it("renderiza os links das fontes com título ou hostname e sem sombra (PORT-01)", () => {
    const { container } = render(<SourcesList sources={SOURCES} />);

    const titled = screen.getByRole("link", { name: "Relatório setorial 2025" });
    expect(titled.getAttribute("href")).toBe("https://exa.com/relatorio");
    const hostname = screen.getByRole("link", { name: "ibge.gov.br" });
    expect(hostname.getAttribute("href")).toBe("https://ibge.gov.br/dados");

    expect(container.innerHTML).not.toContain("shadow-");
    expect(screen.getByRole("list").className).toContain("border-ink/15");
  });

  it("mantém o estado vazio sem sombra (PORT-01)", () => {
    const { container } = render(<SourcesList sources={[]} />);
    expect(
      screen.getByText("Sem fontes de mercado para exibir."),
    ).toBeTruthy();
    expect(container.innerHTML).not.toContain("shadow-");
    expect(screen.queryByRole("link")).toBeNull();
  });
});
