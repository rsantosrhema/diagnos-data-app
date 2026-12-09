// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PREVIEW_BLOCKS, ReportPreview } from "./ReportPreview";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderPreview() {
  vi.stubGlobal("IntersectionObserver", undefined);
  return render(<ReportPreview />);
}

describe("ReportPreview", () => {
  it("é a seção #relatorio com o título O que você recebe (PREV-01)", () => {
    const { container } = renderPreview();
    const section = container.querySelector("section#relatorio");
    expect(section).not.toBeNull();
    const titleId = section!.getAttribute("aria-labelledby");
    expect(document.getElementById(titleId ?? "")?.tagName).toBe("H2");
    expect(document.getElementById(titleId ?? "")?.textContent).toBe("O que você recebe");
    expect(screen.getByRole("region", { name: "O que você recebe" })).toBe(section);
  });

  it("mostra os quatro blocos na ordem da spec (PREV-02)", () => {
    renderPreview();
    const titles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    const blockTitles = titles.filter((title) =>
      [
        "Maturidade em 10 dimensões",
        "Insights de melhoria priorizados",
        "Análise de concorrentes",
        "Posicionamento no setor",
      ].includes(title ?? ""),
    );
    expect(blockTitles).toEqual([
      "Maturidade em 10 dimensões",
      "Insights de melhoria priorizados",
      "Análise de concorrentes",
      "Posicionamento no setor",
    ]);
  });

  it("cada bloco explica o que significa em até 45 palavras (PREV-03)", () => {
    renderPreview();
    expect(screen.getAllByText("O que isso significa")).toHaveLength(4);
    for (const block of PREVIEW_BLOCKS) {
      expect(screen.getByText(block.meaning)).toBeTruthy();
      expect(block.meaning.split(/\s+/).length).toBeLessThanOrEqual(45);
    }
  });

  it("usa os componentes reais do portal com os dados fictícios (PREV-03)", () => {
    renderPreview();
    expect(screen.getAllByText("Qualidade de Dados").length).toBeGreaterThan(0);
    expect(screen.getByText("Um número só para o faturamento")).toBeTruthy();
    expect(screen.getByText("Concorrente A")).toBeTruthy();
    expect(screen.getByText("Referência do setor")).toBeTruthy();
  });

  it("marca os quatro blocos como Exemplo ilustrativo (PREV-04)", () => {
    renderPreview();
    expect(screen.getAllByText("Exemplo ilustrativo")).toHaveLength(4);
  });

  it("não faz nenhuma requisição de rede (PREV-05)", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    renderPreview();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("o CTA leva o foco ao primeiro campo do formulário (PREV-06)", () => {
    const field = document.createElement("input");
    field.id = "name";
    document.body.appendChild(field);
    renderPreview();
    fireEvent.click(screen.getByRole("button", { name: "Fazer meu diagnóstico" }));
    expect(document.activeElement).toBe(field);
    field.remove();
  });
});
