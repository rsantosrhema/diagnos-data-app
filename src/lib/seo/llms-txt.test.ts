import { describe, expect, it } from "vitest";
import { buildLlmsTxt } from "./llms-txt";

const ORIGIN = "https://diagnosdata.rhemadata.com";

function linkUrls(text: string): string[] {
  return [...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((match) => match[1]);
}

describe("conteúdo do llms.txt", () => {
  it("começa pelo título, traz um blockquote e listas Markdown de links (CONT-18)", () => {
    const text = buildLlmsTxt(ORIGIN);
    const lines = text.split("\n");

    expect(lines[0]).toBe("# Diagnos by Rhema Data");
    expect(lines.some((line) => line.startsWith("> ") && line.length > 3)).toBe(true);
    expect(text).toMatch(/^## .+$/m);
    expect(text).toMatch(/^- \[.+\]\(https?:\/\/.+\)/m);
    expect(text.length).toBeGreaterThanOrEqual(50);
  });

  it("lista exatamente as quatro URLs públicas absolutas (CONT-19)", () => {
    expect(linkUrls(buildLlmsTxt(ORIGIN))).toEqual([
      `${ORIGIN}/`,
      `${ORIGIN}/metodologia`,
      `${ORIGIN}/privacidade`,
      "https://rhemadata.com",
    ]);
  });

  it("não cita /r, /admin, /diagnostico, /brandkit nem /api (CONT-20)", () => {
    const text = buildLlmsTxt(ORIGIN);

    for (const url of linkUrls(text)) {
      expect(new URL(url).pathname).not.toMatch(
        /^\/(?:r|admin|diagnostico|brandkit|api)(?:\/|$)/,
      );
    }
    expect(text).not.toMatch(
      /(?:^|[\s(])\/(?:r|admin|diagnostico|brandkit|api)(?=[/\s)#?]|$)/m,
    );
  });
});
