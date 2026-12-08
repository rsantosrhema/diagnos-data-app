import { describe, it, expect, vi } from "vitest";
import { createLeadRepository } from "./lead-repo";
import type { SupabaseClient } from "@supabase/supabase-js";

function mockSupabase(response: { data?: unknown; error?: unknown }) {
  const builder: Record<string, unknown> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.maybeSingle = vi.fn().mockResolvedValue(response);
  builder.single = vi.fn().mockResolvedValue(response);
  builder.insert = vi.fn().mockReturnValue(builder);
  const updateEq = vi
    .fn()
    .mockResolvedValue({ data: null, error: response.error ?? null });
  builder.update = vi.fn().mockReturnValue({ eq: updateEq });
  const sb = { from: vi.fn().mockReturnValue(builder) } as unknown as SupabaseClient;
  return {
    sb,
    from: sb.from as ReturnType<typeof vi.fn>,
    select: builder.select as ReturnType<typeof vi.fn>,
    insert: builder.insert as ReturnType<typeof vi.fn>,
    update: builder.update as ReturnType<typeof vi.fn>,
    updateEq,
    queryEq: builder.eq as ReturnType<typeof vi.fn>,
  };
}

const row = {
  id: "lead-1",
  name: "Ana",
  company: "Corp",
  email: "ana@corp.com",
  phone: "11999999999",
  role: "CDO",
  status: "pendente",
  created_at: "2026-08-29T00:00:00Z",
  city: "São Paulo",
  state: "SP",
  pais: "BR",
};

const expectedColumns =
  "id, name, company, email, phone, role, status, created_at, city, state, state_name, pais, business_description, company_site, cnpj";

