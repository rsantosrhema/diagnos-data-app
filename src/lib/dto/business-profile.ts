import {
  businessProfileSchema,
  profileIdentitySchema,
  profileSourcesSchema,
  type BusinessProfile,
  type BusinessProfileStatus,
  type ProfileIdentity,
  type ProfileSources,
} from "@/lib/business-profile/schema";
import type { BusinessProfileRow } from "@/lib/repository/business-profile-repo";

export interface BusinessProfileDTO {
  leadId: string;
  status: BusinessProfileStatus;
  origem: "llm" | "legado";
  perfil: BusinessProfile | null;
  perfilGerado: BusinessProfile | null;
  editado: boolean;
  identidade: ProfileIdentity | null;
  fontes: ProfileSources | null;
  entradas: { descricao: string | null; site: string | null; cnpj: string | null };
  semPerfil: boolean;
  modelo: string | null;
  erro: string | null;
  geradoEm: string | null;
  editadoEm: string | null;
  editadoPorEmail: string | null;
  confirmadoEm: string | null;
  confirmadoPorEmail: string | null;
  entradasEditadasEm: string | null;
  entradasEditadasPorEmail: string | null;
}

export function toBusinessProfileDTO(
  row: BusinessProfileRow,
  entradas: { descricao: string | null; site: string | null; cnpj: string | null },
): BusinessProfileDTO {
  const perfilGerado = businessProfileSchema.safeParse(row.perfil_gerado);
  const perfilEditado = businessProfileSchema.safeParse(row.perfil_editado);
  const identidade = profileIdentitySchema.safeParse(row.identidade);
  const fontes = profileSourcesSchema.safeParse(row.fontes);

  return {
    leadId: row.lead_id,
    status: row.status,
    origem: row.origem,
    perfil: perfilEditado.success ? perfilEditado.data : perfilGerado.success ? perfilGerado.data : null,
    perfilGerado: perfilGerado.success ? perfilGerado.data : null,
    editado: perfilEditado.success,
    identidade: identidade.success ? identidade.data : null,
    fontes: fontes.success ? fontes.data : null,
    entradas,
    semPerfil: row.sem_perfil,
    modelo: row.modelo,
    erro: row.erro,
    geradoEm: row.gerado_em,
    editadoEm: row.editado_em,
    editadoPorEmail: row.editado_por_email,
    confirmadoEm: row.confirmado_em,
    confirmadoPorEmail: row.confirmado_por_email,
    entradasEditadasEm: row.entradas_editadas_em,
    entradasEditadasPorEmail: row.entradas_editadas_por_email,
  };
}
