import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const read = (relative: string) => readFileSync(join(SRC, relative), "utf8");

const PUBLIC_PAGES = [
  "app/page.tsx",
  "app/diagnostico/page.tsx",
  "app/r/[token]/page.tsx",
  "components/portal/DiagnosticPortal.tsx",
  "components/landing/ReportPreview.tsx",
];

const PORTAL_COMPONENTS = [
  "StageHero",
  "MaturityBars",
  "RadarSpider",
  "InsightsBoard",
  "CompetitorsGrid",
  "AnswersTable",
  "AnalysisPlaceholder",
  "SourcesList",
  "DiagnosticPortal",
].map((name) => `components/portal/${name}.tsx`);

describe("guardas do design system", () => {
  it("nenhum arquivo de src/ usa Plus Jakarta Sans, Instrument Serif ou JetBrains Mono (DS-03)", () => {
    const offenders = sourceFiles(SRC).filter((file) =>
      /Plus Jakarta Sans|Instrument Serif|JetBrains Mono/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("landing, wizard e portal não usam rótulo em caixa-alta rd-eyebrow (DS-06)", () => {
    const offenders = PUBLIC_PAGES.filter((file) => /rd-eyebrow/.test(read(file)));
    expect(offenders).toEqual([]);
  });

  it("componentes do portal não usam sombra (PORT-01)", () => {
    const offenders = PORTAL_COMPONENTS.filter((file) => /\b(?:drop-)?shadow-|backdrop-blur/.test(read(file)));
    expect(offenders).toEqual([]);
  });
});
