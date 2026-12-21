import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "./robots";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("robots.txt", () => {
  it("tem um único grupo * que libera o site, bloqueia /api/ e aponta o sitemap (IDX-06)", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://staging.exemplo.com/");
    expect(robots()).toEqual({
      rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
      sitemap: "https://staging.exemplo.com/sitemap.xml",
    });
  });

  it("usa o domínio de produção sem NEXT_PUBLIC_APP_URL (IDX-10)", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    expect(robots().sitemap).toBe("https://diagnosdata.rhemadata.com/sitemap.xml");
  });

  it("não bloqueia as páginas que saem do índice por noindex (IDX-07)", () => {
    const disallowed = [robots().rules].flat().flatMap((rule) => [rule.disallow ?? []].flat());
    for (const path of ["/r", "/admin", "/brandkit", "/diagnostico"]) {
      expect(disallowed.some((d) => path.startsWith(d.replace(/\/$/, "")))).toBe(false);
    }
  });
});
