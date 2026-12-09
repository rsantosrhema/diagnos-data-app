// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SearchableCombobox, { type ComboOption } from "./SearchableCombobox";

const ESTADOS: ComboOption[] = [
  { value: "CA", label: "California", hint: "CA" },
  { value: "NC", label: "North Carolina", hint: "NC" },
];

function renderCombo(props: Partial<React.ComponentProps<typeof SearchableCombobox>> = {}) {
  const onChange = vi.fn();
  render(
    React.createElement(SearchableCombobox, {
      id: "estado",
      label: "Estado / província",
      options: ESTADOS,
      value: "",
      onChange,
      ...props,
    }),
  );
  const input = screen.getByRole("combobox") as HTMLInputElement;
  return { input, onChange };
}

describe("SearchableCombobox", () => {
  it("expõe o padrão ARIA de combobox e alterna aria-expanded (LOC-11)", () => {
    const { input } = renderCombo();

    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.getAttribute("aria-controls")).toBeNull();

    fireEvent.focus(input);

    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe("estado-listbox");
    expect(screen.getByRole("listbox").getAttribute("aria-labelledby")).toBe(
      "estado-label",
    );
    expect(screen.getByRole("listbox").className).toContain("rd-listbox");
    expect(screen.getByRole("listbox").className).not.toContain("rd-input");
    expect(screen.getByRole("listbox").parentElement?.className).toContain("relative");

    fireEvent.blur(input);

    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("acompanha ↑/↓ em aria-activedescendant e seleciona com Enter (LOC-11)", () => {
    const { input, onChange } = renderCombo();

    fireEvent.focus(input);
    expect(input.getAttribute("aria-activedescendant")).toBe("estado-listbox-0");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBe("estado-listbox-1");

    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.getAttribute("aria-activedescendant")).toBe("estado-listbox-0");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("NC");
    expect(input.getAttribute("aria-expanded")).toBe("false");
  });

  it("fecha com Escape sem selecionar (LOC-11)", () => {
    const { input, onChange } = renderCombo({ value: "CA" });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "nor" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.value).toBe("CA — California");
  });

  it("reabre a lista ao clicar no input fechado (LOC-11)", () => {
    const { input, onChange } = renderCombo({ value: "CA" });

    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(input);

    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe("estado-listbox");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("clicar no input aberto preserva a busca digitada", () => {
    const { input } = renderCombo();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "nor" } });
    expect((input as HTMLInputElement).value).toBe("nor");

    fireEvent.click(input);

    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.value).toBe("nor");
  });

  it("prioriza o casamento pelo código/hint (LOC-04)", () => {
    const { input } = renderCombo();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "ca" } });

    const options = screen.getAllByRole("option");
    expect(options[0].textContent).toBe("CA — California");
  });

  it("casa por nome sem acento e sem caixa (LOC-04)", () => {
    const { input } = renderCombo({
      options: [{ value: "SP", label: "São Paulo", hint: "SP" }],
    });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "sao paulo" } });

    expect(screen.getByRole("option", { name: "SP — São Paulo" })).toBeTruthy();
  });

  it("renderiza no máximo 50 opções por vez (LOC-05, LOC-28)", () => {
    const many: ComboOption[] = Array.from({ length: 1065 }, (_, index) => ({
      value: `C${index}`,
      label: `Cidade ${index}`,
    }));
    const { input } = renderCombo({ options: many });

    fireEvent.focus(input);

    expect(screen.getAllByRole("option")).toHaveLength(50);
  });

  it("exibe hint e label do valor selecionado", () => {
    renderCombo({ value: "CA" });

    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe(
      "CA — California",
    );
  });

  it("mostra o texto vazio e não seleciona nada sem resultado", () => {
    const { input, onChange } = renderCombo();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "zzz" } });

    const empty = screen.getByRole("option", { name: "Nenhuma opção encontrada" });
    expect(empty.getAttribute("aria-disabled")).toBe("true");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("exibe o erro e marca o campo como inválido", () => {
    const { input } = renderCombo({ error: "Informe o estado" });

    expect(screen.getByText("Informe o estado")).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("respeita maxVisible e o casamento customizado", () => {
    const { input } = renderCombo({
      maxVisible: 1,
      match: (option) => (option.value === "NC" ? 2 : 1),
    });

    fireEvent.focus(input);

    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getAllByRole("option")[0].textContent).toBe("NC — North Carolina");
  });

  it("seleciona a opção clicada", () => {
    const { input, onChange } = renderCombo();

    fireEvent.focus(input);
    fireEvent.click(screen.getByRole("option", { name: "NC — North Carolina" }));

    expect(onChange).toHaveBeenCalledWith("NC");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("SearchableCombobox - visual (SEL-01, SEL-02)", () => {
  it("abre a lista num painel flutuante, sem a altura fixa de rd-input", () => {
    const { input } = renderCombo();
    fireEvent.focus(input);
    const listbox = screen.getByRole("listbox");
    expect(listbox.classList.contains("rd-listbox")).toBe(true);
    expect(listbox.classList.contains("rd-input")).toBe(false);
    expect(input.parentElement?.contains(listbox)).toBe(true);
    expect(input.parentElement?.classList.contains("relative")).toBe(true);
  });

  it("mostra a seta igual à do select de Cargo", () => {
    const { input } = renderCombo();
    expect(input.classList.contains("rd-input--chevron")).toBe(true);
  });
});
