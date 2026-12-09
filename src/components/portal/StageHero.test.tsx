// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INDEX_LABEL } from "@/lib/maturity/methodology";
import { StageHero } from "./StageHero";

const STAGE = {
  rotulo: "Estruturado",
  cor: "#4A2C7D",
  range: { min: 2.6, max: 3.4 },
  descricaoExecutiva:
    "Base técnica existe. O gargalo costuma ser governança e processo, não tecnologia.",
  caracteristicas: ["Data warehouse em operação.", "Processos definidos."],
  sinaisRisco: ["Governança formal não pauta decisões."],
  comoSubir: ["Formalize políticas de dados com executivos como donos."],
};

describe("StageHero", () => {
  it("renderiza faixa grande com cor do estágio via inline style", () => {
    render(<StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />);
    const label = screen.getByText("Estruturado");
    expect(label.getAttribute("style")).toContain("rgb(74, 44, 125)");
  });

  it("renderiza range do estágio", () => {
    render(<StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />);
    expect(screen.getByText(/2\.6/)).toBeTruthy();
    expect(screen.getByText(/3\.4/)).toBeTruthy();
  });

  it("renderiza descrição executiva", () => {
    render(<StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />);
    expect(
      screen.getByText(/Base técnica existe. O gargalo costuma ser governança/),
    ).toBeTruthy();
  });

  it("renderiza as três listas com headings e itens", () => {
    render(<StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />);
    expect(screen.getByText("Características deste estágio")).toBeTruthy();
    expect(screen.getByText("Sinais de risco")).toBeTruthy();
    expect(screen.getByText("Como subir de estágio")).toBeTruthy();
    expect(screen.getByText("Data warehouse em operação.")).toBeTruthy();
    expect(screen.getByText("Governança formal não pauta decisões.")).toBeTruthy();
    expect(
      screen.getByText("Formalize políticas de dados com executivos como donos."),
    ).toBeTruthy();
  });

  it("mostra o score e a faixa do diagnóstico", () => {
    // MET-29: score sai por formatScore ("2,3 de 5"), não mais como decimal cru.
    render(<StageHero stage={STAGE} score={{ valor: 2.34, faixa: "Estruturado" }} />);
    expect(screen.getByText("2,3 de 5")).toBeTruthy();
  });

  it("rotula o índice metodológico DMBOK2 e não cita CMMI (MET-28)", () => {
    render(<StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />);
    expect(screen.getByText(INDEX_LABEL)).toBeTruthy();
    expect(screen.queryByText(/CMMI/)).toBeNull();
  });

  it("aplica o tratamento de onda no nome da faixa (PORT-02)", () => {
    render(<StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />);
    const label = screen.getByText("Estruturado");
    expect(label.tagName).toBe("SPAN");
    expect(label.className).toContain("wave-text");
    expect(label.closest("h2")).toBeTruthy();
  });

  it("não usa nenhuma classe de sombra (PORT-01)", () => {
    const { container } = render(
      <StageHero stage={STAGE} score={{ valor: 3.1, faixa: "Estruturado" }} />,
    );
    expect(container.innerHTML).not.toContain("shadow-");
  });
});
