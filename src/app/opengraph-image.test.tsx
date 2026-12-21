import { describe, expect, it } from "vitest";
import OpengraphImage, { alt, contentType, size } from "./opengraph-image";

describe("imagem de compartilhamento", () => {
  it("declara as dimensões 1200×630, o tipo PNG e o texto alternativo (CONT-14)", () => {
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(contentType).toBe("image/png");
    expect(alt).toContain("Diagnos");
    expect(alt).toContain("Diagnóstico de maturidade de dados");
  });

  it("gera um PNG 1200×630 na chamada da rota", async () => {
    const response = OpengraphImage();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/png");

    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(16)).toBe(1200);
    expect(view.getUint32(20)).toBe(630);
  });
});
