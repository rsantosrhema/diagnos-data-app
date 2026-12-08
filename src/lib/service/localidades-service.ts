import "server-only";
import { z } from "zod";
import { ESTADOS, type UF } from "@/lib/localidades/estados";
import type { PaisCode } from "@/lib/geo/countries";

export class LocalidadesServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "LocalidadesServiceError";
  }
}

export interface Subdivision {
  codigo: string;
  nome: string;
}

type CscClient = {
  getStatesOfCountry(code: string): Promise<{ iso2: string; name: string }[]>;
  getCitiesOfState(code: string, state: string): Promise<{ name: string }[]>;
};

const IBGE_MUNICIPIOS_BASE_URL =
  "https://servicodados.ibge.gov.br/api/v1/localidades/estados";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_KEYS = 300;
const REQUEST_TIMEOUT_MS = 4000;

const UNAVAILABLE_MESSAGE = "Serviço de localidades indisponível";

const SUBDIVISION_CODE_PATTERN = /^[A-Z0-9]{1,10}$/;

const INVALID_STATE_MESSAGE = "Estado inválido para o país";

const UF_CODES = new Set<string>(ESTADOS.map((estado) => estado.sigla));

const municipiosResponseSchema = z.array(
  z.object({ nome: z.string() }).passthrough(),
);

type CacheEntry = { expiresAt: number; value: unknown };

const cache = new Map<string, CacheEntry>();

const collator = new Intl.Collator("pt-BR");

let cscModule: Promise<CscClient> | undefined;

function loadCsc(): Promise<CscClient> {
  cscModule ??= import("@countrystatecity/countries").then((mod) => ({
    getStatesOfCountry: mod.getStatesOfCountry,
    getCitiesOfState: mod.getCitiesOfState,
  }));
  return cscModule;
}

function readCache<T>(key: string, now: number): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < now) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function writeCache(key: string, value: unknown, now: number): void {
  // Lista vazia não é resposta: pode ser falha silenciosa da fonte e não deve
  // ficar 24 h em cache (a tela e o cadastro precisam tentar de novo).
  if (Array.isArray(value) && value.length === 0) return;
  if (!cache.has(key) && cache.size >= CACHE_MAX_KEYS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { expiresAt: now + CACHE_TTL_MS, value });
}

function normalizeCities(names: readonly unknown[]): string[] {
  const unique = new Map<string, string>();
  for (const name of names) {
    if (typeof name !== "string") continue;
    const trimmed = name.trim();
    if (trimmed === "") continue;
    if (!unique.has(trimmed)) unique.set(trimmed, trimmed);
  }
  return [...unique.values()].sort((a, b) => collator.compare(a, b));
}

export function createLocalidadesService(
  deps: {
    fetchImpl?: typeof fetch;
    now?: () => number;
    csc?: CscClient;
  } = {},
) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? Date.now;
  const getCsc = async (): Promise<CscClient> => deps.csc ?? loadCsc();

  async function withCsc<T>(
    operation: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof LocalidadesServiceError) throw err;
      console.error(`[localidades] falha ao ${operation}:`, err);
      throw new LocalidadesServiceError(UNAVAILABLE_MESSAGE, 502);
    }
  }

  async function fetchMunicipios(uf: UF): Promise<string[]> {
    const url = `${IBGE_MUNICIPIOS_BASE_URL}/${uf}/municipios?orderBy=nome`;
    let payload: unknown;

    try {
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new LocalidadesServiceError(UNAVAILABLE_MESSAGE, 502);
      }
      payload = await response.json();
    } catch (err) {
      if (err instanceof LocalidadesServiceError) {
        throw err;
      }
      throw new LocalidadesServiceError(UNAVAILABLE_MESSAGE, 502);
    }

    const parsed = municipiosResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new LocalidadesServiceError(UNAVAILABLE_MESSAGE, 502);
    }

    return normalizeCities(parsed.data.map((municipio) => municipio.nome));
  }

  async function listMunicipios(uf: UF): Promise<string[]> {
    const key = `cid:BR:${uf}`;
    const cached = readCache<string[]>(key, now());
    if (cached) return [...cached];

    const nomes = await fetchMunicipios(uf);
    writeCache(key, nomes, now());
    return [...nomes];
  }

  async function fetchSubdivisions(pais: PaisCode): Promise<Subdivision[]> {
    const states = await withCsc("listar subdivisões", async () => {
      const csc = await getCsc();
      return csc.getStatesOfCountry(pais);
    });

    const unique = new Map<string, string>();
    for (const state of states) {
      if (typeof state?.iso2 !== "string") continue;
      const codigo = state.iso2.trim().toUpperCase();
      if (!SUBDIVISION_CODE_PATTERN.test(codigo)) continue;
      const nome = typeof state.name === "string" ? state.name.trim() : "";
      if (nome === "" || unique.has(codigo)) continue;
      unique.set(codigo, nome);
    }

    return [...unique.entries()]
      .map(([codigo, nome]) => ({ codigo, nome }))
      .sort((a, b) => collator.compare(a.nome, b.nome));
  }

  async function fetchCitiesFromCsc(
    pais: PaisCode,
    codigo: string,
  ): Promise<string[]> {
    const cities = await withCsc("listar cidades", async () => {
      const csc = await getCsc();
      return csc.getCitiesOfState(pais, codigo);
    });
    return normalizeCities(cities.map((city) => city?.name));
  }

  async function listSubdivisions(pais: PaisCode): Promise<Subdivision[]> {
    const key = `sub:${pais}`;
    const cached = readCache<Subdivision[]>(key, now());
    if (cached) return cached.map((subdivision) => ({ ...subdivision }));

    const subdivisions =
      pais === "BR"
        ? ESTADOS.map(({ sigla, nome }) => ({ codigo: sigla, nome })).sort(
            (a, b) => collator.compare(a.nome, b.nome),
          )
        : await fetchSubdivisions(pais);

    writeCache(key, subdivisions, now());
    return subdivisions.map((subdivision) => ({ ...subdivision }));
  }

  async function assertKnownState(
    pais: PaisCode,
    codigo: string,
  ): Promise<void> {
    if (pais === "BR") {
      if (!UF_CODES.has(codigo)) {
        throw new LocalidadesServiceError(INVALID_STATE_MESSAGE, 400);
      }
      return;
    }

    const subdivisions = await listSubdivisions(pais);
    if (!subdivisions.some((subdivision) => subdivision.codigo === codigo)) {
      throw new LocalidadesServiceError(INVALID_STATE_MESSAGE, 400);
    }
  }

  async function listCities(pais: PaisCode, codigo: string): Promise<string[]> {
    const estado = codigo.trim().toUpperCase();
    await assertKnownState(pais, estado);

    const key = `cid:${pais}:${estado}`;
    const cached = readCache<string[]>(key, now());
    if (cached) return [...cached];

    if (pais === "BR") {
      try {
        return await listMunicipios(estado as UF);
      } catch (err) {
        if (!(err instanceof LocalidadesServiceError)) throw err;
        const fallback = await fetchCitiesFromCsc("BR", estado);
        writeCache(key, fallback, now());
        return [...fallback];
      }
    }

    const cidades = await fetchCitiesFromCsc(pais, estado);
    writeCache(key, cidades, now());
    return [...cidades];
  }

  return {
    listMunicipios,
    listSubdivisions,
    listCities,
  };
}
