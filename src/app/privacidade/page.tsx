import type { Metadata } from "next";
import { PageShell, Toolbar, SiteFooter } from "@/app/components/PageShell";
import {
  PRIVACY_CONTACT_EMAIL,
  RETENTION_ANONYMOUS_MONTHS,
  RETENTION_IDENTIFIED_MONTHS,
} from "@/lib/privacy/copy";

export const metadata: Metadata = {
  alternates: { canonical: "/privacidade" },
  title: "Privacidade e uso de dados",
  description: "O que o Diagnos Data mede, para quê, por quanto tempo e como exercer seus direitos.",
};

export default function PrivacidadePage() {
  return (
    <PageShell>
      <Toolbar />
      <section className="rd-container max-w-[760px] flex-1 py-16">
        <h1 className="rd-h text-3xl">Privacidade e uso de dados</h1>
        <p className="mt-4 text-sm leading-relaxed text-ink/70">
          Esta página explica como o Diagnos Data mede o uso do site e dos dados que você
          compartilha com a Rhema Data.
        </p>

        <div className="mt-8 space-y-8">
          <section>
            <h2 className="rd-h text-lg">O que medimos</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Medimos a navegação por página e o avanço nas etapas do diagnóstico — cadastro,
              perfil, dimensões, pergunta comercial, consentimento e envio. Não usamos cookies nem
              identificadores persistentes no seu dispositivo.
            </p>
          </section>

          <section>
            <h2 className="rd-h text-lg">Finalidade</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Usamos essa medição para entender em que etapa os visitantes abandonam o
              diagnóstico e melhorar o formulário e a experiência do diagnóstico.
            </p>
          </section>

          <section>
            <h2 className="rd-h text-lg">Ferramenta e identificador</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              A medição usa o Umami, uma ferramenta de análise de uso hospedada pela própria
              Rhema Data. Nenhum dado é enviado a terceiros de publicidade. O identificador é um
              código aleatório gerado no cadastro, sem relação com os seus dados pessoais: nome,
              e-mail, empresa, cargo, telefone, site, CNPJ, frase do negócio e respostas do
              questionário não são enviados à ferramenta de medição.
            </p>
          </section>

          <section>
            <h2 className="rd-h text-lg">Por quanto tempo guardamos</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              O código aleatório fica associado aos eventos de navegação por{" "}
              {RETENTION_IDENTIFIED_MONTHS} meses. Depois desse prazo, a associação é removida e
              os eventos passam a ser anônimos. Os dados anônimos são guardados por{" "}
              {RETENTION_ANONYMOUS_MONTHS} meses e depois apagados.
            </p>
          </section>

          <section>
            <h2 className="rd-h text-lg">Seus direitos</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              Como titular de dados, conforme a Lei Geral de Proteção de Dados (LGPD), você pode
              solicitar acesso, correção, exclusão ou oposição ao tratamento dos seus dados. Para
              exercer qualquer um desses direitos, escreva para{" "}
              <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className="underline">
                {PRIVACY_CONTACT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </section>
      <SiteFooter />
    </PageShell>
  );
}
