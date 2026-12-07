import { describe, it, expect } from "vitest";
import { collectSources, filterCitations, type RawAchado } from "./citations";

function makeAchado(overrides: Partial<RawAchado> = {}): RawAchado {
  return {
    tema: "Regulação",
    pergunta: "Qual a regulação de dados do setor?",
    achado: "A LGPD exige base legal para o tratamento.",
    fontes: ["https://exemplo.com/a"],
    ...overrides,
  };
}

const ALLOWED = new Set(["https://exemplo.com/a", "https://exemplo.com/b"]);

describe("filterCitations", () => {
  it("remove URL fora dos resultados da execução", () => {
    const { achados } = filterCitations(
      [makeAchado({ fontes: ["https://inventada.com/x", "https://exemplo.com/a"] })],
      ALLOWED,
    );

    expect(achados).toHaveLength(1);
    expect(achados[0].fontes).toEqual(["https://exemplo.com/a"]);
  });

  it("transforma achado sem fonte válida em lacuna", () => {
    const { achados, lacunasExtras } = filterCitations(
      [makeAchado({ pergunta: "Pergunta sem fonte", fontes: ["https://inventada.com/x"] })],
      ALLOWED,
    );

    expect(achados).toEqual([]);
    expect(lacunasExtras).toEqual(["Pergunta sem fonte"]);
  });

  it("deduplica URLs repetidas no mesmo achado", () => {
    const { achados } = filterCitations(
      [makeAchado({ fontes: ["https://exemplo.com/a", "https://exemplo.com/a "] })],
      ALLOWED,
    );

    expect(achados[0].fontes).toEqual(["https://exemplo.com/a"]);
  });

  it("corta o texto do achado em 600 caracteres", () => {
    const { achados } = filterCitations(
      [makeAchado({ achado: "a".repeat(700) })],
      ALLOWED,
    );

    expect(achados[0].achado.length).toBeLessThanOrEqual(603);
    expect(achados[0].achado.endsWith("...")).toBe(true);
  });

  it("mantém achados válidos e preserva a ordem", () => {
    const { achados } = filterCitations(
      [
        makeAchado({ tema: "A", fontes: ["https://exemplo.com/b"] }),
        makeAchado({ tema: "B", fontes: ["https://exemplo.com/a"] }),
      ],
      ALLOWED,
    );

    expect(achados.map((a) => a.tema)).toEqual(["A", "B"]);
  });
});

describe("collectSources", () => {
  it("une listas sem duplicatas mantendo a ordem", () => {
    expect(collectSources(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
  });

  it("aceita listas vazias", () => {
    expect(collectSources([], [])).toEqual([]);
  });
});
