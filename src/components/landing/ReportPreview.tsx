"use client";

import type { ReactNode } from "react";
import { DiagnosLogo } from "@/app/components/DiagnosLogo";
import { Reveal } from "@/components/motion/Reveal";
import { VoiceMark } from "@/components/motion/VoiceMark";
import { CompetitorsGrid } from "@/components/portal/CompetitorsGrid";
import { InsightsBoard } from "@/components/portal/InsightsBoard";
import { MaturityBars } from "@/components/portal/MaturityBars";
import { RadarSpider } from "@/components/portal/RadarSpider";
import { StageHero } from "@/components/portal/StageHero";
import { REPORT_PREVIEW } from "@/lib/report-preview/fixture";
import { ExampleTag } from "./ExampleTag";

export const PREVIEW_BLOCKS = [
  {
    title: "Maturidade em 10 dimensões",
    meaning:
      "Cada uma das 10 dimensões do DAMA-DMBOK recebe um nível de 1 a 5. O radar mostra o equilíbrio entre elas; as barras apontam o maior risco, a dimensão que mais ameaça as decisões de hoje.",
  },
  {
    title: "Insights de melhoria priorizados",
    meaning:
      "As recomendações chegam ordenadas por prioridade e ligadas às dimensões que resolvem. Você sabe o que atacar primeiro, o que pode esperar e por quê, sem precisar de um projeto longo para começar.",
  },
  {
    title: "Análise de concorrentes",
    meaning:
      "Mapeamos concorrentes diretos da sua região e do seu modelo de negócio, e o que cada um já faz com dados. Fica claro onde eles abriram vantagem e onde ainda há espaço para você.",
  },
  {
    title: "Posicionamento no setor",
    meaning:
      "O estágio de maturidade situa sua empresa numa escala de cinco níveis, e a leitura do setor compara esse estágio com as referências do mercado. É o argumento para priorizar o investimento com a diretoria.",
  },
] as const;

function ReportSheet({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-ink/15 bg-bg-surface p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 sm:mb-4">
        <div className="flex min-w-0 items-center gap-3">
          <DiagnosLogo size="sm" />
          <span className="hidden truncate font-inter text-xs text-ink/60 sm:inline">
            Relatório de maturidade · {REPORT_PREVIEW.empresa}
          </span>
        </div>
        <ExampleTag />
      </div>
      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white p-4 sm:p-6">{children}</div>
    </div>
  );
}

function Block({ index, visual }: { index: number; visual: ReactNode }) {
  const block = PREVIEW_BLOCKS[index];
  const reversed = index % 2 === 1;
  return (
    <Reveal as="div" className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14">
      <div className={`lg:col-span-7 ${reversed ? "lg:order-2" : ""}`}>
        <ReportSheet>{visual}</ReportSheet>
      </div>
      <div className={`lg:col-span-5 ${reversed ? "lg:order-1" : ""}`}>
        <p className="font-poppins text-sm font-medium tracking-[-0.032em] text-ink/50">
          {String(index + 1).padStart(2, "0")}
        </p>
        <h3 className="mt-2 text-[1.75rem] leading-[1.15] text-heading">{block.title}</h3>
        <p className="mt-5 font-poppins text-sm font-medium tracking-[-0.032em] text-accent">O que isso significa</p>
        <p className="mt-2 max-w-[46ch] text-base leading-relaxed text-ink/80">{block.meaning}</p>
      </div>
    </Reveal>
  );
}

function focusLeadForm() {
  const field = document.getElementById("name");
  if (!field) return;
  field.scrollIntoView?.({ behavior: "smooth", block: "center" });
  field.focus({ preventScroll: true });
}

export function ReportPreview() {
  const data = REPORT_PREVIEW;
  const references = data.analysis?.referencias_mercado ?? [];

  return (
    <section id="relatorio" aria-labelledby="relatorio-titulo" className="section-y">
      <div className="rd-container">
        <div className="max-w-3xl">
          <h2 id="relatorio-titulo" className="text-[2.25rem] leading-[1.05] text-heading sm:text-5xl">
            O que você recebe
          </h2>
          <p className="mt-5 max-w-[56ch] font-poppins text-lg leading-snug tracking-[-0.032em] text-ink/80">
            Um relatório executivo que mostra onde os dados da sua empresa já sustentam decisões e onde elas
            ainda são apostas. Sem esse mapa, investir em dados vira tentativa e erro.
          </p>
        </div>

        <div className="mt-16 flex flex-col gap-20 lg:mt-20 lg:gap-28">
          <Block
            index={0}
            visual={
              <div className="grid items-center gap-6 md:grid-cols-2">
                <div className="mx-auto w-full max-w-[320px]">
                  <RadarSpider dimensions={data.dimensions} />
                </div>
                <MaturityBars dimensions={data.dimensions} riskId={data.risk?.id ?? ""} />
              </div>
            }
          />
          <Block index={1} visual={data.insights ? <InsightsBoard insights={data.insights} /> : null} />
          <Block
            index={2}
            visual={<CompetitorsGrid diretos={data.analysis?.contexto_concorrentes ?? []} referencias={[]} />}
          />
          <Block
            index={3}
            visual={
              <div className="flex flex-col gap-6">
                <StageHero stage={data.stage} score={data.score} />
                {data.analysis?.posicionamento_setor && (
                  <p className="border-l-2 border-action/40 pl-4 text-sm leading-relaxed text-ink/80">
                    {data.analysis.posicionamento_setor}
                  </p>
                )}
                <CompetitorsGrid diretos={[]} referencias={references} />
              </div>
            }
          />
        </div>

        <Reveal as="div" className="mt-24 flex flex-col items-start gap-6 border-t border-ink/15 pt-12 sm:flex-row sm:items-center sm:justify-between">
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
