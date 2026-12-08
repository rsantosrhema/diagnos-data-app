import { describe, it, expect } from "vitest";
import {
  confirmProfileSchema,
  generateProfileSchema,
  leadIdParamSchema,
  saveProfileSchema,
  updateInputsSchema,
} from "./business-profile-admin";
import type { BusinessProfile } from "@/lib/business-profile/schema";

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";

function perfil(overrides: Partial<BusinessProfile> = {}): BusinessProfile {
  return {
    descricao_curta: "Distribuidora de alimentos para o varejo do interior paulista.",
    modelo_negocio: "distribuicao_atacado",
    modelo_negocio_detalhe: "Distribuição atacadista de alimentos",
    o_que_vende: ["Alimentos secos"],
    publico: "B2B",
    clientes_alvo: "Supermercados do interior",
    canais: ["Venda direta"],
    palavras_chave_mercado: ["distribuição de alimentos"],
    tipos_concorrente: ["Distribuidoras regionais"],
    ...overrides,
  };
}

describe("leadIdParamSchema", () => {
  it("aceita UUID e recusa outro formato", () => {
    expect(leadIdParamSchema.safeParse(LEAD_ID).success).toBe(true);
    expect(leadIdParamSchema.safeParse("nao-uuid").success).toBe(false);
  });
});

describe("generateProfileSchema", () => {
  it("aceita o corpo mínimo e o regenerate opcional", () => {
    expect(generateProfileSchema.safeParse({ leadId: LEAD_ID }).success).toBe(true);
    expect(
      generateProfileSchema.safeParse({ leadId: LEAD_ID, regenerate: true }).success,
    ).toBe(true);
  });

  it("recusa leadId que não é UUID (REV-06)", () => {
    expect(generateProfileSchema.safeParse({ leadId: "123" }).success).toBe(false);
  });

  it("recusa chaves extras (.strict) (REV-06)", () => {
    expect(
      generateProfileSchema.safeParse({ leadId: LEAD_ID, extra: 1 }).success,
    ).toBe(false);
  });

  it("recusa regenerate que não é boolean (REV-06)", () => {
    const parsed = generateProfileSchema.safeParse({ leadId: LEAD_ID, regenerate: "sim" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].path).toEqual(["regenerate"]);
    }
  });
});

describe("saveProfileSchema", () => {
  it("aceita perfil válido", () => {
    expect(saveProfileSchema.safeParse({ perfil: perfil() }).success).toBe(true);
  });

  it("recusa perfil inválido com o caminho do campo (REV-11)", () => {
    const parsed = saveProfileSchema.safeParse({
      perfil: perfil({ descricao_curta: "curta" }),
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].path).toEqual(["perfil", "descricao_curta"]);
    }
  });

  it("recusa chaves extras (.strict)", () => {
    expect(
      saveProfileSchema.safeParse({ perfil: perfil(), leadId: LEAD_ID }).success,
    ).toBe(false);
  });
});

describe("confirmProfileSchema", () => {
  it("aceita só leadId, com perfil ou com semPerfil (REV-19)", () => {
    expect(confirmProfileSchema.safeParse({ leadId: LEAD_ID }).success).toBe(true);
    expect(
      confirmProfileSchema.safeParse({ leadId: LEAD_ID, perfil: perfil() }).success,
    ).toBe(true);
    expect(
      confirmProfileSchema.safeParse({ leadId: LEAD_ID, semPerfil: true }).success,
    ).toBe(true);
  });

  it("recusa perfil e semPerfil juntos (REV-19)", () => {
    const parsed = confirmProfileSchema.safeParse({
      leadId: LEAD_ID,
      perfil: perfil(),
      semPerfil: true,
    });
    expect(parsed.success).toBe(false);
  });

  it("recusa semPerfil false (literal true) (REV-19)", () => {
    expect(
      confirmProfileSchema.safeParse({ leadId: LEAD_ID, semPerfil: false }).success,
    ).toBe(false);
  });

  it("recusa chaves extras (.strict)", () => {
    expect(
      confirmProfileSchema.safeParse({ leadId: LEAD_ID, managerId: "x" }).success,
    ).toBe(false);
  });
});

describe("updateInputsSchema", () => {
  it("aceita site e CNPJ normalizáveis (REV-29)", () => {
    expect(
      updateInputsSchema.safeParse({
        companySite: "empresa.com.br",
        cnpj: "12.ABC.345/01DE-35",
      }).success,
    ).toBe(true);
  });

  it("recusa CNPJ com DV inválido (REV-29)", () => {
    const parsed = updateInputsSchema.safeParse({
      companySite: "empresa.com.br",
      cnpj: "11222333000182",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].path).toEqual(["cnpj"]);
    }
  });

  it("recusa site interno como localhost (REV-29)", () => {
    const parsed = updateInputsSchema.safeParse({
      companySite: "localhost",
      cnpj: null,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0].path).toEqual(["companySite"]);
    }
  });

  it("recusa chave extra (.strict) (REV-29)", () => {
    expect(
      updateInputsSchema.safeParse({
        companySite: "empresa.com.br",
        cnpj: null,
        businessDescription: "x",
      }).success,
    ).toBe(false);
  });
});
