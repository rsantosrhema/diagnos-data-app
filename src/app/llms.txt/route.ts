import { getSiteUrl } from "@/lib/seo/site-url";
import { buildLlmsTxt } from "@/lib/seo/llms-txt";

export const dynamic = "force-static";

export function GET(): Response {
  return new Response(buildLlmsTxt(getSiteUrl()), {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
