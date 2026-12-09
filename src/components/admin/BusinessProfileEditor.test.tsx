// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BusinessProfileEditor } from "./BusinessProfileEditor";
import type { BusinessProfile } from "@/lib/business-profile/schema";

const PERFIL: BusinessProfile = {
  descricao_curta: "Distribuidora de alimentos secos para o varejo do interior",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B",
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

function renderEditor(overrides: Partial<React.ComponentProps<typeof BusinessProfileEditor>> = {}) {
  const onChange = vi.fn();
  const props = {
    value: PERFIL,
    segmento: null,
    disabled: false,
    onChange,
    ...overrides,
  } as React.ComponentProps<typeof BusinessProfileEditor>;
  render(<BusinessProfileEditor {...props} />);
  return { onChange };
}

function ControlledEditor() {
  const [value, setValue] = React.useState<BusinessProfile | null>(PERFIL);
  return (
    <div>
      <BusinessProfileEditor
        value={value}
        segmento={null}
        disabled={false}
        onChange={(perfil) => setValue(perfil)}
      />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </div>
  );
}

describe("BusinessProfileEditor", () => {
  it("renderiza todos os campos com o valor inicial e o modelo com rótulo PT", () => {
    renderEditor();

    expect((screen.getByLabelText("Descrição curta") as HTMLTextAreaElement).value).toBe(
      PERFIL.descricao_curta,
    );
    expect((screen.getByLabelText("Detalhe do modelo de negócio") as HTMLInputElement).value).toBe(
      PERFIL.modelo_negocio_detalhe,
    );
    expect((screen.getByLabelText("Clientes-alvo") as HTMLInputElement).value).toBe(
      PERFIL.clientes_alvo,
    );

    const modelo = screen.getByLabelText("Modelo de negócio") as HTMLSelectElement;
    expect(modelo.value).toBe("distribuicao_atacado");
    expect(modelo.selectedOptions[0].textContent).toBe("Distribuição / atacado");

    expect((screen.getByLabelText("Público") as HTMLSelectElement).value).toBe("B2B");
    expect((screen.getByLabelText("O que vende 1") as HTMLInputElement).value).toBe("Alimentos secos");
    expect((screen.getByLabelText("Canais 1") as HTMLInputElement).value).toBe("Vendas diretas");
    expect(
      (screen.getByLabelText("Palavras-chave de mercado 1") as HTMLInputElement).value,
    ).toBe("distribuicao de alimentos");
    expect(
      (screen.getByLabelText("Tipos de concorrente 1") as HTMLInputElement).value,
    ).toBe("Distribuidoras regionais");
  });

  it("apagar a descrição curta mostra o erro do campo e emite onChange com errors", () => {
    const { onChange } = renderEditor();

    fireEvent.change(screen.getByLabelText("Descrição curta"), { target: { value: "" } });

    expect(screen.getByRole("alert").textContent).toBe(
      "Descreva o negócio entre 10 e 300 caracteres",
    );
    const [perfil, errors] = onChange.mock.calls.at(-1)!;
    expect(perfil).toBeNull();
    expect(errors.descricao_curta).toBe("Descreva o negócio entre 10 e 300 caracteres");
  });

  it("adiciona itens em o_que_vende até 6 e desabilita o botão no limite", () => {
    renderEditor();

    const add = screen.getByRole("button", { name: "Adicionar O que vende" });
    for (let i = 0; i < 5; i += 1) {
      expect((add as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(add);
    }

    expect(screen.getByLabelText("O que vende 6")).toBeTruthy();
    expect((add as HTMLButtonElement).disabled).toBe(true);
  });

  it("sem perfil pré-seleciona o modelo a partir do segmento", () => {
    renderEditor({ value: null, segmento: "Varejo" });

    const modelo = screen.getByLabelText("Modelo de negócio") as HTMLSelectElement;
    expect(modelo.value).toBe("varejo_fisico");
  });

  it("aplica o segmento que chega depois do primeiro render no rascunho vazio", () => {
    const onChange = vi.fn();
    const props = { value: null, segmento: null, disabled: false, onChange };
    const { rerender } = render(<BusinessProfileEditor {...props} />);

    expect((screen.getByLabelText("Modelo de negócio") as HTMLSelectElement).value).toBe("outro");

    rerender(<BusinessProfileEditor {...props} segmento="Varejo" />);

    expect((screen.getByLabelText("Modelo de negócio") as HTMLSelectElement).value).toBe(
      "varejo_fisico",
    );
  });

  it("respeita o estado disabled em todos os controles", () => {
    renderEditor({ disabled: true });

    expect((screen.getByLabelText("Descrição curta") as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByLabelText("Modelo de negócio") as HTMLSelectElement).disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Adicionar O que vende" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("preserva o rascunho quando uma edição invalida o perfil (componente controlado)", () => {
    render(<ControlledEditor />);

    fireEvent.change(screen.getByLabelText("Descrição curta"), { target: { value: "" } });

    expect(screen.getByRole("alert").textContent).toBe(
      "Descreva o negócio entre 10 e 300 caracteres",
    );
    expect((screen.getByLabelText("Clientes-alvo") as HTMLInputElement).value).toBe(
      PERFIL.clientes_alvo,
    );
    expect((screen.getByLabelText("O que vende 1") as HTMLInputElement).value).toBe(
      "Alimentos secos",
    );

    const descricaoCorrigida = "Descrição corrigida do negócio depois do erro";
    fireEvent.change(screen.getByLabelText("Descrição curta"), {
      target: { value: descricaoCorrigida },
    });

    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByLabelText("Clientes-alvo") as HTMLInputElement).value).toBe(
      PERFIL.clientes_alvo,
    );
    expect((screen.getByLabelText("Palavras-chave de mercado 1") as HTMLInputElement).value).toBe(
      "distribuicao de alimentos",
    );

    const emitted = JSON.parse(
      screen.getByTestId("value").textContent ?? "null",
    ) as BusinessProfile | null;
    expect(emitted?.descricao_curta).toBe(descricaoCorrigida);
    expect(emitted?.modelo_negocio).toBe(PERFIL.modelo_negocio);
    expect(emitted?.o_que_vende).toEqual(PERFIL.o_que_vende);
  });

  it("editor no design Rhema: sem caixa-alta nem sombra (ADM-01)", () => {
    const { container } = render(
      <BusinessProfileEditor value={PERFIL} segmento={null} disabled={false} onChange={vi.fn()} />,
    );

    expect(container.innerHTML).not.toContain("uppercase");
    expect(container.innerHTML).not.toContain("shadow-");
    expect(container.querySelector(".border-ink\\/15")).toBeTruthy();
  });
});
