import { describe, it, expect, vi } from "vitest";
import {
  createBusinessProfileRepository,
  type BusinessProfileRow,
} from "./business-profile-repo";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BusinessProfile, ProfileIdentity, ProfileSources } from "@/lib/business-profile/schema";

function mockSupabase(response: { data?: unknown; error?: unknown; rpcData?: unknown }) {
  const builder: Record<string, unknown> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.maybeSingle = vi.fn().mockResolvedValue(response);
  const updateEq = vi.fn().mockResolvedValue({ data: null, error: response.error ?? null });
  builder.update = vi.fn().mockReturnValue({ eq: updateEq });
  const rpc = vi.fn().mockResolvedValue({
    data: response.rpcData ?? null,
    error: response.error ?? null,
  });
  const sb = {
    from: vi.fn().mockReturnValue(builder),
    rpc,
  } as unknown as SupabaseClient;
  return {
    sb,
    from: sb.from as ReturnType<typeof vi.fn>,
    select: builder.select as ReturnType<typeof vi.fn>,
    queryEq: builder.eq as ReturnType<typeof vi.fn>,
    maybeSingle: builder.maybeSingle as ReturnType<typeof vi.fn>,
    update: builder.update as ReturnType<typeof vi.fn>,
    updateEq,
    rpc,
  };
}

