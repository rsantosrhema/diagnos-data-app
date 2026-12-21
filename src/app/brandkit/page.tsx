import type { Metadata } from "next";
import { PageShell, Toolbar, SiteFooter } from "@/app/components/PageShell";
import { DiagnosLogo } from "@/app/components/DiagnosLogo";
import { VoiceMark } from "@/components/motion/VoiceMark";

// Referência interna de marca: não é página de entrada para buscadores.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

const COLOR_TOKENS = [
  { token: "--color-bg", hex: "#F8F7FC", role: "Fundo da página" },
  { token: "--color-bg-surface", hex: "#F0ECF7", role: "Superfície de apoio" },
  { token: "--color-bg-elevated", hex: "#E7DEF2", role: "Superfície elevada" },
  { token: "--color-fg", hex: "#333333", role: "Texto (ink)" },
  { token: "--color-primary", hex: "#4A2C7D", role: "Ação (botões e ícones)" },
  { token: "--color-primary-deep", hex: "#3B1F6B", role: "Títulos (heading)" },
  { token: "--color-secondary-deep", hex: "#0F766E", role: "Acento (links)" },
] as const;

const ROLE_TOKENS = ["--ink", "--heading", "--accent", "--action", "--on-action"] as const;

export default function BrandKitPage() {
  return (
    <PageShell>
      <Toolbar />

      <section className="rd-container max-w-[960px] flex-1 py-16">
        <p className="rd-eyebrow">Guia de marca</p>
        <h1 className="rd-h mt-3 text-4xl leading-tight md:text-5xl">Brandkit</h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink/70">
          A identidade Diagnos by Rhema Data em um só lugar: logo, tokens de cor,
          tipografia e componentes. Toda a aplicação usa apenas estes elementos.
        </p>

        <section className="mt-12">
          <h2 className="rd-h text-2xl">Logotipo</h2>
          <p className="mt-2 text-sm text-ink/70">
            Cinco barras crescentes, os níveis 1 a 5 de maturidade, no degradê da
            onda da Rhema.
          </p>
          <div className="rd-card mt-6 flex min-h-[180px] items-center justify-center p-10">
            <DiagnosLogo size="lg" />
          </div>
        </section>

        <section className="mt-12">
          <h2 className="rd-h text-2xl">Tokens de cor</h2>
          <p className="mt-2 text-sm text-ink/70">
            As sete cores do design system. Papéis de tom resolvem o uso em cada seção.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {COLOR_TOKENS.map((color) => (
              <li key={color.token} className="rd-card overflow-hidden">
                <div
                  className="h-20 border-b border-ink/15"
                  style={{ backgroundColor: color.hex }}
                  aria-hidden="true"
                />
                <div className="p-4">
                  <p className="font-poppins text-sm font-semibold tracking-[-0.032em] text-heading">
                    {color.token}
                  </p>
                  <p className="mt-1 font-inter text-xs tabular-nums text-ink/70">{color.hex}</p>
                  <p className="mt-1 font-inter text-xs text-ink/70">{color.role}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {ROLE_TOKENS.map((role) => (
              <span key={role} className="token-chip">
                {role}
              </span>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="rd-h text-2xl">Tipografia</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="rd-card p-8">
              <p className="rd-eyebrow">Títulos</p>
              <p className="mt-2 font-poppins text-3xl font-semibold tracking-[-0.032em] text-heading">
                Poppins
              </p>
              <p className="mt-2 font-poppins text-lg font-semibold tracking-[-0.032em] text-heading">
                Poppins 600 em títulos, com letter-spacing -0.032em
              </p>
              <p className="mt-1 font-poppins text-sm font-medium text-ink/70">
                Poppins 500 em destaques e rótulos de ação
              </p>
            </div>
            <div className="rd-card p-8">
              <p className="rd-eyebrow">Corpo</p>
              <p className="mt-2 font-inter text-2xl font-medium text-heading">Inter</p>
              <p className="mt-2 font-inter text-sm text-ink">
                Inter 400 em parágrafos e conteúdo corrido.
              </p>
              <p className="mt-1 font-inter text-sm font-medium text-ink/70">
                Inter 500 em rótulos, botões e navegação
              </p>
            </div>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="rd-h text-2xl">Botões</h2>
          <div className="rd-card mt-6 flex flex-wrap items-center gap-4 p-8">
            <button type="button" className="rd-btn">
              Ação principal
            </button>
            <button type="button" className="rd-btn-ghost">
              Ação secundária
            </button>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="rd-h text-2xl">Onda e marca de voz</h2>
          <div className="rd-card mt-6 flex flex-wrap items-center gap-8 p-8">
            <p className="font-poppins text-3xl font-semibold tracking-[-0.032em] md:text-4xl">
              dados <span className="wave-text">já falam</span>
            </p>
            <VoiceMark className="h-8" />
          </div>
        </section>
      </section>

      <SiteFooter />
    </PageShell>
  );
}
