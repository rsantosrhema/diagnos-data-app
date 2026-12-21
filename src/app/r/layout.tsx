import type { Metadata } from "next";

// O token da URL dá acesso ao diagnóstico do lead: nenhuma página do portal pode ir para o índice.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
