import { apiFetch, ApiError } from "./client";

export interface Subdivision {
  codigo: string;
  nome: string;
}

const INVALID_RESPONSE_MESSAGE = "Resposta inválida do serviço de localidades";

function parseSubdivisions(payload: unknown): Subdivision[] {
  const data = payload as { subdivisoes?: unknown } | null;
  const subdivisoes = data?.subdivisoes;

  if (!Array.isArray(subdivisoes)) {
    throw new ApiError(INVALID_RESPONSE_MESSAGE, 502, payload);
  }

  return subdivisoes.flatMap((item) => {
    if (
      typeof item === "object" &&
      item !== null &&
      typeof (item as { codigo?: unknown }).codigo === "string" &&
      typeof (item as { nome?: unknown }).nome === "string"
    ) {
      return [{ codigo: (item as Subdivision).codigo, nome: (item as Subdivision).nome }];
    }
    return [];
  });
}

function parseCities(payload: unknown, key: "cidades" | "municipios"): string[] {
  const data = payload as Record<string, unknown> | null;
  const cidades = data?.[key];

  if (!Array.isArray(cidades)) {
    throw new ApiError(INVALID_RESPONSE_MESSAGE, 502, payload);
  }

  return cidades.flatMap((nome) => (typeof nome === "string" ? [nome] : []));
}

export async function getSubdivisions(pais: string): Promise<Subdivision[]> {
  const payload = await apiFetch<unknown>(
    `/public-proxy/localidades?pais=${encodeURIComponent(pais)}`,
  );
  return parseSubdivisions(payload);
}

export async function getCities(pais: string, estado: string): Promise<string[]> {
  if (pais === "BR") {
    const payload = await apiFetch<unknown>(
      `/public-proxy/localidades?uf=${encodeURIComponent(estado)}`,
    );
    return parseCities(payload, "municipios");
  }

  const payload = await apiFetch<unknown>(
    `/public-proxy/localidades?pais=${encodeURIComponent(pais)}&estado=${encodeURIComponent(estado)}`,
  );
  return parseCities(payload, "cidades");
}
