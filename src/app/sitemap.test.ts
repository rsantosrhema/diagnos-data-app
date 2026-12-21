import { afterEach, describe, expect, it, vi } from "vitest";
import sitemap from "./sitemap";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sitemap.xml", () => {
  it("lista exatamente a landing, /metodologia, /creditos e /privacidade na origem do env (IDX-08, IDX-09, CONT-11)", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://staging.exemplo.com");
    expect(sitemap()).toEqual([
      { url: "https://staging.exemplo.com/" },
      { url: "https://staging.exemplo.com/metodologia" },
      { url: "https://staging.exemplo.com/creditos" },
      { url: "https://staging.exemplo.com/privacidade" },
    ]);
  });

  it("usa o domínio de produção quando a variável é inválida (IDX-10)", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "ftp://exemplo.com");
    expect(sitemap().map((entry) => entry.url)).toEqual([
      "https://diagnosdata.rhemadata.com/",
      "https://diagnosdata.rhemadata.com/metodologia",
      "https://diagnosdata.rhemadata.com/creditos",
      "https://diagnosdata.rhemadata.com/privacidade",
    ]);
  });
});
