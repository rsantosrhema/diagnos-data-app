// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnalysisPlaceholder } from "./AnalysisPlaceholder";

describe("AnalysisPlaceholder", () => {
  it("renderiza o aviso de processamento com a marca de voz e sem sombra (PORT-01)", () => {
    const { container } = render(
      <AnalysisPlaceholder status="processando" />,
    );
    expect(
      screen.getByText("Análise de mercado em processamento..."),
    ).toBeTruthy();
    expect(screen.getByTestId("analysis-placeholder")).toBeTruthy();
    expect(container.innerHTML).not.toContain("shadow-");

    const voiceMark = container.querySelector(".voice-mark");
    expect(voiceMark).toBeTruthy();
    expect(voiceMark?.querySelectorAll("span").length).toBe(5);
  });

  it("renderiza o estado de falha com o cartão de filete e sem sombra (PORT-01)", () => {
    const { container } = render(<AnalysisPlaceholder status="falha" />);
    expect(
      screen.getByText("Não foi possível concluir a análise"),
    ).toBeTruthy();
    expect(container.innerHTML).not.toContain("shadow-");

    const card = screen.getByTestId("analysis-placeholder");
    expect(card.className).toContain("border-ink/15");
  });
});
