/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV !== "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

function resolveUmamiOrigin() {
  const raw = process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL;
  if (typeof raw !== "string" || raw.trim() === "") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

const umamiOrigin = resolveUmamiOrigin();
const umamiOriginSuffix = umamiOrigin ? ` ${umamiOrigin}` : "";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${umamiOriginSuffix}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' https://*.supabase.co https://*.supabase.in${umamiOriginSuffix}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // As skills são lidas em runtime via process.cwd(); o tracing do Next não
  // segue esses caminhos dinâmicos e sem isto a imagem standalone perde docs/.
  experimental: {
    // O pacote lê os datasets do disco em runtime; empacotado pelo webpack ele
    // devolve listas vazias para países fora do BR (US/AR).
    serverComponentsExternalPackages: ["@countrystatecity/countries"],
    outputFileTracingIncludes: {
      "/api/analysis-worker": ["./docs/agents/**/*"],
      // O dataset de localidades é lido do disco pelo pacote; sem isto o
      // build standalone perde os arquivos de `dist/data`.
      "/api/localidades": [
        "./node_modules/@countrystatecity/countries/dist/data/**/*",
        "./node_modules/@countrystatecity/countries/NOTICE*",
      ],
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...securityHeaders,
          {
            key: "Content-Security-Policy-Report-Only",
            value: cspDirectives,
          },
        ],
      },
      {
        // O token do portal dá acesso ao diagnóstico do lead; vale também para token inválido.
        source: "/r/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      // Páginas internas e API ficam fora do índice; robots.txt não as bloqueia (AD-041).
      ...["/admin/:path*", "/diagnostico", "/brandkit", "/api/:path*"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
    ];
  },
};

export default nextConfig;
