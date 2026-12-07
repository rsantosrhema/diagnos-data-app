import { beforeEach, describe, expect, it, vi } from "vitest";

const fsState = vi.hoisted(() => ({
  exists: true,
  readError: null as Error | null,
}));

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    existsSync: vi.fn(() => fsState.exists),
    readFileSync: vi.fn((file: string, encoding: BufferEncoding) => {
      if (fsState.readError) throw fsState.readError;
      return actual.readFileSync(file, encoding);
    }),
  };
});

import { JUDGE_CRITERION_IDS, JUDGE_RUBRIC, JUDGE_RUBRIC_VERSION, renderRubricText } from "./judge-rubric";
import { JUDGE_SKILL_PATH, loadJudgeSkill, readSkillVersion } from "./judge-skill";
import { readFileSync } from "node:fs";

describe("skill do juiz", () => {
  beforeEach(() => {
    fsState.exists = true;
    fsState.readError = null;
  });

  it("a versão do doc é idêntica a JUDGE_RUBRIC_VERSION", () => {
    const text = readFileSync(JUDGE_SKILL_PATH, "utf-8");

    expect(readSkillVersion(text)).toBe(JUDGE_RUBRIC_VERSION);
  });

  it("o doc tem uma seção ## <id> para cada um dos 6 critérios", () => {
    const text = loadJudgeSkill();

    for (const id of JUDGE_CRITERION_IDS) {
      expect(text).toContain(`## ${id}`);
    }
  });

  it("cada seção do doc cita o peso da rubrica", () => {
    const text = loadJudgeSkill();

    for (const criterio of JUDGE_RUBRIC) {
      const inicio = text.indexOf(`## ${criterio.id}`);
      const proximo = text.indexOf("\n## ", inicio + 1);
      const secao = text.slice(inicio, proximo === -1 ? undefined : proximo);
      expect(secao).toContain(`Peso: ${criterio.peso}`);
      expect(secao).toContain(`Eliminatório: ${criterio.eliminatorio ? "sim" : "não"}`);
    }
  });

  it("sem o arquivo devolve o fallback renderRubricText()", () => {
    fsState.exists = false;

    expect(loadJudgeSkill()).toBe(renderRubricText());
  });

  it("erro de leitura devolve o fallback renderRubricText()", () => {
    fsState.readError = new Error("EACCES");

    expect(loadJudgeSkill()).toBe(renderRubricText());
  });

  it("readSkillVersion devolve null sem cabeçalho", () => {
    expect(readSkillVersion("sem cabeçalho")).toBeNull();
  });
});
