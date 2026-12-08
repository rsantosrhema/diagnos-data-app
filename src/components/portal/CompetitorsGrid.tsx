export interface PortalCompetitor {
  nome: string;
  contexto: string;
  url?: string;
  diferencial?: string;
}

const EMPTY_MESSAGE = "Sem concorrentes mapeados para este diagnóstico.";

function CompetitorCard({ competitor }: { competitor: PortalCompetitor }) {
  return (
    <article className="rounded-2xl border border-rhema-lavender-light bg-white p-6 shadow-[0_8px_32px_rgba(59,35,102,0.12)]">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-poppins text-base font-semibold text-rhema-institutional">
          {competitor.nome}
        </h4>
        {competitor.url && (
          <a
            href={competitor.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-inter text-xs text-rhema-primary transition-colors hover:underline"
          >
            Visitar site ↗
          </a>
        )}
      </div>
      <p className="mt-2 font-inter text-sm leading-relaxed text-rhema-dark/70">
        {competitor.contexto}
      </p>
      {competitor.diferencial && (
        <p className="mt-3 border-l-2 border-rhema-primary/40 pl-3 font-inter text-sm leading-relaxed text-rhema-dark/70">
          <span className="font-medium text-rhema-primary">Diferencial: </span>
          {competitor.diferencial}
        </p>
      )}
    </article>
  );
}

function CompetitorGroup({
  title,
  competitors,
}: {
  title: string;
  competitors: PortalCompetitor[];
}) {
  if (competitors.length === 0) return null;

  return (
    <section aria-label={title}>
      <h3 className="font-poppins text-sm font-semibold uppercase tracking-wide text-rhema-institutional">
        {title}
      </h3>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {competitors.map((competitor) => (
          <CompetitorCard key={competitor.nome} competitor={competitor} />
        ))}
      </div>
    </section>
  );
}

export function CompetitorsGrid({
  diretos,
  referencias,
}: {
  diretos: PortalCompetitor[];
  referencias: PortalCompetitor[];
}) {
  if (diretos.length === 0 && referencias.length === 0) {
    return <p className="font-inter text-sm text-rhema-dark/50">{EMPTY_MESSAGE}</p>;
  }

  return (
    <div className="space-y-6">
      <CompetitorGroup title="Concorrentes diretos" competitors={diretos} />
      <CompetitorGroup title="Referências de mercado" competitors={referencias} />
    </div>
  );
}
