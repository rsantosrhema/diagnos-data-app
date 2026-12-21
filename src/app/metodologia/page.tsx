import type { Metadata } from "next";
import { PageShell, Toolbar, SiteFooter } from "@/app/components/PageShell";
import { getPublicMethodology } from "@/lib/seo/methodology-content";
import { getSiteUrl } from "@/lib/seo/site-url";

const METODOLOGIA_TITLE = "Metodologia do Diagnóstico de Maturidade de Dados";
const METODOLOGIA_DESCRIPTION =
  "As dimensões do DAMA-DMBOK2 avaliadas pelo Diagnos, a escala de níveis, as faixas de maturidade e a nota metodológica do índice.";

export const metadata: Metadata = {
  title: METODOLOGIA_TITLE,
  description: METODOLOGIA_DESCRIPTION,
  alternates: { canonical: "/metodologia" },
  openGraph: {
    title: METODOLOGIA_TITLE,
    description: METODOLOGIA_DESCRIPTION,
    url: `${getSiteUrl()}/metodologia`,
  },
};

export default function MetodologiaPage() {
  const { dimensions, levels, bands, reference, disclaimer } = getPublicMethodology();

  return (
    <PageShell>
      <Toolbar />
      <div className="rd-container max-w-[860px] flex-1 py-16">
        <h1 className="rd-h text-3xl">Metodologia do Diagnóstico de Maturidade de Dados</h1>
        <p className="mt-4 text-sm leading-relaxed text-ink/70">
          O Diagnos avalia a maturidade de dados da sua empresa em {dimensions.length} dimensões,
          cada uma ligada a uma área de conhecimento do DAMA-DMBOK2, e classifica o resultado em
          uma de cinco faixas.
        </p>

        <section aria-labelledby="metodologia-dimensoes" className="mt-12">
          <h2 id="metodologia-dimensoes" className="rd-h text-xl">
            Dimensões
          </h2>
          <ol className="mt-6 space-y-4">
            {dimensions.map((dimension) => (
              <li key={dimension.id} className="rd-card p-5">
                <h3 className="rd-h text-[17px]">{dimension.nome}</h3>
                <p className="mt-1 text-xs text-ink/70">{dimension.areaDmbok}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="metodologia-niveis" className="mt-12">
          <h2 id="metodologia-niveis" className="rd-h text-xl">
            Escala de níveis
          </h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-5">
            {levels.map((level) => (
              <li key={level.nivel} className="rd-card p-4">
                <p className="font-poppins text-xl font-semibold text-heading">{level.nivel}</p>
                <p className="mt-1 text-sm text-ink/80">{level.rotulo}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="metodologia-faixas" className="mt-12">
          <h2 id="metodologia-faixas" className="rd-h text-xl">
            Faixas de maturidade
          </h2>
          <ul className="mt-6 space-y-4">
            {bands.map((band) => (
              <li key={band.rotulo} className="rd-card p-5">
                <h3 className="rd-h text-[17px]">{band.rotulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/80">{band.descricao}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="metodologia-referencia" className="mt-12">
          <h2 id="metodologia-referencia" className="rd-h text-xl">
            Referência metodológica
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">{reference}</p>
          <p className="mt-4 text-sm leading-relaxed text-ink/80">{disclaimer}</p>
        </section>
      </div>
      <SiteFooter />
    </PageShell>
  );
}
