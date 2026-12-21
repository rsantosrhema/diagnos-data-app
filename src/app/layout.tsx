import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { getSiteUrl } from "@/lib/seo/site-url";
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

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  alternates: { canonical: "/" },
  title: "Diagnos by Rhema Data — Diagnóstico de Maturidade de Dados",
  description:
    "Descubra em minutos o nível de maturidade de dados da sua empresa em 10 dimensões e veja onde estão seus maiores riscos e oportunidades.",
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
