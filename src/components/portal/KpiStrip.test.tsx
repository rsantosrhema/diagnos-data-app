// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KpiStrip } from "./KpiStrip";

const dims = [1, 2, 2, 3, 4, 5, 3, 2, 3, 4].map((nivel) => ({ nivel }));

describe("KpiStrip", () => {
  it("mostra os quatro indicadores do relatório com os valores calculados", () => {
    render(<KpiStrip dimensions={dims} risk={{ name: "Qualidade de Dados", nivel: 1 }} imbalance />);
    expect(screen.getByText("Dimensões em risco").nextElementSibling?.textContent).toBe("4 de 10");
    expect(screen.getByText("Maior lacuna").nextElementSibling?.textContent).toBe("Qualidade de Dados");
    expect(screen.getByText("Nível 1 de 5")).toBeTruthy();
    expect(screen.getByText("Dimensões avançadas").nextElementSibling?.textContent).toBe("6 de 10");
    expect(screen.getByText("Desequilíbrio").nextElementSibling?.textContent).toBe("Sim");
  });

  it("mostra Não quando não há desequilíbrio", () => {
    render(<KpiStrip dimensions={dims} risk={{ name: "X", nivel: 1 }} imbalance={false} />);
    expect(screen.getByText("Desequilíbrio").nextElementSibling?.textContent).toBe("Não");
  });
});
