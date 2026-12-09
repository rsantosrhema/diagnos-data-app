"use client";

import { useEffect, useState, type ReactNode } from "react";
import { DiagnosLogo } from "@/app/components/DiagnosLogo";
import { Reveal } from "@/components/motion/Reveal";
import { VoiceMark } from "@/components/motion/VoiceMark";
import { AnswersTable } from "@/components/portal/AnswersTable";
import { CompetitorsGrid } from "@/components/portal/CompetitorsGrid";
import { InsightsBoard } from "@/components/portal/InsightsBoard";
import { KpiStrip } from "@/components/portal/KpiStrip";
import { MaturityBars } from "@/components/portal/MaturityBars";
import { RadarSpider } from "@/components/portal/RadarSpider";
import { StageHero } from "@/components/portal/StageHero";
import { REPORT_PREVIEW } from "@/lib/report-preview/fixture";
import { ExampleTag } from "./ExampleTag";

// Mesma ordem do relatório que o cliente recebe em /r/[token]
export const PREVIEW_SECTIONS = [
  {
    id: "relatorio-indicadores",
    title: "Indicadores e estágio",
    meaning:
      "O relatório abre com a leitura executiva: quantas dimensões estão em risco, qual é a maior lacuna e em que estágio de maturidade a empresa está. É o resumo que a diretoria lê primeiro.",
  },
  {
    id: "relatorio-maturidade",
    title: "Maturidade por dimensão",
    meaning:
      "Cada uma das 10 dimensões do DAMA-DMBOK recebe um nível de 1 a 5. O radar mostra o equilíbrio entre elas; as barras apontam o maior risco, a dimensão que mais ameaça as decisões de hoje.",
  },
  {
    id: "relatorio-respostas",
    title: "Respostas por dimensão",
    meaning:
      "Cada nível vem com a resposta que o sustenta. Fica claro o que a empresa faz hoje em cada dimensão, sem nota solta: é o ponto de partida concreto para qualquer plano.",
  },
  {
    id: "relatorio-concorrentes",
    title: "Concorrentes e referências do setor",
    meaning:
      "Concorrentes diretos da sua região e do seu modelo de negócio, e as referências do setor, com o que cada um já faz com dados. Mostra onde eles abriram vantagem e onde ainda há espaço.",
  },
  {
    id: "relatorio-insights",
    title: "Insights de melhoria priorizados",
    meaning:
      "As recomendações chegam ordenadas por prioridade e ligadas às dimensões que resolvem. Você sabe o que atacar primeiro, o que pode esperar e por quê, sem precisar de um projeto longo para começar.",
  },
] as const;

function ReportSheet({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-ink/15 bg-bg-surface p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 sm:mb-4">
        <div className="flex min-w-0 items-center gap-3">
          <DiagnosLogo size="sm" />
          <span className="hidden truncate font-inter text-xs text-ink/70 sm:inline">
            Relatório de maturidade · {REPORT_PREVIEW.empresa}
          </span>
        </div>
        <ExampleTag />
      </div>
      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white p-4 sm:p-6">{children}</div>
    </div>
  );
}

function sectionVisual(index: number): ReactNode {
  const data = REPORT_PREVIEW;
  switch (index) {
    case 0:
      return (
        <div className="flex flex-col gap-6">
          {data.risk && <KpiStrip dimensions={data.dimensions} risk={data.risk} imbalance={data.imbalance} />}
          <StageHero stage={data.stage} score={data.score} />
        </div>
      );
    case 1:
      return (
        <div className="flex flex-col gap-6">
          <div className="rd-card p-6">
            <h4 className="mb-4 rd-h text-base">Radar de maturidade</h4>
            <div className="mx-auto w-full max-w-[420px]">
              <RadarSpider dimensions={data.dimensions} />
            </div>
          </div>
          <div className="rd-card p-6">
            <h4 className="mb-2 rd-h text-base">Barras de maturidade</h4>
            <MaturityBars dimensions={data.dimensions} riskId={data.risk?.id ?? ""} />
          </div>
        </div>
      );
    case 2:
      return (
        <div className="max-h-[30rem] overflow-y-hidden overflow-x-auto [mask-image:linear-gradient(to_bottom,black_75%,transparent)]">
          <AnswersTable dimensions={data.dimensions} />
        </div>
      );
    case 3:
      return (
        <CompetitorsGrid
          diretos={data.analysis?.contexto_concorrentes ?? []}
          referencias={data.analysis?.referencias_mercado ?? []}
        />
      );
    default:
      return data.insights ? <InsightsBoard insights={data.insights} /> : null;
  }
}

