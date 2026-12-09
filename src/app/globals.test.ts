import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "globals.css"), "utf8");

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`regra ${selector} não encontrada`);
  return match[1];
}

function rulesMatching(selectorPart: string): string {
  const escaped = selectorPart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = css.match(new RegExp(`[^{}]*${escaped}[^{}]*\\{[^}]*\\}`, "g"));
  return (matches ?? []).join("\n");
}

describe("tokens da Rhema (DS-01)", () => {
  it.each([
    ["--color-bg", "#F8F7FC"],
    ["--color-bg-surface", "#F0ECF7"],
    ["--color-bg-elevated", "#E7DEF2"],
    ["--color-fg", "#333333"],
    ["--color-primary", "#4A2C7D"],
    ["--color-primary-deep", "#3B1F6B"],
    ["--color-secondary-deep", "#0F766E"],
  ])("define %s = %s", (token, value) => {
    expect(css).toMatch(new RegExp(`${token}:\\s*${value};`));
  });

  it.each(["--ink", "--heading", "--accent", "--action", "--on-action"])(
    "define o papel de cor %s",
    (role) => {
      expect(css).toMatch(new RegExp(`\\n\\s*${role}:\\s*[^;]+;`));
    },
  );
});

describe("botão primário (DS-04)", () => {
  const btn = rule(".rd-btn");

  it("tem cantos de 0.75rem, Poppins 600 e fundo de ação", () => {
    expect(btn).toMatch(/border-radius:\s*0\.75rem;/);
    expect(btn).toMatch(/font-family:\s*var\(--font-poppins\);/);
    expect(btn).toMatch(/font-weight:\s*600;/);
    expect(btn).toMatch(/background:\s*var\(--action\);/);
  });

  it("não tem sombra em nenhum estado", () => {
    expect(rulesMatching(".rd-btn")).not.toMatch(/box-shadow/);
  });
});

describe("cartões (DS-05)", () => {
  it("usam filete de 1px em ink a 15% e nenhuma sombra", () => {
    const card = rule(".rd-card");
    expect(card).toMatch(/border:\s*1px solid var\(--hairline\);/);
    expect(css).toMatch(/--hairline:\s*color-mix\(in srgb, var\(--ink\) 15%, transparent\);/);
    expect(rulesMatching(".rd-card")).not.toMatch(/box-shadow/);
  });
});

describe("títulos (DS-07)", () => {
  it("h1–h4 em Poppins com -0.032em", () => {
    const headings = css.match(/h1,\s*h2,\s*h3,\s*h4\s*\{([^}]*)\}/);
    expect(headings).not.toBeNull();
    expect(headings![1]).toMatch(/font-family:\s*var\(--font-poppins\);/);
    expect(headings![1]).toMatch(/letter-spacing:\s*-0\.032em;/);
  });
});

describe("foco (DS-08)", () => {
  it("contorno de 2px em accent com afastamento de 3px", () => {
    const focus = rule(":focus-visible");
    expect(focus).toMatch(/outline:\s*2px solid var\(--accent\);/);
    expect(focus).toMatch(/outline-offset:\s*3px;/);
  });
});
