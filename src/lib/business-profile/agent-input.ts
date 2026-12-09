import "server-only";

import {
  agentBusinessProfileSchema,
  businessProfileSchema,
  profileIdentitySchema,
  profileSourcesSchema,
  type AgentBusinessProfile,
} from "@/lib/business-profile/schema";
import type { BusinessProfileRow } from "@/lib/repository/business-profile-repo";

export function toAgentBusinessProfile(row: BusinessProfileRow): AgentBusinessProfile | null {
  if (row.status !== "confirmado" || row.sem_perfil) return null;

  const perfil = businessProfileSchema.safeParse(row.perfil_confirmado);
  const identidade = profileIdentitySchema.safeParse(row.identidade);
  const fontes = profileSourcesSchema.safeParse(row.fontes);
  if (!perfil.success || !identidade.success || !fontes.success) return null;
  if (!row.confirmado_em) return null;

  const candidate = {
    perfil: perfil.data,
    identidade: identidade.data,
    cnpj: fontes.data.cnpj.dados ?? null,
    site: fontes.data.site.url ?? null,
    editado_pelo_gerente: row.perfil_editado !== null,
    confirmado_em: row.confirmado_em,
  };

  const parsed = agentBusinessProfileSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