function useActiveSection(): number {
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const nodes = PREVIEW_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (node): node is HTMLElement => node !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(PREVIEW_SECTIONS.findIndex((s) => s.id === entry.target.id));
        }
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
  return active;
}

function focusLeadForm() {
  const field = document.getElementById("name");
  if (!field) return;
  field.scrollIntoView?.({ behavior: "smooth", block: "center" });
  field.focus({ preventScroll: true });
}

export function ReportPreview() {
  const active = useActiveSection();

  return (
    <section id="relatorio" aria-labelledby="relatorio-titulo" className="section-y">
      <div className="rd-container">
        <div className="max-w-3xl">
          <h2 id="relatorio-titulo" className="text-[2.25rem] leading-[1.05] text-heading sm:text-5xl">
            O que você recebe
          </h2>
          <p className="mt-5 max-w-[56ch] font-poppins text-lg leading-snug tracking-[-0.032em] text-ink/80">
            Um relatório executivo que mostra onde os dados da sua empresa já sustentam decisões e onde elas
            ainda são apostas. Ele chega em cinco seções, nesta ordem.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-14">
          <nav aria-label="Seções do relatório" className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-32">
              <p className="font-poppins text-sm font-medium tracking-[-0.032em] text-ink/70">Sumário do relatório</p>
              <ol className="mt-4 border-l border-ink/15">
                {PREVIEW_SECTIONS.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      aria-current={active === index ? "true" : undefined}
                      className={`-ml-px flex gap-3 border-l-2 py-2.5 pl-4 font-poppins text-[0.9375rem] tracking-[-0.032em] transition-colors ${
                        active === index
                          ? "border-action font-semibold text-heading"
                          : "border-transparent text-ink/70 hover:text-heading"
                      }`}
                    >
                      <span className="tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                      {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="flex min-w-0 flex-col lg:col-span-9">
            {PREVIEW_SECTIONS.map((section, index) => (
              <Reveal
                key={section.id}
                as="section"
                className={`scroll-mt-32 ${index > 0 ? "mt-16 border-t border-ink/15 pt-12 lg:mt-20 lg:pt-16" : ""}`}
              >
                <div id={section.id} aria-labelledby={`${section.id}-titulo`} className="scroll-mt-32">
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[auto_minmax(0,1fr)] md:gap-8">
                    <p className="font-poppins text-5xl font-semibold leading-none tracking-[-0.032em] text-[color:var(--voice-tip)]">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <div>
                      <h3 id={`${section.id}-titulo`} className="text-[1.75rem] leading-[1.15] text-heading">
                        {section.title}
                      </h3>
                      <p className="mt-4 font-poppins text-sm font-medium tracking-[-0.032em] text-accent">
                        O que isso significa
                      </p>
                      <p className="mt-1.5 max-w-[62ch] text-base leading-relaxed text-ink/80">{section.meaning}</p>
                    </div>
                  </div>
                  <div className="mt-8">
                    <ReportSheet>{sectionVisual(index)}</ReportSheet>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>

        <Reveal
          as="div"
          className="mt-24 flex flex-col items-start gap-6 border-t border-ink/15 pt-12 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-4">
            <VoiceMark className="h-8" />
            <p className="max-w-[40ch] font-poppins text-xl font-semibold leading-snug tracking-[-0.032em] text-heading">
              Descubra em menos de 10 minutos onde a sua empresa está.
            </p>
          </div>
          <button type="button" onClick={focusLeadForm} className="rd-btn">
            Fazer meu diagnóstico
          </button>
        </Reveal>
      </div>
    </section>
  );
}
