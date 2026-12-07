import { describe, it, expect, vi, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEEP_RESEARCH_FALLBACK, loadDeepResearchSkill } from "./research-skill";

const dirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "deep-research-skill-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("loadDeepResearchSkill", () => {
  it("lê o arquivo e extrai a versão da linha de metadados", () => {
    const dir = makeTempDir();
    const conteudo = "<!-- versao: 3 -->\n\n# Metodologia\n\nConteúdo.";
    writeFileSync(path.join(dir, "deep-research.md"), conteudo, "utf-8");

    expect(loadDeepResearchSkill(dir)).toEqual({
      metodologia: "deep-research@3",
      conteudo,
    });
  });

  it("usa versão desconhecida quando a linha de versão está ausente", () => {
    const dir = makeTempDir();
    writeFileSync(path.join(dir, "deep-research.md"), "# Sem versão", "utf-8");

    expect(loadDeepResearchSkill(dir)).toEqual({
      metodologia: "deep-research@?",
      conteudo: "# Sem versão",
    });
  });

  it("cai no fallback quando o arquivo não existe e avisa uma vez", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const dir = makeTempDir();

    expect(loadDeepResearchSkill(dir)).toEqual({
      metodologia: "fallback",
      conteudo: DEEP_RESEARCH_FALLBACK,
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "[researcher] skill deep-research indisponível, usando fallback",
    );
  });

  it("fallback embutido mantém a regra do domínio como sinal fraco e proíbe invenção", () => {
    expect(DEEP_RESEARCH_FALLBACK).toContain("sinal fraco");
    expect(DEEP_RESEARCH_FALLBACK).toContain("nunca invente");
  });
});
