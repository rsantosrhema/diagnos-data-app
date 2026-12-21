import type { Metadata } from "next";
import { PageShell, Toolbar, SiteFooter } from "@/app/components/PageShell";

export const metadata: Metadata = {
  alternates: { canonical: "/creditos" },
  title: "Créditos e licenças",
  description: "Fontes de dados e ativos de terceiros usados pelo Diagnos Data.",
};

export default function CreditosPage() {
  return (
    <PageShell>
      <Toolbar />
      <section className="rd-container max-w-[760px] flex-1 py-16">
        <h1 className="rd-h text-3xl">Créditos e licenças</h1>
        <p className="mt-4 text-sm leading-relaxed text-ink/70">
          O Diagnos Data usa dados e ativos de terceiros para listar países, estados e
          cidades. As licenças e as fontes estão listadas abaixo.
        </p>

        <ul className="mt-8 space-y-8">
          <li>
            <h2 className="rd-h text-lg">IBGE</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              API de Localidades do Instituto Brasileiro de Geografia e Estatística
              (IBGE), usada para estados e municípios do Brasil.{" "}
              <a
                href="https://servicodados.ibge.gov.br/api/docs/localidades"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Documentação da API
              </a>
              .
            </p>
          </li>

          <li>
            <h2 className="rd-h text-lg">Countries States Cities Database (dr5hn)</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Base de estados e cidades de todo o mundo, consultada no servidor pelo
              projeto Countries States Cities Database. Licença{" "}
              <a
                href="https://opendatacommons.org/licenses/odbl/1-0/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                ODbL 1.0
              </a>
              . Código e dados no{" "}
              <a
                href="https://github.com/dr5hn/countries-states-cities-database"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                repositório do projeto
              </a>
              .
            </p>
          </li>

          <li>
            <h2 className="rd-h text-lg">flag-icons</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Bandeiras SVG em{" "}
              <code>public/flags/4x3</code>, de{" "}
              <a
                href="https://github.com/lipis/flag-icons"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                lipis/flag-icons
              </a>
              , licença MIT.
            </p>
          </li>
        </ul>
      </section>
      <SiteFooter />
    </PageShell>
  );
}
