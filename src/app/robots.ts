import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo/site-url";

// Páginas internas e /r saem do índice por noindex, não por Disallow (AD-041).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
