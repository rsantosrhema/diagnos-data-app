import type { Metadata } from "next";

// Questionário do lead: a página pública indexável é a landing.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function DiagnosticoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
