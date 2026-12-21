"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { DiagnosLogo } from "./DiagnosLogo";

export function Brand({ width = 152 }: { width?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/rhemadata-logo.png"
      alt="Rhema Data"
      width={width}
      height={Math.round(width / (1483 / 214))}
    />
  );
}

export type ToolbarLink = { href: string; label: string };

// Menu em pílula. Os links ficam em linha a partir de 1024px; abaixo disso, num painel aberto pelo botão de menu
export function Toolbar({ children, links }: { children?: ReactNode; links?: ToolbarLink[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const hasLinks = Boolean(links && links.length > 0);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="rd-toolbar-wrap">
      <header className="rd-toolbar relative">
        <Link href="/" className="shrink-0 rounded-md">
          <DiagnosLogo />
        </Link>
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          {hasLinks && (
            <nav aria-label="Principal" className="hidden items-center gap-6 lg:flex">
              {links!.map((link) => (
                <a key={link.href} href={link.href} className="rd-link">
                  {link.label}
                </a>
              ))}
            </nav>
          )}
          <div className="flex items-center gap-3 sm:gap-6">{children}</div>
          {hasLinks && (
            <button
              type="button"
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              aria-expanded={open}
              aria-controls={menuId}
              data-open={open}
              onClick={() => setOpen((value) => !value)}
              className="menu-toggle shrink-0 rounded-full lg:hidden"
            >
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </button>
          )}
        </div>
        {hasLinks && open && (
          <nav
            id={menuId}
            aria-label="Menu"
            className="absolute inset-x-0 top-[calc(100%+8px)] rounded-3xl border border-ink/12 bg-bg p-2 shadow-[0_16px_32px_-16px_rgb(36_19_64/0.3)] lg:hidden"
          >
            <ul>
              {links!.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-2xl px-4 py-3 font-poppins text-base font-medium tracking-[-0.032em] text-heading hover:bg-ink/5"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="rd-container mt-auto pb-8 pt-16">
      <div className="flex flex-col gap-4 border-t border-ink/15 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <a
            href="https://rhemadata.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Rhema Data (abre o site em nova aba)"
            className="rounded-md"
          >
            <Brand width={111} />
          </a>
          <span className="text-xs text-ink/70">Diagnos é um produto Rhema Data</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href="/metodologia"
            className="rounded-md text-xs text-ink/70 underline-offset-2 hover:text-heading hover:underline"
          >
            Metodologia
          </Link>
          <Link
            href="/privacidade"
            className="rounded-md text-xs text-ink/70 underline-offset-2 hover:text-heading hover:underline"
          >
            Privacidade
          </Link>
          <p className="text-xs text-ink/70">
            &copy; {new Date().getFullYear()} Rhema Data. Todos os direitos reservados.
          </p>
        </div>
      </div>
    </footer>
  );
}

export function PageShell({ children, as: Tag = "main" }: { children: ReactNode; as?: "main" | "div" }) {
  return <Tag className="rd-page">{children}</Tag>;
}

const ICON_PATHS = {
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  layers: "M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5M3 17.5l9 5 9-5",
  timer: "M12 8v5l3 2M9 2h6M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5M9 13h6M9 17h6",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01",
  lock: "M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM8 11V8a4 4 0 0 1 8 0v3",
  refresh: "M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4",
  play: "M7 4.5v15l12-7.5-12-7.5Z",
  download: "M12 3v12M7 10l5 5 5-5M5 20h14",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
} as const;

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: keyof typeof ICON_PATHS;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
