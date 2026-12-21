import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { getSiteUrl } from "@/lib/seo/site-url";
import { buildLlmsTxt } from "@/lib/seo/llms-txt";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/llms.txt", () => {
  it("responde 200 em texto plano com o Markdown e as URLs públicas (CONT-18, CONT-19, CONT-20)", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://staging.exemplo.com");

    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");

    const body = await response.text();
    expect(body).toBe(buildLlmsTxt(getSiteUrl()));
    expect(body.startsWith("# Diagnos by Rhema Data\n")).toBe(true);
    expect(body).toContain("https://staging.exemplo.com/");
    expect(body).toContain("https://staging.exemplo.com/metodologia");
    expect(body).toContain("https://staging.exemplo.com/privacidade");
    expect(body).toContain("https://rhemadata.com");
    for (const path of ["/r", "/admin", "/diagnostico", "/brandkit", "/api"]) {
      expect(body).not.toContain(`https://staging.exemplo.com${path}`);
    }
  });
});
