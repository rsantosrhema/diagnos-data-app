import { INDEX_LABEL, formatScore } from "@/lib/maturity/methodology";

interface StageHeroProps {
  stage: {
    rotulo: string;
    cor: string;
    range: { min: number; max: number };
    descricaoExecutiva: string;
    caracteristicas: string[];
    sinaisRisco: string[];
    comoSubir: string[];
  };
  score: { valor: number; faixa: string };
}

function rangeText(range: { min: number; max: number }): string {
  return `Faixa ${range.min.toFixed(1)} a ${range.max.toFixed(1)}`;
}

export function StageHero({ stage, score }: StageHeroProps) {
  return (
    <section
      className="rounded-3xl border border-ink/15 bg-white p-8 md:p-10"
      aria-label="Estágio de maturidade"
    >
      <p className="font-poppins text-sm font-medium text-ink/60">
        {INDEX_LABEL}
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-poppins text-4xl md:text-5xl">
          <span className="wave-text" style={{ color: stage.cor }}>
            {stage.rotulo}
          </span>
        </h2>
        <div className="text-right">
          <p className="font-poppins text-2xl font-semibold tabular-nums text-action">
            {formatScore(score.valor)}
          </p>
          <p className="font-inter text-xs text-ink/60">Score final</p>
        </div>
      </div>
      <p className="mt-2 font-inter text-sm text-ink/60">{rangeText(stage.range)}</p>
      <p className="mt-4 max-w-2xl font-inter text-base leading-relaxed text-ink/70">
        {stage.descricaoExecutiva}
      </p>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <div>
          <h3 className="font-poppins text-sm font-semibold text-heading">
            Características deste estágio
          </h3>
          <ul className="mt-3 space-y-2">
            {stage.caracteristicas.map((item) => (
              <li key={item} className="flex gap-2 font-inter text-sm leading-relaxed text-ink/70">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-action/60" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-poppins text-sm font-semibold text-heading">
            Sinais de risco
          </h3>
          <ul className="mt-3 space-y-2">
            {stage.sinaisRisco.map((item) => (
              <li key={item} className="flex gap-2 font-inter text-sm leading-relaxed text-ink/70">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-error/70" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-poppins text-sm font-semibold text-heading">
            Como subir de estágio
          </h3>
          <ul className="mt-3 space-y-2">
            {stage.comoSubir.map((item) => (
              <li key={item} className="flex gap-2 font-inter text-sm leading-relaxed text-ink/70">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary-deep/70" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
