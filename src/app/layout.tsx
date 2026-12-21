import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { getSiteUrl } from "@/lib/seo/site-url";
import { alt as SHARE_IMAGE_ALT, size as SHARE_IMAGE_SIZE } from "./opengraph-image";
import { AnalyticsScript } from "@/components/analytics/AnalyticsScript";
import { LeadIdentity } from "@/components/analytics/LeadIdentity";

const poppins = Poppins({
  variable: "--nf-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--nf-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const SITE_TITLE = "Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados";
const SITE_DESCRIPTION =
  "Descubra em minutos o nível de maturidade de dados da sua empresa em 10 dimensões e veja onde estão seus maiores riscos e oportunidades.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  alternates: { canonical: "/" },
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Diagnos by Rhema Data",
    url: getSiteUrl(),
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: `${getSiteUrl()}/opengraph-image`,
        width: SHARE_IMAGE_SIZE.width,
        height: SHARE_IMAGE_SIZE.height,
        alt: SHARE_IMAGE_ALT,
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className={`${poppins.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-bg font-inter text-ink">
        {children}
        <AnalyticsScript />
        <LeadIdentity />
      </body>
    </html>
  );
}
