const CNPJ_RE = /^[0-9A-Z]{12}[0-9]{2}$/;
const REPEATED_RE = /^(.)\1{13}$/;
const W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

export function normalizeCnpj(input: string): string {
  return input.replace(/[.\-/\s]/g, "").toUpperCase();
}

function dv(values: number[], weights: readonly number[]): number {
  const sum = values.reduce((acc, value, index) => acc + value * weights[index], 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

// Valor de cada caractere = código ASCII - 48, inclusive letras (IN RFB 2.229/2024).
export function isValidCnpj(input: string): boolean {
  const normalized = normalizeCnpj(input);
  if (!CNPJ_RE.test(normalized)) return false;
  if (REPEATED_RE.test(normalized)) return false;
  const values = [...normalized.slice(0, 12)].map((char) => char.charCodeAt(0) - 48);
  const first = dv(values, W1);
  const second = dv([...values, first], W2);
  return normalized.endsWith(`${first}${second}`);
}

export function formatCnpj(normalized: string): string {
  return `${normalized.slice(0, 2)}.${normalized.slice(2, 5)}.${normalized.slice(5, 8)}/${normalized.slice(8, 12)}-${normalized.slice(12, 14)}`;
}
