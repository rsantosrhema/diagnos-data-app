// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import CountrySelect from "./CountrySelect";
import { COUNTRIES } from "@/lib/geo/countries";

function renderSelect(props: Partial<React.ComponentProps<typeof CountrySelect>> = {}) {
  const onChange = vi.fn();
  render(
    React.createElement(CountrySelect, {
      id: "pais",
      value: "BR",
      onChange,
      ...props,
    }),
  );
  const input = screen.getByRole("combobox") as HTMLInputElement;
  return { input, onChange };
}

describe("CountrySelect", () => {
  it("mostra o nome do país selecionado", () => {
    const { input } = renderSelect({ value: "BR" });

    expect(input.value).toBe("Brasil");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.getAttribute("aria-controls")).toBeNull();
  });

  it("lista todos os países com o Brasil primeiro ao focar", () => {
    const { input } = renderSelect();

    fireEvent.focus(input);

    const options = screen.getAllByRole("option");
    expect(options[0].textContent).toBe("Brasil");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe("pais-listbox");
    expect(screen.getByRole("listbox").getAttribute("aria-labelledby")).toBe("pais-label");
  });

  it("filtra por nome sem acento e por código", () => {
    const { input } = renderSelect();

    fireEvent.change(input, { target: { value: "cana" } });
    expect(screen.getByRole("option", { name: "Canadá" })).toBeTruthy();

    fireEvent.change(input, { target: { value: "eua" } });
    expect(screen.getByRole("option", { name: "Estados Unidos" })).toBeTruthy();

    fireEvent.change(input, { target: { value: "Estados" } });
    expect(screen.getByRole("option", { name: "Estados Unidos" })).toBeTruthy();
  });

  it("marca aria-selected só no país selecionado", () => {
    const { input } = renderSelect({ value: "CA" });

    fireEvent.focus(input);

    expect(screen.getByRole("option", { name: "Canadá" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("option", { name: "Brasil" }).getAttribute("aria-selected")).toBe(
      "false",
    );
  });

  it("rola a opção ativa para a área visível", () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;

    try {
      const { input } = renderSelect();
      fireEvent.focus(input);
      fireEvent.keyDown(input, { key: "ArrowDown" });

      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("seleciona a opção clicada e fecha a lista", () => {
    const { input, onChange } = renderSelect();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "cana" } });
    fireEvent.click(screen.getByRole("option", { name: "Canadá" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("CA");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("navega com setas e seleciona com Enter", () => {
    const { input, onChange } = renderSelect();
    const segundaOpcao = COUNTRIES[1];

    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith(segundaOpcao.code);

    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe("pais-listbox-BR");
  });

  it("ao focar, deixa o país selecionado ativo na lista", () => {
    const { input } = renderSelect({ value: "CA" });

    fireEvent.focus(input);

    expect(input.getAttribute("aria-activedescendant")).toBe("pais-listbox-CA");
  });

  it("Enter sem digitar nem navegar não troca o país selecionado", () => {
    const { input, onChange } = renderSelect({ value: "CA" });

    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();

    fireEvent.blur(input);
    expect(input.value).toBe("Canadá");
  });

  it("Enter depois de navegar seleciona o país seguinte ao selecionado", () => {
    const { input, onChange } = renderSelect({ value: "CA" });
    const caIndex = COUNTRIES.findIndex((country) => country.code === "CA");
    const next = COUNTRIES[caIndex + 1];

    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(next.code);
  });

  it("fecha com Escape e restaura o nome do país selecionado", () => {
    const { input, onChange } = renderSelect({ value: "CA" });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "bra" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.value).toBe("Canadá");
  });

  it("mostra mensagem de vazio e não seleciona nada", () => {
    const { input, onChange } = renderSelect();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "zzz" } });

    const empty = screen.getByRole("option", { name: "Nenhum país encontrado" });
    expect(empty.getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  it("restaura o nome do país ao sair do campo sem selecionar", () => {
    const { input } = renderSelect({ value: "CA" });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "bra" } });
    fireEvent.blur(input);

    expect(input.value).toBe("Canadá");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("mostra a bandeira SVG em cada opção (LOC-01)", () => {
    const { input } = renderSelect();

    fireEvent.focus(input);

    const brasil = screen.getByRole("option", { name: "Brasil" });
    const bandeira = brasil.querySelector("img");
    expect(bandeira?.getAttribute("src")).toBe("/flags/4x3/br.svg");
    expect(bandeira?.getAttribute("alt")).toBe("");
  });

  it("mostra a bandeira do país selecionado (LOC-01)", () => {
    renderSelect({ value: "CA" });

    const bandeira = document.querySelector('img[src="/flags/4x3/ca.svg"]');
    expect(bandeira).toBeTruthy();
    expect(bandeira?.getAttribute("alt")).toBe("");
  });

  it("exibe o erro e marca o campo como inválido", () => {
    const { input } = renderSelect({ error: "Selecione o país" });

    expect(screen.getByText("Selecione o país")).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("usa a classe de painel da lista, ancorada no campo, sem herdar a altura do input", () => {
    const { input } = renderSelect();

    fireEvent.focus(input);

    const listbox = screen.getByRole("listbox");
    expect(listbox.className).toContain("rd-listbox");
    expect(listbox.className).not.toContain("rd-input");
    expect(listbox.parentElement?.className).toContain("relative");
  });
});

describe("CountrySelect - visual (SEL-01, SEL-02)", () => {
  it("abre a lista num painel flutuante, sem a altura fixa de rd-input", () => {
    const { input } = renderSelect();
    fireEvent.focus(input);
    const listbox = screen.getByRole("listbox");
    expect(listbox.classList.contains("rd-listbox")).toBe(true);
    expect(listbox.classList.contains("rd-input")).toBe(false);
    expect(input.parentElement?.contains(listbox)).toBe(true);
  });

  it("mostra a seta igual à do select de Cargo", () => {
    const { input } = renderSelect();
    expect(input.classList.contains("rd-input--chevron")).toBe(true);
  });
});

describe("CountrySelect - bandeira com a lista aberta", () => {
  it("esconde a bandeira enquanto a lista está aberta, como o campo de Estado", () => {
    const { input } = renderSelect({ value: "BR" });
    expect(input.parentElement?.querySelector('img[src$="/br.svg"]')).not.toBeNull();
    fireEvent.focus(input);
    const flagsOutsideList = Array.from(input.parentElement?.querySelectorAll("img") ?? []).filter(
      (img) => !img.closest('[role="listbox"]'),
    );
    expect(flagsOutsideList).toHaveLength(0);
  });
});
