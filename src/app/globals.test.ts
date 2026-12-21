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

describe("entrada ao rolar (PREV-07)", () => {
  it("sobe 16px e dura entre 0.6s e 0.9s", () => {
    const reveal = rule(".reveal");
    expect(reveal).toMatch(/transform:\s*translateY\(16px\);/);
    const durations = [...reveal.matchAll(/(\d+(?:\.\d+)?)s\s+var\(--ease-settle\)/g)].map((m) => Number(m[1]));
    expect(durations.length).toBeGreaterThan(0);
    for (const duration of durations) {
      expect(duration).toBeGreaterThanOrEqual(0.6);
      expect(duration).toBeLessThanOrEqual(0.9);
    }
    expect(rule(".reveal.is-visible")).toMatch(/opacity:\s*1;/);
  });
});

describe("opção selecionada do wizard (WIZ-02)", () => {
  it("linha com cantos de 0.75rem e, selecionada, borda de ação e fundo surface", () => {
    expect(rule(".rd-option")).toMatch(/border-radius:\s*0\.75rem;/);
    const selected = rule('.rd-option[data-selected="true"]');
    expect(selected).toMatch(/border-color:\s*var\(--action\);/);
    expect(selected).toMatch(/background:\s*var\(--color-bg-surface\);/);
  });
});

describe("lista dos campos de busca (SEL-01)", () => {
  it("é um painel flutuante de até 15rem, sem altura fixa", () => {
    const listbox = rule(".rd-listbox");
    expect(listbox).toMatch(/position:\s*absolute;/);
    expect(listbox).toMatch(/max-height:\s*15rem;/);
    expect(listbox).toMatch(/overflow-y:\s*auto;/);
    expect(listbox).not.toMatch(/(^|\s)height:/);
  });
});

describe("seta dos campos de busca (SEL-02)", () => {
  it("é a mesma imagem e posição da seta do select nativo", () => {
    const image = (block: string) => block.match(/background-image:\s*(url\("[^"]+"\))/)?.[1];
    const position = (block: string) => block.match(/background-position:\s*([^;]+);/)?.[1];
    const chevron = rule(".rd-input--chevron");
    const select = rule("select.rd-input");
    expect(image(chevron)).toBeDefined();
    expect(image(chevron)).toBe(image(select));
    expect(position(chevron)).toBe(position(select));
  });
});

describe("menu em pílula (NAV-01)", () => {
  it("é arredondado, com filete ink/12, fundo translúcido e desfoque", () => {
    const bar = rule(".rd-toolbar");
    expect(bar).toMatch(/border-radius:\s*9999px;/);
    expect(bar).toMatch(/border:\s*1px solid color-mix\(in srgb, var\(--ink\) 12%, transparent\);/);
    expect(bar).toMatch(/background:\s*color-mix\(in srgb, var\(--sheet\) 80%, transparent\);/);
    expect(bar).toMatch(/backdrop-filter:\s*blur\(/);
    expect(rule(".rd-toolbar-wrap")).toMatch(/position:\s*sticky;/);
  });
});

describe("contraste das pílulas de status (ADM-02)", () => {
  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }
  function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  const pills = [...css.matchAll(/\.(rd-pill--[a-z]+|status-pill--[a-z]+)\s*\{\s*background:\s*(#[0-9A-Fa-f]{6});\s*color:\s*(#[0-9A-Fa-f]{6});/g)];

  it("encontra as 10 pílulas (5 rd-pill, 5 status-pill) com cor literal", () => {
    expect(pills.map((m) => m[1]).sort()).toEqual(
      ["rd-pill--amber", "rd-pill--blue", "rd-pill--gray", "rd-pill--ok", "rd-pill--risk", "status-pill--amber", "status-pill--blue", "status-pill--gray", "status-pill--green", "status-pill--red"],
    );
  });

  it.each(pills.map((m) => [m[1], m[2], m[3]]))("%s tem contraste de pelo menos 4.5:1", (_name, bg, fg) => {
    expect(contrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("entrada do hero sem atrasar o LCP (CONT-21)", () => {
  it("o keyframe hero-rise não anima opacity", () => {
    const keyframe = css.match(/@keyframes\s+hero-rise\s*\{([\s\S]*?)\n  \}/);
    expect(keyframe).not.toBeNull();
    expect(keyframe![1]).not.toMatch(/opacity/);
    expect(keyframe![1]).toMatch(/translateY\(20px\)/);
  });
});

describe("contraste dos números do Como funciona (CONT-22)", () => {
  function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }
  function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  const stepNumber = css.match(/--step-number:\s*(#[0-9A-Fa-f]{6});/)?.[1];
  const cardBackground = css.match(/\.rd-card\s*\{[^}]*background:\s*(#[0-9A-Fa-f]{6});/)?.[1];

  it("define o token dos números e o fundo do cartão", () => {
    expect(stepNumber).toBeDefined();
    expect(cardBackground?.toUpperCase()).toBe("#FFFFFF");
  });

  it("mantém pelo menos 3:1 contra o fundo do cartão e da página", () => {
    expect(stepNumber).toBeDefined();
    expect(contrast(stepNumber!, cardBackground!)).toBeGreaterThanOrEqual(3);
    expect(contrast(stepNumber!, "#F8F7FC")).toBeGreaterThanOrEqual(3);
  });
});
