export interface PortalSource {
  url: string;
  titulo?: string;
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function SourcesList({ sources }: { sources: PortalSource[] }) {
  if (sources.length === 0) {
    return (
      <p className="rounded-3xl border border-ink/15 bg-white px-6 py-8 text-center font-inter text-sm text-ink/60">
        Sem fontes de mercado para exibir.
      </p>
    );
  }

  return (
    <ul className="rounded-3xl border border-ink/15 bg-white p-6">
      {sources.map((source, idx) => (
        <li
          key={`${source.url}-${idx}`}
          className={idx < sources.length - 1 ? "border-b border-ink/15 pb-3" : "pt-0.5"}
        >
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-inter text-sm text-accent transition-colors hover:underline"
          >
            {source.titulo ?? hostnameOf(source.url)}
          </a>
          <p className="mt-0.5 truncate font-mono text-[11px] text-ink/60">{source.url}</p>
        </li>
      ))}
    </ul>
  );
}
