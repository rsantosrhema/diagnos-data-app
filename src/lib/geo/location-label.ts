import { getCountry } from "./countries";

export interface LeadLocationLike {
  city?: string | null;
  state?: string | null;
  pais?: string | null;
}

function resolvePais(loc: LeadLocationLike): string {
  const pais = typeof loc.pais === "string" ? loc.pais.trim() : "";
  return pais === "" ? "BR" : pais;
}

function resolveCity(loc: LeadLocationLike): string {
  return typeof loc.city === "string" ? loc.city.trim() : "";
}

export function formatLocationLabel(
  loc: LeadLocationLike | null | undefined,
): string | null {
  if (!loc) return null;
  const city = resolveCity(loc);
  if (city === "") return null;

  const pais = resolvePais(loc);
  if (pais === "BR") {
    const state = typeof loc.state === "string" ? loc.state.trim() : "";
    if (state === "") return null;
    return `${city}/${state}`;
  }

  return `${city}, ${getCountry(pais)?.nome ?? pais}`;
}

export function toPdfLocation(
  loc: LeadLocationLike | null | undefined,
): { city: string; state: string | null; pais: string } | undefined {
  if (!loc || formatLocationLabel(loc) === null) return undefined;

  const state = typeof loc.state === "string" ? loc.state.trim() : "";
  return {
    city: resolveCity(loc),
    state: state === "" ? null : state,
    pais: resolvePais(loc),
  };
}
