"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Toolbar, SiteFooter, Icon } from "@/app/components/PageShell";
import type { MarketAnalysis, InsightsBrief } from "@/lib/agents/types";
import type { PortalDTO } from "@/lib/dto/portal";
import { METHOD_NOTE } from "@/lib/maturity/methodology";
import { formatLocationLabel } from "@/lib/geo/location-label";
import { AnalysisPlaceholder } from "./AnalysisPlaceholder";
import { AnswersTable } from "./AnswersTable";
import { CompetitorsGrid } from "./CompetitorsGrid";
import { InsightsBoard } from "./InsightsBoard";
import { MaturityBars } from "./MaturityBars";
import { RadarSpider } from "./RadarSpider";
import { SourcesList } from "./SourcesList";
import { StageHero } from "./StageHero";

export interface DiagnosticPortalData
  extends Omit<PortalDTO, "analysis" | "insights"> {
  analysis?: MarketAnalysis;
  insights?: InsightsBrief;
}

type PortalMode = "public" | "manager";

interface DiagnosticPortalProps {
  data: DiagnosticPortalData | null;
  mode: PortalMode;
  loading?: boolean;
  empty?: ReactNode;
  actions?: ReactNode;
  onReprocess?: () => void;
}

function placeholderStatus(status: DiagnosticPortalData["analysisStatus"]) {
  if (status === "falha") return "falha";
  if (status === "processando") return "processando";
  return "pendente";
}

export function PortalSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="skeleton h-60 rounded-3xl" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="skeleton h-80 rounded-3xl" />
        <div className="skeleton h-80 rounded-3xl" />
      </div>
      <div className="skeleton h-96 rounded-3xl" />
    </div>
  );
}

