export function ExampleTag({ className }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border border-accent/40 px-2 py-0.5 font-inter text-xs font-medium text-accent ${className ?? ""}`}
    >
      Exemplo ilustrativo
    </span>
  );
}
