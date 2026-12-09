type KpiStripProps = {
  dimensions: { nivel: number }[];
  risk: { name: string; nivel: number };
  imbalance: boolean;
};

// Faixa de indicadores que abre o relatório do cliente
export function KpiStrip({ dimensions, risk, imbalance }: KpiStripProps) {
  const total = dimensions.length;
  const items = [
    ["Dimensões em risco", `${dimensions.filter((d) => d.nivel <= 2).length} de ${total}`, "Com nível 2 ou inferior"],
    ["Maior lacuna", risk.name, `Nível ${risk.nivel} de 5`],
    ["Dimensões avançadas", `${dimensions.filter((d) => d.nivel >= 3).length} de ${total}`, "Com nível 3 ou superior"],
    ["Desequilíbrio", imbalance ? "Sim" : "Não", "Distância entre maior e menor nível"],
  ] as const;

  return (
    <div className="grid grid-cols-2 border-y border-ink/15 lg:grid-cols-4">
      {items.map(([label, value, hint]) => (
        <div key={label} className="border-ink/15 p-5 [&:not(:first-child)]:border-l">
          <p className="text-xs font-medium text-ink/70">{label}</p>
          <p className="mt-2 font-poppins text-lg font-semibold text-heading">{value}</p>
          <p className="mt-0.5 text-[11px] text-ink/70">{hint}</p>
        </div>
      ))}
    </div>
  );
}