const perfil: BusinessProfile = {
  descricao_curta: "Distribuidora de alimentos para o varejo do interior",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B",
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

const identidade: ProfileIdentity = {
  status: "confirmada",
  confianca: 0.9,
  justificativa: "Site e CNPJ coerentes",
  fontes_coerentes: ["site", "cnpj"],
  alertas: [],
};

const fontes: ProfileSources = {
  cnpj: { status: "ok" },
  site: { status: "ok", url: "https://empresa.com.br", titulo: "Empresa", caracteres: 100 },
  frase: { status: "ok" },
};

const row: BusinessProfileRow = {
  lead_id: "lead-1",
  status: "gerado",
  origem: "llm",
  fontes,
  perfil_gerado: perfil,
  identidade,
  perfil_editado: null,
  editado_por: null,
  editado_por_email: null,
  editado_em: null,
  perfil_confirmado: null,
  sem_perfil: false,
  confirmado_por: null,
  confirmado_por_email: null,
  confirmado_em: null,
  modelo: "deepseek/deepseek-v4.1-flash",
  erro: null,
  entradas_editadas_por: null,
  entradas_editadas_por_email: null,
  entradas_editadas_em: null,
  geracao_iniciada_em: null,
  gerado_em: "2026-12-08T10:00:00.000Z",
  modelo_negocio: null,
  pais: null,
  uf: null,
  municipio: null,
  created_at: "2026-12-08T10:00:00.000Z",
  updated_at: "2026-12-08T10:00:00.000Z",
};

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe("BusinessProfileRepository", () => {
  describe("findByLeadId", () => {
    it("seleciona colunas explícitas (sem *) e usa maybeSingle", async () => {
      const { sb, from, select, queryEq, maybeSingle } = mockSupabase({ data: row, error: null });
      const repo = createBusinessProfileRepository(sb);

      const result = await repo.findByLeadId("lead-1");

      expect(from).toHaveBeenCalledWith("business_profiles");
      const columns = select.mock.calls[0][0] as string;
      expect(columns).not.toContain("*");
      for (const column of [
        "lead_id",
        "status",
        "origem",
        "fontes",
        "perfil_gerado",
        "identidade",
        "perfil_editado",
        "perfil_confirmado",
        "sem_perfil",
        "confirmado_em",
        "modelo_negocio",
        "pais",
        "uf",
        "municipio",
        "entradas_editadas_por",
        "entradas_editadas_em",
      ]) {
        expect(columns).toContain(column);
      }
      expect(queryEq).toHaveBeenCalledWith("lead_id", "lead-1");
      expect(maybeSingle).toHaveBeenCalled();
      expect(result).toEqual(row);
    });

    it("devolve null quando não há perfil", async () => {
      const { sb } = mockSupabase({ data: null, error: null });
      const repo = createBusinessProfileRepository(sb);

      await expect(repo.findByLeadId("lead-x")).resolves.toBeNull();
    });

    it("propaga erro do select", async () => {
      const { sb } = mockSupabase({ error: new Error("select failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(repo.findByLeadId("lead-1")).rejects.toThrow("select failed");
    });
  });

  describe("beginGeneration", () => {
    it("chama a RPC com p_lead_id e devolve true", async () => {
      const { sb, rpc } = mockSupabase({ rpcData: true });
      const repo = createBusinessProfileRepository(sb);

      await expect(repo.beginGeneration("lead-1")).resolves.toBe(true);
      expect(rpc).toHaveBeenCalledWith("business_profile_begin_generation", { p_lead_id: "lead-1" });
    });

    it("devolve false quando a RPC devolve null", async () => {
      const { sb } = mockSupabase({ rpcData: null });
      const repo = createBusinessProfileRepository(sb);

      await expect(repo.beginGeneration("lead-1")).resolves.toBe(false);
    });

    it("propaga erro da RPC", async () => {
      const { sb } = mockSupabase({ error: new Error("rpc failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(repo.beginGeneration("lead-1")).rejects.toThrow("rpc failed");
    });
  });

  describe("saveGenerated", () => {
    it("grava status gerado, zera edição e usa gerado_em ISO", async () => {
      const { sb, from, update, updateEq } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.saveGenerated("lead-1", {
        origem: "llm",
        fontes,
        perfilGerado: perfil,
        identidade,
        modelo: "deepseek/deepseek-v4.1-flash",
      });

      expect(from).toHaveBeenCalledWith("business_profiles");
      const payload = update.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).toMatchObject({
        status: "gerado",
        origem: "llm",
        fontes,
        perfil_gerado: perfil,
        identidade,
        modelo: "deepseek/deepseek-v4.1-flash",
        erro: null,
        perfil_editado: null,
        editado_por: null,
        editado_por_email: null,
        editado_em: null,
      });
      expect(payload.gerado_em).toMatch(ISO_RE);
      expect(payload.updated_at).toMatch(ISO_RE);
      expect(updateEq).toHaveBeenCalledWith("lead_id", "lead-1");
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(
        repo.saveGenerated("lead-1", {
          origem: "legado",
          fontes,
          perfilGerado: null,
          identidade,
          modelo: null,
        }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("markFailed", () => {
    it("grava status falha e o erro genérico", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.markFailed("lead-1", {
        erro: "Não foi possível gerar o perfil",
        fontes: null,
        modelo: null,
      });

      const payload = update.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).toMatchObject({
        status: "falha",
        erro: "Não foi possível gerar o perfil",
        fontes: null,
        modelo: null,
      });
      expect(payload.updated_at).toMatch(ISO_RE);
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(
        repo.markFailed("lead-1", { erro: "x", fontes: null, modelo: null }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("saveEdited", () => {
    it("grava perfil_editado, autoria, data e volta o status para gerado", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.saveEdited("lead-1", {
        perfil,
        managerId: "manager-1",
        managerEmail: "gerente@rhema.com",
      });

      const payload = update.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).toMatchObject({
        status: "gerado",
        perfil_editado: perfil,
        editado_por: "manager-1",
        editado_por_email: "gerente@rhema.com",
      });
      expect(payload.editado_em).toMatch(ISO_RE);
      expect(payload.updated_at).toMatch(ISO_RE);
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(
        repo.saveEdited("lead-1", { perfil, managerId: "m", managerEmail: null }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("markInputsEdited (REV/T15)", () => {
    it("grava autoria da correção de site/CNPJ com data ISO", async () => {
      const { sb, from, update, updateEq } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.markInputsEdited("lead-1", {
        managerId: "manager-1",
        managerEmail: "gerente@rhema.com",
      });

      expect(from).toHaveBeenCalledWith("business_profiles");
      const payload = update.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).toMatchObject({
        entradas_editadas_por: "manager-1",
        entradas_editadas_por_email: "gerente@rhema.com",
      });
      expect(payload.entradas_editadas_em).toMatch(ISO_RE);
      expect(payload.updated_at).toMatch(ISO_RE);
      expect(updateEq).toHaveBeenCalledWith("lead_id", "lead-1");
    });

    it("aceita e-mail nulo", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.markInputsEdited("lead-1", { managerId: "manager-1", managerEmail: null });

      expect(update.mock.calls[0][0]).toMatchObject({ entradas_editadas_por_email: null });
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(
        repo.markInputsEdited("lead-1", { managerId: "m", managerEmail: null }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("confirm", () => {
    it("grava status confirmado com autoria, região e modelo de negócio", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.confirm("lead-1", {
        perfilConfirmado: perfil,
        semPerfil: false,
        managerId: "manager-1",
        managerEmail: "gerente@rhema.com",
        modeloNegocio: "distribuicao_atacado",
        pais: "BR",
        uf: "SP",
        municipio: "Sorocaba",
      });

      const payload = update.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).toMatchObject({
        status: "confirmado",
        perfil_confirmado: perfil,
        sem_perfil: false,
        confirmado_por: "manager-1",
        confirmado_por_email: "gerente@rhema.com",
        modelo_negocio: "distribuicao_atacado",
        pais: "BR",
        uf: "SP",
        municipio: "Sorocaba",
      });
      expect(payload.confirmado_em).toMatch(ISO_RE);
      expect(payload.updated_at).toMatch(ISO_RE);
    });

    it("grava sem_perfil e perfil_confirmado nulo", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.confirm("lead-1", {
        perfilConfirmado: null,
        semPerfil: true,
        managerId: "manager-1",
        managerEmail: null,
        modeloNegocio: null,
        pais: null,
        uf: null,
        municipio: null,
      });

      expect(update.mock.calls[0][0]).toMatchObject({
        perfil_confirmado: null,
        sem_perfil: true,
        modelo_negocio: null,
      });
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(
        repo.confirm("lead-1", {
          perfilConfirmado: null,
          semPerfil: true,
          managerId: "m",
          managerEmail: null,
          modeloNegocio: null,
          pais: null,
          uf: null,
          municipio: null,
        }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("restore", () => {
    it("devolve a linha ao estado anterior quando o enfileiramento falha", async () => {
      const { sb, from, update, updateEq } = mockSupabase({ error: null });
      const repo = createBusinessProfileRepository(sb);

      await repo.restore("lead-1", row);

      expect(from).toHaveBeenCalledWith("business_profiles");
      const payload = update.mock.calls[0][0] as Record<string, unknown>;
      expect(payload).toMatchObject({
        status: row.status,
        origem: row.origem,
        perfil_gerado: row.perfil_gerado,
        perfil_editado: row.perfil_editado,
        perfil_confirmado: row.perfil_confirmado,
        sem_perfil: row.sem_perfil,
        confirmado_em: row.confirmado_em,
        modelo_negocio: row.modelo_negocio,
        pais: row.pais,
        uf: row.uf,
        municipio: row.municipio,
      });
      expect(payload.updated_at).toMatch(ISO_RE);
      expect(updateEq).toHaveBeenCalledWith("lead_id", "lead-1");
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createBusinessProfileRepository(sb);

      await expect(repo.restore("lead-1", row)).rejects.toThrow("update failed");
    });
  });
});
