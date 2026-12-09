"use client";

import type { MouseEvent } from "react";

interface InsightCard {
  texto: string;
  prioridade: "alta" | "media" | "baixa";
  titulo?: string;
  dimensao_ids?: string[];
  proximo_passo?: string;
}

interface InsightsBoardProps {
  insights: { bullets: InsightCard[] };
  onDimensaoFilter?: (ids: string[]) => void;
}

const PRIORITY_CONFIG: Record<
  InsightCard["prioridade"],
  { pill: string; heading: string; icon: string }
> = {
  // O ícone usa as mesmas cores da pílula da prioridade
  alta: { pill: "rd-pill--risk", heading: "Prioridade alta", icon: "bg-[#FBEAE8] text-[#9F2F2D]" },
  media: { pill: "rd-pill--amber", heading: "Prioridade média", icon: "bg-[#FAF1DF] text-[#7A4F06]" },
  baixa: { pill: "rd-pill--blue", heading: "Prioridade baixa", icon: "bg-[#EFEAF7] text-[#4A2C7D]" },
};

const PRIORITY_ORDER: InsightCard["prioridade"][] = ["alta", "media", "baixa"];

function fallbackTitle(texto: string): string {
  const short = texto.trim().slice(0, 60);
  return texto.trim().length > 60 ? `${short}…` : short;
}

export function InsightsBoard({ insights, onDimensaoFilter }: InsightsBoardProps) {
  const grouped = PRIORITY_ORDER.map((priority) => ({
    priority,
    items: insights.bullets.filter((b) => b.prioridade === priority),
  })).filter((group) => group.items.length > 0);

  function handleClick(bullet: InsightCard, event: MouseEvent) {
    if (!onDimensaoFilter) return;
    const target = event.target as HTMLElement;
    const anchor = target.closest("a");
    if (anchor) return;
    const ids = bullet.dimensao_ids;
    if (ids && ids.length > 0) onDimensaoFilter(ids);
  }

  if (insights.bullets.length === 0) {
    return (
      <p className="rounded-3xl border border-ink/15 bg-white px-6 py-8 text-center font-inter text-sm text-ink/70">
        Sem insights de análise para exibir.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {grouped.map(({ priority, items }) => (
        <div key={priority}>
          <p className={`rd-pill mb-3 ${PRIORITY_CONFIG[priority].pill}`}>
            {PRIORITY_CONFIG[priority].heading}
          </p>
          <div className="grid items-stretch gap-4 md:grid-cols-2">
            {items.map((bullet, idx) => {
              const hasFilter =
                Boolean(onDimensaoFilter) &&
                Array.isArray(bullet.dimensao_ids) &&
                bullet.dimensao_ids.length > 0;
              return (
                <article
                  key={`${priority}-${idx}`}
                  data-dimensao-filter={hasFilter ? "true" : undefined}
                  onClick={(event) => handleClick(bullet, event)}
                  data-priority={priority}
                  className={`flex h-full flex-col overflow-hidden rounded-3xl border border-ink/15 bg-white transition-colors duration-300 hover:border-action/50 hover:bg-bg-surface ${
                    hasFilter ? "cursor-pointer" : ""
                  }`}
                >
                  <div className="flex flex-1 flex-col gap-3 p-5 md:p-6">
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden
                        data-testid="insight-icon"
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${PRIORITY_CONFIG[priority].icon}`}
                      >
                        <svg
                          className="h-4 w-4"
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M8 1.5 9.9 6l4.6.3-3.6 3 1.2 4.5L8 11.3 3.9 13.8 5.1 9.3 1.5 6.3 6.1 6z" />
                        </svg>
                      </span>
                      <h3 className="font-poppins text-base font-semibold leading-snug text-heading">
                        {bullet.titulo ??
                          (bullet.dimensao_ids
                            ? fallbackTitle(bullet.texto)
                            : "—")}
                      </h3>
                    </div>

                    <p className="font-inter text-sm leading-relaxed text-ink/70">
                      {bullet.texto}
                    </p>
                  </div>

                  {bullet.proximo_passo && (
                    <div className="mx-5 mb-5 rounded-xl border border-ink/15 bg-bg-surface px-4 py-3 md:mx-6 md:mb-6">
                      <p className="font-inter text-sm leading-relaxed text-ink/70">
                        <span className="font-semibold text-action">
                          Próximo passo:{" "}
                        </span>
                        {bullet.proximo_passo}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