export function PortalErrorState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rd-card flex flex-col items-center justify-center p-16 text-center">
      <h2 className="rd-h text-xl">
        {title}
      </h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink/70">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function DiagnosticPortal({
  data,
  mode,
  loading = false,
  empty = null,
  actions,
  onReprocess,
}: DiagnosticPortalProps) {
  const [highlightIds, setHighlightIds] = useState<string[] | null>(null);
  const isManager = mode === "manager";
  const location = data ? formatLocationLabel(data.lead) : null;

  return (
    <>
      <a
        href="#portal-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-action focus:px-4 focus:py-2 focus:text-sm focus:text-on-action"
      >
        Pular para o conteúdo
      </a>

      <Toolbar>
        {isManager && data && (
          <span className="hidden text-right text-xs text-ink/70 md:block">
            {data.lead.name}
          </span>
        )}
        {isManager && (
          <Link href="/admin" className="rd-link flex items-center gap-2">
            <Icon name="arrowLeft" size={13} /> Voltar ao painel
          </Link>
        )}
      </Toolbar>

      <section className="rd-container pb-2 pt-14">
        <p className="flex items-center gap-3 font-poppins text-sm font-medium text-ink/70">
          <span className="h-0.5 w-4 bg-action" />
          Diagnóstico de maturidade de dados
        </p>
        <h1 className="rd-h mt-4 text-4xl leading-tight md:text-[52px]">
          {data ? data.lead.company : "Resultado do diagnóstico"}
        </h1>
        {data && (
          <p className="mt-3 text-sm text-ink/70">
            {`${data.lead.name} · ${data.dimensions.length} dimensões avaliadas${
              location ? ` · ${location}` : ""
            }`}
          </p>
        )}
      </section>

      <div id="portal-content" className="rd-container w-full flex-1 pb-16 pt-10">
        {actions && data && !loading && (
          <div className="mb-8 flex flex-wrap items-center justify-end gap-3">
            {actions}
          </div>
        )}

        {loading && <PortalSkeleton />}

        {!loading && !data && empty}

        {!loading && data && (
          <div className="space-y-12">
            <div className="grid grid-cols-2 border-y border-ink/15 lg:grid-cols-4">
              {[
                ["Dimensões em risco", `${data.dimensions.filter((d) => d.nivel <= 2).length} de ${data.dimensions.length}`, "Com nível 2 ou inferior"],
                ["Maior lacuna", data.risk.name, `Nível ${data.risk.nivel} de 5`],
                ["Dimensões avançadas", `${data.dimensions.filter((d) => d.nivel >= 3).length} de ${data.dimensions.length}`, "Com nível 3 ou superior"],
                ["Desequilíbrio", data.imbalance ? "Sim" : "Não", "Distância entre maior e menor nível"],
              ].map(([label, value, hint]) => (
                <div key={label} className="border-ink/15 p-5 [&:not(:first-child)]:border-l">
                  <p className="text-xs font-medium text-ink/70">{label}</p>
                  <p className="mt-2 font-poppins text-lg font-semibold text-heading">{value}</p>
                  <p className="mt-0.5 text-[11px] text-ink/70">{hint}</p>
                </div>
              ))}
            </div>

            <StageHero
              stage={data.stage}
              score={{ valor: data.score.valor, faixa: data.score.faixa }}
            />

            <div className="grid items-stretch gap-6 md:grid-cols-2">
              <div className="flex h-full flex-col rd-card p-6">
                <h2 className="mb-4 rd-h text-base">
                  Radar de maturidade
                </h2>
                <div className="flex flex-1 items-center justify-center overflow-x-auto">
                  <RadarSpider dimensions={data.dimensions} />
                </div>
              </div>

              <div className="flex h-full flex-col rd-card p-6">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="rd-h text-base">
                    Barras de maturidade
                  </h2>
                  {isManager && highlightIds && highlightIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setHighlightIds(null)}
                      className="rd-btn-ghost h-8 px-3"
                    >
                      Limpar filtro
                    </button>
                  )}
                </div>
                <MaturityBars
                  dimensions={data.dimensions}
                  riskId={data.risk.id}
                  highlightIds={highlightIds ?? undefined}
                />
              </div>
            </div>

            <AnswersTable dimensions={data.dimensions} />

            {data.analysisStatus === "analisado" ? (
              <>
                <section
                  aria-label="Concorrentes"
                  className="border-t border-ink/15 pt-10"
                >
                  <h2 className="rd-h mb-4 text-xl">
                    Concorrentes
                  </h2>
                  <CompetitorsGrid
                    diretos={data.analysis?.contexto_concorrentes ?? []}
                    referencias={data.analysis?.referencias_mercado ?? []}
                  />
                </section>
                <section
                  aria-label="Insights"
                  className="border-t border-ink/15 pt-10"
                >
                  <h2 className="rd-h mb-4 text-xl">
                    Insights
                  </h2>
                  <InsightsBoard
                    insights={data.insights ?? { bullets: [] }}
                    onDimensaoFilter={
                      isManager ? (ids) => setHighlightIds(ids) : undefined
                    }
                  />
                </section>
                {isManager && (
                  <section
                    aria-label="Fontes"
                    className="border-t border-ink/15 pt-10"
                  >
                    <h2 className="rd-h mb-4 text-xl">
                      Fontes
                    </h2>
                    <SourcesList sources={data.sources} />
                  </section>
                )}
              </>
            ) : (
              <section
                aria-label="Análise de mercado"
                className="border-t border-ink/15 pt-10"
              >
                <h2 className="rd-h mb-4 text-xl">
                  Análise de mercado
                </h2>
                <AnalysisPlaceholder
                  status={placeholderStatus(data.analysisStatus)}
                  onReprocess={onReprocess}
                />
              </section>
            )}

            <section
              aria-label="Nota metodológica"
              className="border-t border-ink/15 pt-10"
            >
              <h2 className="rd-h text-base">
                Nota metodológica
              </h2>
              <p className="mt-2 max-w-4xl text-sm leading-relaxed text-ink/70">
                {METHOD_NOTE}
              </p>
            </section>
          </div>
        )}
      </div>

      <SiteFooter />
    </>
  );
}
