import { describe, expect, it } from "vitest";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { METHOD_NOTE } from "@/lib/maturity/methodology";
import { getPublicMethodology } from "./methodology-content";

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, nested]) => [
      key,
      ...keysOf(nested),
    ]);
  }
  return [];
}

describe("conteúdo público da metodologia", () => {
  it("reflete dimensões, níveis e faixas do contrato (CONT-06, CONT-07)", () => {
    const conteudo = getPublicMethodology();

    expect(conteudo.dimensions).toEqual(
      SCREENER_CONTRACT.dimensoes.map(({ id, nome, area_dmbok }) => ({
        id,
        nome,
        areaDmbok: area_dmbok,
      })),
    );
    expect(conteudo.levels).toEqual(
      SCREENER_CONTRACT.meta.escala_niveis.map(({ nivel, rotulo }) => ({
        nivel,
        rotulo,
      })),
    );
    expect(conteudo.bands).toEqual(
      SCREENER_CONTRACT.scoring.faixas.map(({ rotulo, descricao }) => ({
        rotulo,
        descricao,
      })),
    );
  });

  it("usa a referência e o aviso metodológico do contrato (CONT-08)", () => {
    const conteudo = getPublicMethodology();

    expect(conteudo.reference).toBe(SCREENER_CONTRACT.meta.referencia);
    expect(conteudo.reference).toBe(METHOD_NOTE);
    expect(conteudo.disclaimer).toBe(SCREENER_CONTRACT.meta.aviso_metodologico);
  });

  it("não expõe pesos, limites das faixas nem fórmula (CONT-09)", () => {
    const conteudo = getPublicMethodology();
    const keys = keysOf(conteudo);

    for (const proibida of ["peso", "min", "max", "formula"]) {
      expect(keys).not.toContain(proibida);
    }
  });
});