describe("LeadRepository", () => {
  describe("findById", () => {
    it("seleciona city e state e devolve a linha com a localização", async () => {
      const { sb, from, select, queryEq } = mockSupabase({ data: row, error: null });
      const repo = createLeadRepository(sb);

      const result = await repo.findById("lead-1");

      expect(from).toHaveBeenCalledWith("leads");
      expect(select).toHaveBeenCalledWith(expectedColumns);
      expect(queryEq).toHaveBeenCalledWith("id", "lead-1");
      expect(result).toEqual(row);
      expect(result?.city).toBe("São Paulo");
      expect(result?.state).toBe("SP");
    });

    it("devolve city e state nulos quando o lead não tem localização", async () => {
      const { sb } = mockSupabase({ data: { ...row, city: null, state: null }, error: null });
      const repo = createLeadRepository(sb);

      const result = await repo.findById("lead-1");

      expect(result?.city).toBeNull();
      expect(result?.state).toBeNull();
    });

    it("não quebra quando a linha legada não traz city nem state", async () => {
      const legacy = {
        id: "lead-legacy",
        name: "Ana",
        company: "Corp",
        email: "ana@corp.com",
        phone: "11999999999",
        role: "CDO",
        status: "pendente",
        created_at: "2026-08-29T00:00:00Z",
      };
      const { sb } = mockSupabase({ data: legacy, error: null });
      const repo = createLeadRepository(sb);

      const result = await repo.findById("lead-legacy");

      expect(result).toEqual(legacy);
      expect(result?.city).toBeUndefined();
      expect(result?.state).toBeUndefined();
    });

    it("retorna null quando o lead não existe", async () => {
      const { sb } = mockSupabase({ data: null, error: null });
      const repo = createLeadRepository(sb);

      const result = await repo.findById("lead-x");

      expect(result).toBeNull();
    });

    it("propaga erro do select", async () => {
      const { sb } = mockSupabase({ error: new Error("select failed") });
      const repo = createLeadRepository(sb);

      await expect(repo.findById("lead-1")).rejects.toThrow("select failed");
    });
  });

  describe("findByEmail", () => {
    it("seleciona city e state e devolve a linha com a localização", async () => {
      const { sb, from, select, queryEq } = mockSupabase({ data: row, error: null });
      const repo = createLeadRepository(sb);

      const result = await repo.findByEmail("ana@corp.com");

      expect(from).toHaveBeenCalledWith("leads");
      expect(select).toHaveBeenCalledWith(expectedColumns);
      expect(queryEq).toHaveBeenCalledWith("email", "ana@corp.com");
      expect(result).toEqual(row);
      expect(result?.city).toBe("São Paulo");
      expect(result?.state).toBe("SP");
    });

    it("devolve null quando o e-mail não tem lead", async () => {
      const { sb } = mockSupabase({ data: null, error: null });
      const repo = createLeadRepository(sb);

      const result = await repo.findByEmail("nobody@corp.com");

      expect(result).toBeNull();
    });

    it("propaga erro do select", async () => {
      const { sb } = mockSupabase({ error: new Error("select failed") });
      const repo = createLeadRepository(sb);

      await expect(repo.findByEmail("ana@corp.com")).rejects.toThrow("select failed");
    });
  });

  describe("create", () => {
    it("insere city e state junto aos demais campos do lead", async () => {
      const { sb, from, insert } = mockSupabase({ data: { id: "lead-new" }, error: null });
      const repo = createLeadRepository(sb);

      const id = await repo.create({
        name: "Ana",
        company: "Corp",
        phone: "11999999999",
        email: "ana@corp.com",
        role: "CDO",
        city: "São Paulo",
        state: "SP",
      });

      expect(from).toHaveBeenCalledWith("leads");
      expect(insert).toHaveBeenCalledWith({
        name: "Ana",
        company: "Corp",
        phone: "11999999999",
        email: "ana@corp.com",
        role: "CDO",
        city: "São Paulo",
        state: "SP",
        state_name: null,
        pais: "BR",
        status: "pendente",
      });
      expect(id).toBe("lead-new");
    });

    it("insere null em city e state quando o lead não tem localização", async () => {
      const { sb, insert } = mockSupabase({ data: { id: "lead-new" }, error: null });
      const repo = createLeadRepository(sb);

      await repo.create({
        name: "Ana",
        company: "Corp",
        phone: "11999999999",
        email: "ana@corp.com",
        role: "CDO",
      });

      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ city: null, state: null, pais: "BR" }),
      );
    });

    it("propaga erro do insert", async () => {
      const { sb } = mockSupabase({ error: new Error("insert failed") });
      const repo = createLeadRepository(sb);

      await expect(
        repo.create({
          name: "Ana",
          company: "Corp",
          phone: "11999999999",
          email: "ana@corp.com",
          role: "CDO",
          city: "São Paulo",
          state: "SP",
        }),
      ).rejects.toThrow("insert failed");
    });
  });

  describe("updateLocation", () => {
    it("atualiza city e state do lead pelo id", async () => {
      const { sb, from, update, updateEq } = mockSupabase({ error: null });
      const repo = createLeadRepository(sb);

      await repo.updateLocation("lead-1", { city: "Campinas", state: "SP" });

      expect(from).toHaveBeenCalledWith("leads");
      expect(update).toHaveBeenCalledWith({
        city: "Campinas",
        state: "SP",
        state_name: null,
        pais: "BR",
      });
      expect(updateEq).toHaveBeenCalledWith("id", "lead-1");
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createLeadRepository(sb);

      await expect(
        repo.updateLocation("lead-1", { city: "Campinas", state: "SP" }),
      ).rejects.toThrow("update failed");
    });

    it("atualiza city, state nulo e pais de lead estrangeiro", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createLeadRepository(sb);

      await repo.updateLocation("lead-1", { city: "Toronto", state: null, pais: "CA" });

      expect(update).toHaveBeenCalledWith({
        city: "Toronto",
        state: null,
        state_name: null,
        pais: "CA",
      });
    });
  });

  describe("updateBusinessInfo", () => {
    it("grava frase, site e CNPJ do lead pelo id", async () => {
      const { sb, from, update, updateEq } = mockSupabase({ error: null });
      const repo = createLeadRepository(sb);

      await repo.updateBusinessInfo("lead-1", {
        businessDescription: "Vendemos alimentos para supermercados",
        companySite: "https://empresa.com.br",
        cnpj: "11222333000181",
      });

      expect(from).toHaveBeenCalledWith("leads");
      expect(update).toHaveBeenCalledWith({
        business_description: "Vendemos alimentos para supermercados",
        company_site: "https://empresa.com.br",
        cnpj: "11222333000181",
      });
      expect(updateEq).toHaveBeenCalledWith("id", "lead-1");
    });

    it("grava cnpj null para lead sem CNPJ", async () => {
      const { sb, update } = mockSupabase({ error: null });
      const repo = createLeadRepository(sb);

      await repo.updateBusinessInfo("lead-1", {
        businessDescription: "Descrição da empresa com mais de trinta caracteres",
        companySite: "https://empresa.com.br",
        cnpj: null,
      });

      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ cnpj: null }),
      );
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createLeadRepository(sb);

      await expect(
        repo.updateBusinessInfo("lead-1", {
          businessDescription: "x",
          companySite: "https://a.com",
          cnpj: null,
        }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("estado de qualquer país (LOC/T6)", () => {
    it("insere state_name do lead novo", async () => {
      const { sb, insert } = mockSupabase({ data: { id: "lead-new" }, error: null });
      const repo = createLeadRepository(sb);

      await repo.create({
        name: "Ana",
        company: "Corp",
        phone: "11999999999",
        email: "ana@corp.com",
        role: "CDO",
        city: "La Plata",
        state: "B",
        stateName: "Buenos Aires",
        pais: "AR",
      });

      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ state: "B", state_name: "Buenos Aires", pais: "AR" }),
      );
    });

    it("insere state_name null quando não há stateName", async () => {
      const { sb, insert } = mockSupabase({ data: { id: "lead-new" }, error: null });
      const repo = createLeadRepository(sb);

      await repo.create({
        name: "Ana",
        company: "Corp",
        phone: "11999999999",
        email: "ana@corp.com",
        role: "CDO",
        city: "São Paulo",
        state: "SP",
      });

      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ state_name: null }));
    });

    it("updateLocation grava o nome do estado", async () => {
      const { sb, update, updateEq } = mockSupabase({ error: null });
      const repo = createLeadRepository(sb);

      await repo.updateLocation("lead-1", {
        city: "La Plata",
        state: "B",
        stateName: "Buenos Aires",
        pais: "AR",
      });

      expect(update).toHaveBeenCalledWith({
        city: "La Plata",
        state: "B",
        state_name: "Buenos Aires",
        pais: "AR",
      });
      expect(updateEq).toHaveBeenCalledWith("id", "lead-1");
    });
  });

  describe("updateCompanyIdentifiers", () => {
    it("grava apenas site e CNPJ corrigidos pelo gerente", async () => {
      const { sb, from, update, updateEq } = mockSupabase({ error: null });
      const repo = createLeadRepository(sb);

      await repo.updateCompanyIdentifiers("lead-1", {
        companySite: "https://a.com",
        cnpj: null,
      });

      expect(from).toHaveBeenCalledWith("leads");
      expect(update).toHaveBeenCalledWith({ company_site: "https://a.com", cnpj: null });
      expect(updateEq).toHaveBeenCalledWith("id", "lead-1");
      expect(update.mock.calls[0][0]).not.toHaveProperty("business_description");
    });

    it("propaga erro do update", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createLeadRepository(sb);

      await expect(
        repo.updateCompanyIdentifiers("lead-1", {
          companySite: "https://a.com",
          cnpj: "11222333000181",
        }),
      ).rejects.toThrow("update failed");
    });
  });

  describe("create com país", () => {
    it("insere pais informado e state nulo", async () => {
      const { sb, insert } = mockSupabase({ data: { id: "lead-new" }, error: null });
      const repo = createLeadRepository(sb);

      await repo.create({
        name: "Ana",
        company: "Corp",
        phone: "11999999999",
        email: "ana@corp.com",
        role: "CDO",
        city: "Toronto",
        pais: "CA",
      });

      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ city: "Toronto", state: null, pais: "CA" }),
      );
    });
  });
});
