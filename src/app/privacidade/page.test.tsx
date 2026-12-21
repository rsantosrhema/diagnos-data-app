// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import PrivacidadePage, { metadata } from "./page";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

describe("/privacidade", () => {
  it("declara /privacidade como URL canônica (IDX-13)", () => {
    expect(metadata.alternates?.canonical).toBe("/privacidade");
  });

  it("explica o que é medido, a finalidade e a ferramenta própria sem cookies", () => {
    render(React.createElement(PrivacidadePage));

    expect(screen.getByRole("heading", { name: "Privacidade e uso de dados" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "O que medimos" })).toBeTruthy();
    expect(screen.getByText(/navegação por página e o avanço nas etapas do diagnóstico/)).toBeTruthy();
    expect(
      screen.getByText(/Não usamos cookies nem identificadores persistentes no seu dispositivo/),
    ).toBeTruthy();

    expect(screen.getByRole("heading", { name: "Finalidade" })).toBeTruthy();
    expect(screen.getByText(/em que etapa os visitantes abandonam o diagnóstico/)).toBeTruthy();

    expect(screen.getByRole("heading", { name: "Ferramenta e identificador" })).toBeTruthy();
    expect(screen.getByText(/Umami/)).toBeTruthy();
    expect(screen.getByText(/hospedada pela própria Rhema Data/)).toBeTruthy();
    expect(screen.getByText(/terceiros de publicidade/)).toBeTruthy();
    expect(screen.getByText(/código aleatório gerado no cadastro/)).toBeTruthy();
    expect(
      screen.getByText(/nome, e-mail, empresa, cargo, telefone, site, CNPJ, frase do negócio/),
    ).toBeTruthy();
  });

  it("informa a retenção de 12 meses com o código e de 24 meses para dados anônimos", () => {
    render(React.createElement(PrivacidadePage));

    expect(screen.getByRole("heading", { name: "Por quanto tempo guardamos" })).toBeTruthy();
    expect(screen.getByText(/por 12 meses/)).toBeTruthy();
    expect(screen.getByText(/os eventos passam a ser anônimos/)).toBeTruthy();
    expect(screen.getByText(/por 24 meses e depois apagados/)).toBeTruthy();
  });

  it("lista os direitos do titular e o e-mail de contato", () => {
    render(React.createElement(PrivacidadePage));

    expect(screen.getByRole("heading", { name: "Seus direitos" })).toBeTruthy();
    expect(screen.getByText(/acesso, correção, exclusão ou oposição/)).toBeTruthy();
    const email = screen.getByRole("link", { name: "contato@rhemadata.com" });
    expect(email.getAttribute("href")).toBe("mailto:contato@rhemadata.com");
  });

  it("não exibe aviso de rascunho nem de revisão jurídica", () => {
    const { container } = render(React.createElement(PrivacidadePage));

    expect(container.textContent).not.toMatch(/rascunho|revisão jurídica/i);
  });
});
