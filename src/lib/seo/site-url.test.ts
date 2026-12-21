import { describe, expect, it } from "vitest";
import { getSiteUrl } from "./site-url";

const FALLBACK = "https://diagnosdata.rhemadata.com";

describe("getSiteUrl", () => {
  it("usa NEXT_PUBLIC_APP_URL quando é uma URL https válida (IDX-09)", () => {
    expect(getSiteUrl({ NEXT_PUBLIC_APP_URL: "https://staging.exemplo.com" })).toBe(
      "https://staging.exemplo.com",
    );
  });

  it("remove a barra final da origem (IDX-09)", () => {
    expect(getSiteUrl({ NEXT_PUBLIC_APP_URL: "http://localhost:3000/" })).toBe(
      "http://localhost:3000",
    );
  });

  it("cai no domínio de produção quando a variável está ausente (IDX-10)", () => {
    expect(getSiteUrl({})).toBe(FALLBACK);
  });

  it("cai no domínio de produção quando a variável está vazia (IDX-10)", () => {
    expect(getSiteUrl({ NEXT_PUBLIC_APP_URL: "   " })).toBe(FALLBACK);
  });

  it("cai no domínio de produção quando o protocolo não é http(s) (IDX-10)", () => {
    expect(getSiteUrl({ NEXT_PUBLIC_APP_URL: "ftp://exemplo.com" })).toBe(FALLBACK);
  });
});
