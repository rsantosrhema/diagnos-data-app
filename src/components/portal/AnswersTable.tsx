import { formatWeight } from "@/lib/maturity/methodology";

export interface AnswersDimension {
  id: string;
  name: string;
  pergunta: string;
  resposta: string;
  nivel: number;
  peso: number;
  pesoPadrao: number;
  areaDmbok: string;
}

function clampLevel(level: number): number {
  return Math.min(5, Math.max(1, level));
}

function LevelMeter({ nivel }: { nivel: number }) {
  const clamped = clampLevel(nivel);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="flex items-center gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-1.5 w-1.5 rounded-full ${
              step <= clamped ? "bg-action" : "bg-ink/15"
            }`}
          />
        ))}
      </span>
      <span className="font-mono text-xs font-semibold tabular-nums text-heading">
        N{clamped}
      </span>
    </span>
  );
}

export function AnswersTable({
  dimensions,
}: {
  dimensions: AnswersDimension[];
}) {
  return (
    <section
      className="overflow-hidden rounded-3xl border border-ink/15 bg-white"
      aria-label="Respostas do diagnóstico"
    >
      <div className="flex items-center justify-between border-b border-ink/15 px-6 py-4">
        <h2 className="font-poppins text-lg font-semibold text-heading">
          Respostas do diagnóstico
        </h2>
        <span className="font-mono text-[11px] text-ink/60">
          {dimensions.length} dimensões
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="bg-bg-surface">
              <th className="w-[210px] px-6 py-3 font-poppins text-xs font-medium text-ink/60">
                Dimensão
              </th>
              <th className="px-4 py-3 font-poppins text-xs font-medium text-ink/60">
                Pergunta
              </th>
              <th className="px-4 py-3 font-poppins text-xs font-medium text-ink/60">
                Resposta
              </th>
              <th className="w-[150px] px-4 py-3 text-right font-poppins text-xs font-medium text-ink/60">
                Peso no setor
              </th>
              <th className="w-[110px] px-6 py-3 text-right font-poppins text-xs font-medium text-ink/60">
                Nível
              </th>
            </tr>
          </thead>
          <tbody>
            {dimensions.map((dim, idx) => (
              <tr
                key={dim.id}
                className={`border-b border-ink/15 transition-colors last:border-0 hover:bg-bg-surface/60 ${
                  idx % 2 === 1 ? "bg-bg-surface/40" : ""
                }`}
              >
                <td className="px-6 py-4 align-top">
                  <span className="block font-poppins text-sm font-semibold text-heading">
                    {dim.name}
                  </span>
                  <span className="mt-0.5 block font-inter text-[11px] text-ink/60">
                    {dim.areaDmbok}
                  </span>
                </td>
                <td className="px-4 py-4 align-top font-inter text-sm leading-relaxed text-ink/70">
                  {dim.pergunta}
                </td>
                <td className="px-4 py-4 align-top font-inter text-sm leading-relaxed text-ink/70">
                  {dim.resposta}
                </td>
                <td className="px-4 py-4 text-right align-top font-mono text-xs font-semibold tabular-nums text-action">
                  {formatWeight(dim.peso, dim.pesoPadrao)}
                </td>
                <td className="px-6 py-4 text-right align-top">
                  <LevelMeter nivel={dim.nivel} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
