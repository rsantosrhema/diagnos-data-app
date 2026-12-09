import type { CSSProperties } from "react";
import { SCALE_LEGEND } from "@/lib/maturity/methodology";

export interface MaturityBarDimension {
  id: string;
  name: string;
  nivel: number;
}

interface MaturityBarsProps {
  dimensions: MaturityBarDimension[];
  riskId: string;
  highlightIds?: string[];
}

const RISK_COLOR = "var(--color-error)";
const BAR_COLOR = "var(--color-primary)";
const BAR_GRADIENT = "linear-gradient(to top, #3B1F6B, #9682BD)";

export function MaturityBars({ dimensions, riskId, highlightIds }: MaturityBarsProps) {
  const highlightedSet = new Set(highlightIds ?? []);

  function barStyle(id: string): CSSProperties {
    const opacity =
      highlightIds && highlightIds.length > 0
        ? highlightedSet.has(id)
          ? 1
          : 0.35
        : 1;
    return {
      opacity,
      transition: "opacity 400ms cubic-bezier(0.32,0.72,0,1)",
    };
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-poppins text-sm font-semibold text-heading">
          Nível por dimensão
        </h3>
        <span className="flex items-center gap-1.5 font-inter text-xs text-ink/60">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: RISK_COLOR }}
          />
          Risco principal
        </span>
      </div>

      <p className="mb-4 font-inter text-[11px] leading-relaxed text-ink/60">
        {SCALE_LEGEND}
      </p>

      <div className="relative flex-1">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex flex-col justify-between"
        >
          {[5, 4, 3, 2, 1].map((lvl) => (
            <div key={lvl} className="flex items-center gap-1.5">
              <span className="w-3 text-right font-mono text-[10px] tabular-nums text-ink/40">
                {lvl}
              </span>
              <span className="h-px flex-1 bg-ink/10" />
            </div>
          ))}
        </div>

        <div className="flex h-full min-h-[200px] items-end gap-1.5 pl-5 md:gap-2">
          {dimensions.map((dim, idx) => {
            const isRisk = dim.id === riskId;
            const clamped = Math.min(5, Math.max(1, dim.nivel));
            const height = `${(clamped / 5) * 100}%`;
            const color = isRisk ? RISK_COLOR : BAR_COLOR;
            return (
              <div
                key={dim.id}
                data-testid={`maturity-bar-${idx}`}
                className={`group relative flex h-full flex-1 flex-col items-center justify-end ${
                  isRisk ? "is-risk" : ""
                }`}
                style={barStyle(dim.id)}
              >
                {isRisk && (
                  <span className="rd-pill rd-pill--risk mb-1">Risco</span>
                )}
                <span
                  className="mb-1 font-mono text-[11px] font-semibold tabular-nums"
                  style={{ color }}
                >
                  {clamped}
                </span>
                <div className="flex w-full flex-1 items-end">
                  <div
                    data-testid={`maturity-fill-${idx}`}
                    aria-label={`${dim.name} — nível ${clamped}`}
                    aria-valuenow={clamped}
                    aria-valuemin={1}
                    aria-valuemax={5}
                    role="meter"
                    title={`${dim.name} — nível ${clamped}`}
                    className="w-full rounded-t-md transition-[height] duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]"
                    style={{ height, background: isRisk ? RISK_COLOR : BAR_GRADIENT }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ul className="mt-5 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {dimensions.map((dim, i) => {
          const clamped = Math.min(5, Math.max(1, dim.nivel));
          const isRisk = dim.id === riskId;
          return (
            <li key={dim.id} className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-bg-surface font-mono text-[10px] font-semibold text-action">
                {i + 1}
              </span>
              <span
                className="truncate font-inter text-xs text-ink/70"
                title={dim.name}
              >
                {dim.name}
              </span>
              <span
                className="ml-auto shrink-0 font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: isRisk ? RISK_COLOR : BAR_COLOR }}
              >
                {clamped}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
