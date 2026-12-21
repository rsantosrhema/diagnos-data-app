import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../../../next.config.mjs";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

async function rules(): Promise<HeaderRule[]> {
  return (await nextConfig.headers()) as HeaderRule[];
}

function headerValue(rule: HeaderRule | undefined, key: string): string | undefined {
  return rule?.headers.find((h) => h.key === key)?.value;
}

describe("cabeçalho X-Robots-Tag do portal /r", () => {
  it("envia X-Robots-Tag: noindex, nofollow para /r/:path* (NOIDX-02)", async () => {
    const portal = (await rules()).find((r) => r.source === "/r/:path*");
    expect(headerValue(portal, "X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("mantém os cabeçalhos de segurança na regra geral que também cobre /r (NOIDX-03)", async () => {
    const all = (await rules()).find((r) => r.source === "/:path*");
    expect(all?.headers.map((h) => h.key).sort()).toEqual([
      "Content-Security-Policy-Report-Only",
      "Permissions-Policy",
      "Referrer-Policy",
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "X-Frame-Options",
    ]);
    expect(headerValue(all, "X-Frame-Options")).toBe("DENY");
    expect(headerValue(all, "Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
  });

  it("a regra de /r só acrescenta X-Robots-Tag e não sobrescreve cabeçalhos de segurança (NOIDX-03)", async () => {
    const portal = (await rules()).find((r) => r.source === "/r/:path*");
    expect(portal?.headers.map((h) => h.key)).toEqual(["X-Robots-Tag"]);
  });

  it.each(["/", "/creditos"])("não aplica X-Robots-Tag em %s (NOIDX-04)", async (pathname) => {
    const matching = (await rules()).filter((r) => getPathMatch(r.source)(pathname) !== false);
    expect(matching.map((r) => headerValue(r, "X-Robots-Tag")).filter(Boolean)).toEqual([]);
  });
});
