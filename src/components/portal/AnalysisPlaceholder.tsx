import { VoiceMark } from "@/components/motion/VoiceMark";

interface AnalysisPlaceholderProps {
  status: "pendente" | "processando" | "falha";
  onReprocess?: () => void;
}

export function AnalysisPlaceholder({ status, onReprocess }: AnalysisPlaceholderProps) {
  if (status === "falha") {
    return (
      <div
        className="rounded-3xl border border-ink/15 bg-white p-10 text-center"
        data-testid="analysis-placeholder"
      >
        <h3 className="font-poppins text-lg font-semibold text-heading">
          Não foi possível concluir a análise
        </h3>
        <p className="mx-auto mt-2 max-w-md font-inter text-sm leading-relaxed text-ink/70">
          O processamento da análise de mercado falhou. Os dados do diagnóstico
          continuam disponíveis abaixo.
        </p>
        {onReprocess && (
          <button type="button" className="rd-btn mt-6" onClick={onReprocess}>
            Gerar relatório
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="rounded-3xl border border-ink/15 bg-white p-10 text-center"
      data-testid="analysis-placeholder"
    >
      <div
        data-testid="analysis-spinner"
        className="flex items-center justify-center"
      >
        <VoiceMark />
      </div>
      <h3 className="mt-5 font-poppins text-lg font-semibold text-heading">
        Análise de mercado em processamento...
      </h3>
      <p className="mx-auto mt-2 max-w-md font-inter text-sm leading-relaxed text-ink/70">
        Os dados do diagnóstico já estão disponíveis. A análise de mercado
        aparece aqui assim que concluir.
      </p>
    </div>
  );
}
