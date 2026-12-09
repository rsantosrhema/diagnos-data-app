import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BusinessProfile,
  ProfileIdentity,
  ProfileSources,
} from "@/lib/business-profile/schema";

export interface BusinessProfileRow {
  lead_id: string;
  status: "gerando" | "gerado" | "confirmado" | "falha";
  origem: "llm" | "legado";
  fontes: unknown;
  perfil_gerado: unknown;
  identidade: unknown;
  perfil_editado: unknown;
  editado_por: string | null;
  editado_por_email: string | null;
  editado_em: string | null;
  perfil_confirmado: unknown;
  sem_perfil: boolean;
  confirmado_por: string | null;
  confirmado_por_email: string | null;
  confirmado_em: string | null;
  modelo: string | null;
  erro: string | null;
  entradas_editadas_por: string | null;
  entradas_editadas_por_email: string | null;
  entradas_editadas_em: string | null;
  geracao_iniciada_em: string | null;
  gerado_em: string | null;
  modelo_negocio: string | null;
  pais: string | null;
  uf: string | null;
  municipio: string | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS =
  "lead_id, status, origem, fontes, perfil_gerado, identidade, perfil_editado, editado_por, editado_por_email, editado_em, perfil_confirmado, sem_perfil, confirmado_por, confirmado_por_email, confirmado_em, modelo, erro, entradas_editadas_por, entradas_editadas_por_email, entradas_editadas_em, geracao_iniciada_em, gerado_em, modelo_negocio, pais, uf, municipio, created_at, updated_at" as const;

export function createBusinessProfileRepository(supabase: SupabaseClient) {
  const now = () => new Date().toISOString();

  return {
    async findByLeadId(leadId: string): Promise<BusinessProfileRow | null> {
      const { data, error } = await supabase
        .from("business_profiles")
        .select(COLUMNS)
        .eq("lead_id", leadId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },

    async beginGeneration(leadId: string): Promise<boolean> {
      const { data, error } = await supabase.rpc("business_profile_begin_generation", {
        p_lead_id: leadId,
      });
      if (error) throw error;
      return data === true;
    },

    async saveGenerated(
      leadId: string,
      data: {
        origem: "llm" | "legado";
        fontes: ProfileSources;
        perfilGerado: BusinessProfile | null;
        identidade: ProfileIdentity;
        modelo: string | null;
      },
    ): Promise<void> {
      const timestamp = now();
      const { error } = await supabase
        .from("business_profiles")
        .update({
          status: "gerado",
          origem: data.origem,
          fontes: data.fontes,
          perfil_gerado: data.perfilGerado,
          identidade: data.identidade,
          modelo: data.modelo,
          erro: null,
          perfil_editado: null,
          editado_por: null,
          editado_por_email: null,
          editado_em: null,
          gerado_em: timestamp,
          updated_at: timestamp,
        })
        .eq("lead_id", leadId);
      if (error) throw error;
    },

    async markFailed(
      leadId: string,
      data: { erro: string; fontes: ProfileSources | null; modelo: string | null },
    ): Promise<void> {
      const { error } = await supabase
        .from("business_profiles")
        .update({
          status: "falha",
          erro: data.erro,
          fontes: data.fontes,
          modelo: data.modelo,
          updated_at: now(),
        })
        .eq("lead_id", leadId);
      if (error) throw error;
    },

    async saveEdited(
      leadId: string,
      data: { perfil: BusinessProfile; managerId: string; managerEmail: string | null },
    ): Promise<void> {
      const timestamp = now();
      const { error } = await supabase
        .from("business_profiles")
        .update({
          status: "gerado",
          perfil_editado: data.perfil,
          editado_por: data.managerId,
          editado_por_email: data.managerEmail,
          editado_em: timestamp,
          updated_at: timestamp,
        })
        .eq("lead_id", leadId);
      if (error) throw error;
    },

    async markInputsEdited(
      leadId: string,
      data: { managerId: string; managerEmail: string | null },
    ): Promise<void> {
      const timestamp = now();
      const { error } = await supabase
        .from("business_profiles")
        .update({
          entradas_editadas_por: data.managerId,
          entradas_editadas_por_email: data.managerEmail,
          entradas_editadas_em: timestamp,
          updated_at: timestamp,
        })
        .eq("lead_id", leadId);
      if (error) throw error;
    },

    async confirm(
      leadId: string,
      data: {
        perfilConfirmado: BusinessProfile | null;
        semPerfil: boolean;
        managerId: string;
        managerEmail: string | null;
        modeloNegocio: string | null;
        pais: string | null;
        uf: string | null;
        municipio: string | null;
      },
    ): Promise<void> {
      const timestamp = now();
      const { error } = await supabase
        .from("business_profiles")
        .update({
          status: "confirmado",
          perfil_confirmado: data.perfilConfirmado,
          sem_perfil: data.semPerfil,
          confirmado_por: data.managerId,
          confirmado_por_email: data.managerEmail,
          confirmado_em: timestamp,
          modelo_negocio: data.modeloNegocio,
          pais: data.pais,
          uf: data.uf,
          municipio: data.municipio,
          updated_at: timestamp,
        })
        .eq("lead_id", leadId);
      if (error) throw error;
    },

    // Desfaz uma transição de revisão (edição + confirmação) quando o
    // enfileiramento do relatório falha, devolvendo a linha ao estado anterior.
    async restore(leadId: string, row: BusinessProfileRow): Promise<void> {
      const { error } = await supabase
        .from("business_profiles")
        .update({
          status: row.status,
          origem: row.origem,
          fontes: row.fontes,
          perfil_gerado: row.perfil_gerado,
          identidade: row.identidade,
          perfil_editado: row.perfil_editado,
          editado_por: row.editado_por,
          editado_por_email: row.editado_por_email,
          editado_em: row.editado_em,
          perfil_confirmado: row.perfil_confirmado,
          sem_perfil: row.sem_perfil,
          confirmado_por: row.confirmado_por,
          confirmado_por_email: row.confirmado_por_email,
          confirmado_em: row.confirmado_em,
          modelo: row.modelo,
          erro: row.erro,
          entradas_editadas_por: row.entradas_editadas_por,
          entradas_editadas_por_email: row.entradas_editadas_por_email,
          entradas_editadas_em: row.entradas_editadas_em,
          geracao_iniciada_em: row.geracao_iniciada_em,
          gerado_em: row.gerado_em,
          modelo_negocio: row.modelo_negocio,
          pais: row.pais,
          uf: row.uf,
          municipio: row.municipio,
          updated_at: now(),
        })
        .eq("lead_id", leadId);
      if (error) throw error;
    },
  };
}

export type BusinessProfileRepository = ReturnType<typeof createBusinessProfileRepository>;
