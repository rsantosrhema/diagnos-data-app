import type { LeadRepository } from "@/lib/repository/lead-repo";
import type { LeadResponseDTO } from "@/lib/dto/lead";
import type { PaisCode } from "@/lib/geo/countries";
import type { Subdivision } from "@/lib/service/localidades-service";
import { analyticsEmitter } from "@/lib/analytics/server";
import type { AnalyticsEmitter, ServerEventName } from "@/lib/analytics/server";

function fireAnalytics(
  analytics: AnalyticsEmitter,
  name: ServerEventName,
  input: { leadId: string; data?: object },
): void {
  try {
    void Promise.resolve(analytics.emit(name, input)).catch(() => {});
  } catch {
    // Falha do analytics nunca pode alterar o fluxo chamador.
  }
}

export class LeadServiceError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "LeadServiceError";
  }
}

export type LeadLocalidadesSource = {
  listSubdivisions(pais: PaisCode): Promise<Subdivision[]>;
  listCities(pais: PaisCode, codigo: string): Promise<string[]>;
};

type CreateLeadParams = {
  name: string;
  company: string;
  phone: string;
  email: string;
  role: string;
  city: string;
  state: string | null;
  stateName?: string | null;
  cityManual?: true;
  estadoIndisponivel?: true;
  pais?: PaisCode;
};

type ResolvedLocation = {
  city: string;
  state: string | null;
  stateName: string | null;
};

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function sanitizeStateName(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[<>]/g, "").trim();
  return cleaned === "" ? null : cleaned;
}

export function createLeadService(deps: {
  leadRepo: LeadRepository;
  localidades: LeadLocalidadesSource;
  analytics?: AnalyticsEmitter;
}) {
  const { leadRepo, localidades } = deps;
  const analytics = deps.analytics ?? analyticsEmitter;

  async function resolveLocation(params: CreateLeadParams): Promise<ResolvedLocation> {
    const pais = params.pais ?? "BR";

    if (params.estadoIndisponivel) {
      if (pais === "BR") {
        throw new LeadServiceError("Informe o estado", 400);
      }
      return { city: params.city, state: null, stateName: null };
    }

    const subdivisions = await safe(() => localidades.listSubdivisions(pais));

    let state: string | null = params.state;
    let stateName: string | null = null;

    if (subdivisions === null) {
      stateName = state ? sanitizeStateName(params.stateName) : null;
    } else if (subdivisions.length === 0) {
      state = null;
      stateName = null;
    } else {
      if (!state) {
        throw new LeadServiceError("Informe o estado", 400);
      }
      const code = state.toUpperCase();
      const subdivision = subdivisions.find(
        (item) => item.codigo.toUpperCase() === code,
      );
      if (!subdivision) {
        throw new LeadServiceError("Estado inválido para o país", 400);
      }
      state = subdivision.codigo;
      stateName = subdivision.nome;
    }

    if (pais === "BR" && params.cityManual) {
      throw new LeadServiceError("Selecione a cidade da lista", 400);
    }

    let city = params.city;
    if (state && !params.cityManual) {
      const code = state;
      const cidades = await safe(() => localidades.listCities(pais, code));
      if (cidades !== null && cidades.length > 0) {
        const canonical = cidades.find(
          (nome) => normalizeName(nome) === normalizeName(city),
        );
        if (!canonical) {
          throw new LeadServiceError("Cidade inválida para o estado", 400);
        }
        city = canonical;
      }
    }

    return { city, state, stateName };
  }

  return {
    async createLead(params: CreateLeadParams): Promise<LeadResponseDTO> {
      const email = params.email.trim().toLowerCase();
      const pais = params.pais ?? "BR";

      const existing = await leadRepo.findByEmail(email);
      if (existing?.status === "concluido") {
        throw new LeadServiceError(
          "Este email já concluiu o diagnóstico. Entre em contato com nosso time comercial para mais informações.",
          409,
        );
      }

      const location = await resolveLocation({ ...params, pais });

      if (existing) {
        try {
          await leadRepo.updateLocation(existing.id, {
            city: location.city,
            state: location.state,
            stateName: location.stateName,
            pais,
          });
        } catch {
          throw new LeadServiceError("Erro ao salvar cadastro", 500);
        }
        return { ok: true, leadId: existing.id };
      }

      try {
        const leadId = await leadRepo.create({
          name: params.name,
          company: params.company,
          phone: params.phone,
          email,
          role: params.role,
          city: location.city,
          state: location.state,
          stateName: location.stateName,
          pais,
        });
        fireAnalytics(analytics, "lead_created", { leadId, data: { pais } });
        return { ok: true, leadId };
      } catch (err: unknown) {
        const pgError = err as { code?: string };
        if (pgError.code === "23505") {
          const raced = await leadRepo.findByEmail(email);
          if (raced && raced.status !== "concluido") {
            try {
              await leadRepo.updateLocation(raced.id, {
                city: location.city,
                state: location.state,
                stateName: location.stateName,
                pais,
              });
            } catch {
              throw new LeadServiceError("Erro ao salvar cadastro", 500);
            }
            return { ok: true, leadId: raced.id };
          }
          throw new LeadServiceError(
            "Este email já concluiu o diagnóstico. Entre em contato com nosso time comercial para mais informações.",
            409,
          );
        }
        throw new LeadServiceError("Erro ao salvar cadastro", 500);
      }
    },
  };
}
