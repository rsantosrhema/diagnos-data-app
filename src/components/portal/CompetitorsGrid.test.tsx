// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CompetitorsGrid } from "./CompetitorsGrid";
import { SourcesList } from "./SourcesList";

const DIRETOS = [
  {
    nome: "Concorrente A",
    contexto: "Atua no mesmo segmento com dados centralizados.",
    url: "https://a.com",
    diferencial: "Antecipação de demanda com dados abertos.",
  },
  {
    nome: "Concorrente B",
    contexto: "Opera em escala regional.",
  },
];

const REFERENCIAS = [
  {
    nome: "Referência A",
    contexto: "Líder nacional de outro porte.",
    url: "https://referencia-a.com",
  },
  {
    nome: "Referência B",
    contexto: "Modelo adjacente com prática madura.",
  },
];

describe("CompetitorsGrid", () => {
  it("renderiza os dois grupos com os títulos exatos (CONC-16)", () => {
    render(<CompetitorsGrid diretos={DIRETOS} referencias={REFERENCIAS} />);

    expect(
      screen.getByRole("heading", { name: "Concorrentes diretos", level: 3 }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Referências de mercado", level: 3 }),
    ).toBeTruthy();
    expect(screen.getByText("Concorrente A")).toBeTruthy();
    expect(screen.getByText("Referência A")).toBeTruthy();
  });

  it("grupo vazio não renderiza o título (CONC-16)", () => {
    const { unmount } = render(
      <CompetitorsGrid diretos={DIRETOS} referencias={[]} />,
    );
    expect(
      screen.getByRole("heading", { name: "Concorrentes diretos" }),
    ).toBeTruthy();
    expect(screen.queryByText("Referências de mercado")).toBeNull();
    expect(screen.queryByText("Referência A")).toBeNull();
    unmount();

    render(<CompetitorsGrid diretos={[]} referencias={REFERENCIAS} />);
    expect(screen.getByText("Referências de mercado")).toBeTruthy();
    expect(screen.queryByText("Concorrentes diretos")).toBeNull();
    expect(screen.queryByText("Concorrente A")).toBeNull();
  });

  it("análise antiga (só diretos) renderiza um único grupo (CONC-17)", () => {
    render(<CompetitorsGrid diretos={DIRETOS} referencias={[]} />);
    expect(screen.getByRole("heading", { name: "Concorrentes diretos" })).toBeTruthy();
    expect(screen.queryByText("Referências de mercado")).toBeNull();
    expect(screen.getByText("Concorrente B")).toBeTruthy();
  });

  it("sem diretos e sem referências mantém o estado vazio", () => {
    render(<CompetitorsGrid diretos={[]} referencias={[]} />);
    expect(
      screen.getByText("Sem concorrentes mapeados para este diagnóstico."),
    ).toBeTruthy();
    expect(screen.queryByText("Concorrentes diretos")).toBeNull();
    expect(screen.queryByText("Referências de mercado")).toBeNull();
  });

  it("renderiza cards com nome e contexto", () => {
    render(<CompetitorsGrid diretos={DIRETOS} referencias={[]} />);
    expect(screen.getByText("Concorrente A")).toBeTruthy();
    expect(screen.getByText("Concorrente B")).toBeTruthy();
    expect(
      screen.getByText("Atua no mesmo segmento com dados centralizados."),
    ).toBeTruthy();
  });

  it("renderiza link outbound com target blank e noopener quando url presente", () => {
    render(<CompetitorsGrid diretos={DIRETOS} referencias={[]} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://a.com");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("não renderiza link para concorrente sem url", () => {
    render(<CompetitorsGrid diretos={[DIRETOS[1]]} referencias={[]} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("renderiza diferencial quando presente", () => {
    render(<CompetitorsGrid diretos={DIRETOS} referencias={[]} />);
    expect(
      screen.getByText(/Antecipação de demanda com dados abertos/),
    ).toBeTruthy();
  });

  it("referências também mostram link quando têm url", () => {
    render(<CompetitorsGrid diretos={[]} referencias={[REFERENCIAS[0]]} />);
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "https://referencia-a.com",
    );
  });

  it("usa cartões de filete e títulos sem caixa-alta, sem sombra (PORT-01)", () => {
    const { container } = render(
      <CompetitorsGrid diretos={DIRETOS} referencias={REFERENCIAS} />,
    );
    expect(container.innerHTML).not.toContain("shadow-");
    expect(container.innerHTML).not.toContain("uppercase");

    const group = screen.getByRole("heading", { name: "Concorrentes diretos", level: 3 });
    expect(group.className).toContain("text-heading");
  });
});

const SOURCES = [
  { url: "https://exa.com/relatorio", titulo: "Relatório setorial 2025" },
  { url: "https://ibe.gov.br/dados", },
];

describe("SourcesList", () => {
  it("renderiza lista com titulo quando presente", () => {
    render(<SourcesList sources={SOURCES} />);
    const titled = screen.getByText("Relatório setorial 2025");
    const anchor = titled.closest("a");
    expect(anchor?.getAttribute("href")).toBe("https://exa.com/relatorio");
  });

  it("usa hostname como texto quando titulo ausente", () => {
    render(<SourcesList sources={SOURCES} />);
    expect(screen.getByText("ibe.gov.br")).toBeTruthy();
  });

  it("renderiza empty-state amigável quando lista vazia", () => {
    render(<SourcesList sources={[]} />);
    expect(
      screen.getByText("Sem fontes de mercado para exibir."),
    ).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
