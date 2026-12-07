// @vitest-environment jsdom
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LogStepLabel, isLogErrorStep, isLogInfoStep } from "./components";

describe("LogStepLabel", () => {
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
