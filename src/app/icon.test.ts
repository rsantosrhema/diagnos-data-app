import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ICON = resolve(__dirname, "icon.svg");

describe("favicon", () => {
  it("existe como src/app/icon.svg, que o Next publica como <link rel=\"icon\"> (IDX-14)", () => {
    expect(existsSync(ICON)).toBe(true);
  });

  it("é um SVG com as cinco barras do símbolo Diagnos (IDX-14)", () => {
    const svg = readFileSync(ICON, "utf8");
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg.match(/<rect /g)).toHaveLength(5);
  });
});
