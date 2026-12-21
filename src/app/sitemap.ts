import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo/site-url";

const PUBLIC_PATHS = ["/", "/metodologia", "/creditos", "/privacidade"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getSiteUrl();
  return PUBLIC_PATHS.map((path) => ({ url: `${origin}${path}` }));
}
