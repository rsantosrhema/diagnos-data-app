import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderRubricText } from "./judge-rubric";

export const JUDGE_SKILL_PATH = path.resolve(
  process.cwd(),
  "docs",
  "agents",
  "skills",
  "juiz-mercado.md",
);

export function loadJudgeSkill(): string {
  if (!existsSync(JUDGE_SKILL_PATH)) return renderRubricText();

  try {
    return readFileSync(JUDGE_SKILL_PATH, "utf-8");
  } catch {
    return renderRubricText();
  }
}

export function readSkillVersion(text: string): string | null {
  const match = text.match(/^<!--\s*versao:\s*([^\s]+)\s*-->/m);
  return match ? match[1] : null;
}
