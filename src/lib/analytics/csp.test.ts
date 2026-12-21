import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SCRIPT_URL_KEY = "NEXT_PUBLIC_UMAMI_SCRIPT_URL";
const originalScriptUrl = process.env[SCRIPT_URL_KEY];

const CURRENT_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co https://*.supabase.in; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests";

const UMAMI_ORIGIN = "https://analytics.rhemadata.com";

const CSP_WITH_UMAMI = `default-src 'self'; script-src 'self' 'unsafe-inline' ${UMAMI_ORIGIN}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://*.supabase.co https://*.supabase.in ${UMAMI_ORIGIN}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`;

type CspHeader = { key: string; value: string };

async function readCsp(): Promise<string> {
  vi.resetModules();
  const mod = await import("../../../next.config.mjs");
  const rules: Array<{ source: string; headers: CspHeader[] }> =
    await mod.default.headers();
  const rule = rules.find((entry) => entry.source === "/:path*");
  const header = rule?.headers.find(
    (entry) => entry.key === "Content-Security-Policy-Report-Only",
  );
  if (!header) throw new Error("header Content-Security-Policy-Report-Only ausente");
  return header.value;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  delete process.env[SCRIPT_URL_KEY];
});

afterEach(() => {
  vi.unstubAllEnvs();
  if (originalScriptUrl === undefined) {
    delete process.env[SCRIPT_URL_KEY];
  } else {
    process.env[SCRIPT_URL_KEY] = originalScriptUrl;
  }
});

describe("CSP com origem do Umami", () => {
  it("sem NEXT_PUBLIC_UMAMI_SCRIPT_URL mantém a CSP idêntica à atual", async () => {
    expect(await readCsp()).toBe(CURRENT_CSP);
  });

  it("com a variável definida adiciona a origem em script-src e connect-src", async () => {
    process.env[SCRIPT_URL_KEY] =
      "https://analytics.rhemadata.com/script.js";

    expect(await readCsp()).toBe(CSP_WITH_UMAMI);
  });

  it("extrai só a origem quando a URL do script tem caminho e query", async () => {
    process.env[SCRIPT_URL_KEY] =
      "https://analytics.rhemadata.com/custom/tracker.js?versao=1";

    expect(await readCsp()).toBe(CSP_WITH_UMAMI);
  });

  it("com a variável inválida ou vazia mantém a CSP idêntica à atual", async () => {
    for (const invalid of ["", "não-é-url", "://sem-protocolo", "ftp://analytics.rhemadata.com/script.js"]) {
      process.env[SCRIPT_URL_KEY] = invalid;
      expect(await readCsp()).toBe(CURRENT_CSP);
    }
  });
});
