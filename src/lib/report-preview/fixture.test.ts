import { describe, expect, it } from "vitest";
import { portalDTOSchema } from "@/lib/dto/portal";
import { DIMENSION_IDS, SCREENER_CONTRACT } from "@/lib/screener/contract";
import { PREVIEW_LEVELS, REPORT_PREVIEW } from "./fixture";

function allStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === "object") return Object.values(value).flatMap(allStrings);
  return [];
}

describe("fixture da prévia do relatório (PREV-03)", () => {
  it("tem o formato do DTO do portal nas partes usadas", () => {
    const partial = portalDTOSchema.pick({
      score: true,
      dimensions: true,
      risk: true,
      imbalance: true,
      stage: true,
      analysis: true,
      insights: true,
    });
    const result = partial.safeParse({
      score: REPORT_PREVIEW.score,
      dimensions: REPORT_PREVIEW.dimensions,
      risk: REPORT_PREVIEW.risk,
      imbalance: REPORT_PREVIEW.imbalance,
      stage: REPORT_PREVIEW.stage,
      analysis: REPORT_PREVIEW.analysis,
      insights: REPORT_PREVIEW.insights,
    });
    expect(result.success).toBe(true);
  });

  it("usa as 10 dimensões do contrato, com ids e nomes iguais", () => {
    expect(REPORT_PREVIEW.dimensions.map((d) => d.id)).toEqual(DIMENSION_IDS);
    expect(REPORT_PREVIEW.dimensions.map((d) => d.name)).toEqual(SCREENER_CONTRACT.dimensoes.map((d) => d.nome));
    expect(PREVIEW_LEVELS).toHaveLength(10);
  });

  it("é uma empresa fictícia com faixa e maior risco coerentes com os níveis", () => {
    expect(REPORT_PREVIEW.empresa).toBe("Exemplo Indústria Ltda.");
    expect(REPORT_PREVIEW.score.faixa).toBe("Estruturado");
    expect(REPORT_PREVIEW.risk?.id).toBe("d04");
    expect(REPORT_PREVIEW.stage.rotulo).toBe("Estruturado");
  });

  it("não repete rótulos do formulário de cadastro", () => {
    const strings = allStrings(REPORT_PREVIEW);
    for (const label of ["Empresa", "Cidade", "Telefone"]) {
      expect(strings).not.toContain(label);
    }
  });

  it("marca desequilíbrio pela regra do relatório (mais de 3 níveis entre maior e menor)", () => {
    expect(REPORT_PREVIEW.imbalance).toBe(Math.max(...PREVIEW_LEVELS) - Math.min(...PREVIEW_LEVELS) > 3);
    expect(REPORT_PREVIEW.imbalance).toBe(false);
  });
});
