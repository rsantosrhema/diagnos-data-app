import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Poppins: () => ({ variable: "nf-poppins" }),
  Inter: () => ({ variable: "nf-inter" }),
}));

import { metadata } from "./layout";

describe("layout raiz", () => {
  it("define o título do documento com o nome do produto (BRAND-03)", () => {
    expect(metadata.title).toBe("Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados");
  });

  it("carrega Poppins e Inter via next/font, sem <link> do Google Fonts (DS-02)", () => {
    const source = readFileSync(resolve(__dirname, "layout.tsx"), "utf8");
    expect(source).toMatch(/import \{ Inter, Poppins \} from "next\/font\/google";/);
    expect(source).not.toMatch(/fonts\.googleapis\.com/);
    expect(source).not.toMatch(/Plus Jakarta|Instrument Serif|JetBrains Mono/);
  });
});
