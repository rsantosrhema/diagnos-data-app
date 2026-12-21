// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import MetodologiaPage, { metadata } from "./page";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { getSiteUrl } from "@/lib/seo/site-url";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

function renderPage() {
  return render(React.createElement(MetodologiaPage));
}

describe("/metodologia", () => {
  it("exibe um H1 e as 10 dimensões com nome e área DAMA-DMBOK2 do contrato (CONT-06)", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();

    const dimensoes = screen.getByRole("region", { name: "Dimensões" });
    const items = within(dimensoes).getAllByRole("listitem");
    expect(items).toHaveLength(10);

    SCREENER_CONTRACT.dimensoes.forEach((dimension, index) => {
      const item = items[index];
      expect(within(item).getByRole("heading", { level: 3 }).textContent).toBe(dimension.nome);
      expect(item.textContent).toContain(dimension.area_dmbok);
    });
  });

  it("lista os 5 níveis e as 5 faixas com rótulo e descrição do contrato (CONT-07)", () => {
    renderPage();

    const niveis = screen.getByRole("region", { name: "Escala de níveis" });
    const nivelItems = within(niveis).getAllByRole("listitem");
    expect(nivelItems).toHaveLength(5);
    SCREENER_CONTRACT.meta.escala_niveis.forEach((level, index) => {
      expect(nivelItems[index].textContent).toContain(String(level.nivel));
      expect(nivelItems[index].textContent).toContain(level.rotulo);
    });

    const faixas = screen.getByRole("region", { name: "Faixas de maturidade" });
    const faixaItems = within(faixas).getAllByRole("listitem");
    expect(faixaItems).toHaveLength(5);
    SCREENER_CONTRACT.scoring.faixas.forEach((band, index) => {
      expect(within(faixaItems[index]).getByRole("heading", { level: 3 }).textContent).toBe(
        band.rotulo,
      );
      expect(faixaItems[index].textContent).toContain(band.descricao);
    });
  });

  it("exibe a referência e o aviso metodológico do contrato (CONT-08)", () => {
    renderPage();

    const referencia = screen.getByRole("region", { name: "Referência metodológica" });
    expect(
      within(referencia).getByText(SCREENER_CONTRACT.meta.referencia),
    ).toBeTruthy();
    expect(
      within(referencia).getByText(SCREENER_CONTRACT.meta.aviso_metodologico),
    ).toBeTruthy();
  });

  it("não exibe pesos em porcentagem, limites numéricos das faixas nem a fórmula (CONT-09)", () => {
    renderPage();
    const text = document.body.textContent ?? "";

    expect(text).not.toContain("%");
    expect(text).not.toMatch(/\b(?:1[.,]0|1[.,]8|2[.,]6|3[.,]4|4[.,]2|5[.,]0)\b/);
    expect(text).not.toContain("score_final");
    expect(text).not.toMatch(/fórmula/i);
  });

  it("declara canonical /metodologia sem noindex e Open Graph próprio (CONT-10, CONT-15)", () => {
    expect(metadata.alternates?.canonical).toBe("/metodologia");
    expect(metadata.robots).toBeUndefined();
    expect(metadata.openGraph?.url).toBe(`${getSiteUrl()}/metodologia`);
    expect(metadata.openGraph?.title).toBe(
      "Metodologia do Diagnóstico de Maturidade de Dados",
    );
    expect(metadata.title).toBe("Metodologia do Diagnóstico de Maturidade de Dados");
  });
});
