import type { Metadata } from "next";

// Painel do gerente: nada aqui deve ir para o índice.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
