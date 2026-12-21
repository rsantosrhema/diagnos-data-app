import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../../next.config.mjs";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

async function robotsTagFor(pathname: string): Promise<string[]> {
  const rules = (await nextConfig.headers()) as HeaderRule[];
  return rules
    .filter((rule) => getPathMatch(rule.source)(pathname) !== false)
    .flatMap((rule) => rule.headers.filter((h) => h.key === "X-Robots-Tag").map((h) => h.value));
}

describe("X-Robots-Tag das rotas internas", () => {
  it.each(["/admin", "/admin/leads/123/perfil", "/diagnostico", "/brandkit", "/api/leads", "/api/admin/analysis"])(
    "envia noindex, nofollow em %s (IDX-04)",
    async (pathname) => {
      expect(await robotsTagFor(pathname)).toEqual(["noindex, nofollow"]);
    },
  );

  it("aplica X-Robots-Tag só ao portal, às páginas internas e à API (IDX-04, NOIDX-02)", async () => {
    const rules = (await nextConfig.headers()) as HeaderRule[];
    const sources = rules.filter((r) => r.headers.some((h) => h.key === "X-Robots-Tag")).map((r) => r.source);
    expect(sources.sort()).toEqual(["/admin/:path*", "/api/:path*", "/brandkit", "/diagnostico", "/r/:path*"]);
  });

  it.each(["/", "/creditos", "/privacidade"])("não envia X-Robots-Tag em %s (IDX-05)", async (pathname) => {
    expect(await robotsTagFor(pathname)).toEqual([]);
  });
});
