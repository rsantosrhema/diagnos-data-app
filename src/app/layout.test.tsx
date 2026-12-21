import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Poppins: () => ({ variable: "nf-poppins" }),
  Inter: () => ({ variable: "nf-inter" }),
}));

vi.mock("next/script", () => ({
  default: (props: Record<string, unknown>) =>
    React.createElement(
      "script",
      props as React.ScriptHTMLAttributes<HTMLScriptElement>,
    ),
}));

import RootLayout, { metadata } from "./layout";
import { getSiteUrl } from "@/lib/seo/site-url";

function renderLayout(): string {
  return renderToStaticMarkup(
    <RootLayout>
      <main>conteudo</main>
    </RootLayout>,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("layout raiz", () => {
  it("define o título do documento com o nome do produto (BRAND-03)", () => {
    expect(metadata.title).toBe("Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados");
  });

  it("ancora as URLs de metadata na origem pública do site (IDX-11)", () => {
    expect(metadata.metadataBase?.href).toBe(new URL(getSiteUrl()).href);
  });

  it("declara a landing como URL canônica (IDX-11)", () => {
    expect(metadata.alternates?.canonical).toBe("/");
  });

  it("declara Open Graph e Twitter card da landing com os valores exatos (CONT-13)", () => {
    expect(metadata.openGraph).toMatchObject({
      type: "website",
      locale: "pt_BR",
      siteName: "Diagnos by Rhema Data",
      url: getSiteUrl(),
      title: "Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados",
      description:
        "Descubra em minutos o nível de maturidade de dados da sua empresa em 10 dimensões e veja onde estão seus maiores riscos e oportunidades.",
    });
    expect(metadata.openGraph?.images).toEqual([
      {
        url: `${getSiteUrl()}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: "Diagnos by Rhema Data — Diagnóstico de maturidade de dados",
        type: "image/png",
      },
    ]);
    expect(metadata.twitter).toEqual({ card: "summary_large_image" });
  });

  it("carrega Poppins e Inter via next/font, sem <link> do Google Fonts (DS-02)", () => {
    const source = readFileSync(resolve(__dirname, "layout.tsx"), "utf8");
    expect(source).toMatch(/import \{ Inter, Poppins \} from "next\/font\/google";/);
    expect(source).not.toMatch(/fonts\.googleapis\.com/);
    expect(source).not.toMatch(/Plus Jakarta|Instrument Serif|JetBrains Mono/);
  });

  it("sem variáveis de analytics, não renderiza nada do Umami e preserva o body (ANL-02, ANL-36)", () => {
    vi.stubEnv("NEXT_PUBLIC_UMAMI_SCRIPT_URL", "");
    vi.stubEnv("NEXT_PUBLIC_UMAMI_WEBSITE_ID", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");

    const html = renderLayout();

    expect(html).toContain("<main>conteudo</main>");
    expect(html).toContain(
      '<body class="min-h-screen bg-bg font-inter text-ink">',
    );
    expect(html).not.toMatch(/umami/i);
    expect(html).not.toContain("data-website-id");
    expect(html).not.toContain("diagnosAnalyticsBeforeSend");
  });

  it("com variáveis válidas, monta guarda e tracker depois do conteúdo no body (ANL-01)", () => {
    vi.stubEnv(
      "NEXT_PUBLIC_UMAMI_SCRIPT_URL",
      "https://analytics.rhemadata.com/script.js",
    );
    vi.stubEnv(
      "NEXT_PUBLIC_UMAMI_WEBSITE_ID",
      "11111111-2222-4333-8444-555555555555",
    );
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://diagnosdata.rhemadata.com");

    const html = renderLayout();

    expect(html).toContain('id="diagnos-analytics-guard"');
    expect(html).toContain('src="https://analytics.rhemadata.com/script.js"');
    expect(html).toContain(
      'data-website-id="11111111-2222-4333-8444-555555555555"',
    );
    expect(html).toContain('data-domains="diagnosdata.rhemadata.com"');
    expect(html).toContain('data-before-send="diagnosAnalyticsBeforeSend"');
    expect(html.indexOf("<main>conteudo</main>")).toBeLessThan(
      html.indexOf('id="diagnos-analytics-guard"'),
    );
  });
});
