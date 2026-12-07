// @vitest-environment jsdom
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LogStepLabel, isLogErrorStep, isLogInfoStep } from "./components";

describe("LogStepLabel", () => {
  it("mostra o passo arsenal com o rótulo próprio e tom neutro (ARS-26)", () => {
    render(<LogStepLabel step="arsenal" />);

    const label = screen.getByText("Arsenal comercial (LLM)");
    expect(label.className).toBe("text-[#6e6e73]");
    expect(label.className).not.toContain("text-[#b23a34]");
  });

  it("mostra a falha do arsenal com o rótulo próprio e tom de erro (ARS-26)", () => {
    render(<LogStepLabel step="arsenal_failed" />);

    const label = screen.getByText("Falha no Arsenal comercial");
    expect(label.className).toContain("text-[#b23a34]");
    expect(label.className).toContain("font-medium");
  });

  it("mantém o rótulo de falha ao gerar PDF (regressão)", () => {
    render(<LogStepLabel step="pdf_failed" />);

    const label = screen.getByText("Falha ao gerar PDF");
    expect(label.className).toContain("text-[#b23a34]");
  });

  it("mostra o rótulo do step judge", () => {
    render(<LogStepLabel step="judge" />);

    expect(screen.getByText("Avaliação da pesquisa (juiz)")).toBeTruthy();
  });

  it("mostra o rótulo do step research_retry", () => {
    render(<LogStepLabel step="research_retry" />);

    expect(screen.getByText("Pesquisa refeita a pedido do juiz")).toBeTruthy();
  });
});

describe("isLogInfoStep", () => {
  it("judge e research_retry são steps informativos", () => {
    expect(isLogInfoStep("research_retry")).toBe(true);
    expect(isLogInfoStep("judge")).toBe(true);
  });

  it("failed não é informativo e judge não é erro", () => {
    expect(isLogInfoStep("failed")).toBe(false);
    expect(isLogErrorStep("judge")).toBe(false);
  });
});
