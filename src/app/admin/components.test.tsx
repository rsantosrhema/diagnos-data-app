// @vitest-environment jsdom
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { KpiCard, LogStepLabel, isLogErrorStep, isLogInfoStep } from "./components";

describe("LogStepLabel", () => {
  it("mostra o passo arsenal com o rótulo próprio e tom neutro (ARS-26)", () => {
    render(<LogStepLabel step="arsenal" />);

    const label = screen.getByText("Arsenal comercial (LLM)");
    expect(label.className).toBe("text-ink/70");
    expect(label.className).not.toContain("text-error");
  });

  it("mostra a falha do arsenal com o rótulo próprio e tom de erro (ARS-26)", () => {
    render(<LogStepLabel step="arsenal_failed" />);

    const label = screen.getByText("Falha no Arsenal comercial");
    expect(label.className).toContain("text-error");
    expect(label.className).toContain("font-medium");
  });

  it("mantém o rótulo de falha ao gerar PDF (regressão)", () => {
    render(<LogStepLabel step="pdf_failed" />);

    const label = screen.getByText("Falha ao gerar PDF");
    expect(label.className).toContain("text-error");
  });

  it("mostra o rótulo do step judge", () => {
    render(<LogStepLabel step="judge" />);

    expect(screen.getByText("Avaliação da pesquisa (juiz)")).toBeTruthy();
  });

  it("mostra o rótulo do step research_retry", () => {
    render(<LogStepLabel step="research_retry" />);

    expect(screen.getByText("Pesquisa refeita a pedido do juiz")).toBeTruthy();
  });

  it("mostra os rótulos dos steps do perfil", () => {
    render(<LogStepLabel step="perfil" />);
    render(<LogStepLabel step="perfil_confirmado" />);
    render(<LogStepLabel step="perfil_falha" />);

    expect(screen.getByText("Perfil gerado")).toBeTruthy();
    expect(screen.getByText("Perfil confirmado")).toBeTruthy();
    expect(screen.getByText("Falha no perfil")).toBeTruthy();
  });

  it("classifica a falha do perfil como erro e o tom dos demais como neutro", () => {
    render(<LogStepLabel step="perfil_falha" />);
    render(<LogStepLabel step="perfil" />);

    expect(screen.getByText("Falha no perfil").className).toContain("text-error");
    expect(screen.getByText("Perfil gerado").className).toBe("text-ink/70");
  });
});

describe("KpiCard", () => {
  it("usa o filete do design system e nenhuma sombra (ADM-01)", () => {
    const { container } = render(<KpiCard label="Leads" value={3} />);

    expect(screen.getByText("Leads")).toBeTruthy();
    expect(container.querySelector(".border-ink\\/10")).toBeTruthy();
    expect(container.innerHTML).not.toContain("shadow-");
  });
});

describe("isLogInfoStep", () => {
  it("judge e research_retry são steps informativos", () => {
    expect(isLogInfoStep("research_retry")).toBe(true);
    expect(isLogInfoStep("judge")).toBe(true);
  });

  it("perfil e perfil_confirmado são informativos e a falha do perfil não", () => {
    expect(isLogInfoStep("perfil")).toBe(true);
    expect(isLogInfoStep("perfil_confirmado")).toBe(true);
    expect(isLogInfoStep("perfil_falha")).toBe(false);
    expect(isLogErrorStep("perfil_falha")).toBe(true);
  });

  it("failed não é informativo e judge não é erro", () => {
    expect(isLogInfoStep("failed")).toBe(false);
    expect(isLogErrorStep("judge")).toBe(false);
  });
});
