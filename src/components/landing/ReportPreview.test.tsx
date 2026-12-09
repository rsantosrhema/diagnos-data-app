// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REPORT_PREVIEW } from "@/lib/report-preview/fixture";
import { PREVIEW_SECTIONS, ReportPreview } from "./ReportPreview";

const ORDER = [
  "Indicadores e estágio",
  "Maturidade por dimensão",
  "Respostas por dimensão",
  "Concorrentes e referências do setor",
  "Insights de melhoria priorizados",
];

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
    expect(screen.getByRole("region", { name: "O que você recebe" })).toBe(section);
    expect(document.getElementById("relatorio-titulo")?.tagName).toBe("H2");
  });

  it("mostra as cinco seções na ordem do relatório do cliente, numeradas (PREV-02)", () => {
    renderPreview();
    const titles = PREVIEW_SECTIONS.map((s) => document.getElementById(`${s.id}-titulo`)?.textContent);
    expect(titles).toEqual(ORDER);
    const numbers = PREVIEW_SECTIONS.map((s) =>
      document.getElementById(s.id)?.querySelector("p")?.textContent,
    );
    expect(numbers).toEqual(["01", "02", "03", "04", "05"]);
  });

  it("cada seção explica o que significa em até 45 palavras (PREV-03)", () => {
    renderPreview();
    expect(screen.getAllByText("O que isso significa")).toHaveLength(5);
    for (const section of PREVIEW_SECTIONS) {
      expect(screen.getByText(section.meaning)).toBeTruthy();
      expect(section.meaning.split(/\s+/).length).toBeLessThanOrEqual(45);
    }
  });

  it("usa os mesmos componentes do relatório com os dados fictícios (PREV-03)", () => {
    renderPreview();
    expect(screen.getByText("Dimensões em risco")).toBeTruthy();
    expect(screen.getAllByText("Estruturado").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Qualidade de Dados").length).toBeGreaterThan(0);
    expect(screen.getByText("Concorrente A")).toBeTruthy();
    expect(screen.getByText("Referência do setor")).toBeTruthy();
    expect(screen.getByText("Um número só para o faturamento")).toBeTruthy();
  });

  it("marca as cinco seções como Exemplo ilustrativo (PREV-04)", () => {
    renderPreview();
    expect(screen.getAllByText("Exemplo ilustrativo")).toHaveLength(5);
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

  it("cada seção entra com Reveal (PREV-07)", () => {
    const { container } = renderPreview();
    const revealed = PREVIEW_SECTIONS.filter((s) =>
      document.getElementById(s.id)?.parentElement?.classList.contains("reveal"),
    );
    expect(revealed).toHaveLength(5);
    expect(container.querySelectorAll(".reveal").length).toBeGreaterThanOrEqual(5);
  });

  it("tem um sumário com as cinco seções ligadas às âncoras (PREV-10)", () => {
    renderPreview();
    const nav = screen.getByRole("navigation", { name: "Seções do relatório" });
    const links = Array.from(nav.querySelectorAll("a"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual(PREVIEW_SECTIONS.map((s) => `#${s.id}`));
    expect(links.map((a) => a.textContent?.replace(/^\d{2}/, ""))).toEqual(ORDER);
  });

  it("não mostra o texto de posicionamento setorial, que o relatório do cliente não exibe (PREV-11)", () => {
    renderPreview();
    expect(screen.queryByText(REPORT_PREVIEW.analysis!.posicionamento_setor!)).toBeNull();
  });

  it("mostra radar e barras em painéis com os títulos do relatório, radar primeiro (PREV-12)", () => {
    renderPreview();
    const section = document.getElementById("relatorio-maturidade")!;
    const titles = Array.from(section.querySelectorAll("h4")).map((h) => h.textContent);
    expect(titles).toEqual(["Radar de maturidade", "Barras de maturidade"]);
  });
});
