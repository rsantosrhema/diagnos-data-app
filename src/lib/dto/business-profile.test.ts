import { describe, it, expect } from "vitest";
import { toBusinessProfileDTO } from "./business-profile";
import type { BusinessProfileRow } from "@/lib/repository/business-profile-repo";

const perfilGerado = {
  descricao_curta: "Perfil gerado a partir das fontes públicas da empresa",
  modelo_negocio: "distribuicao_atacado" as const,
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B" as const,
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

const perfilEditado = {
  ...perfilGerado,
  descricao_curta: "Perfil revisado manualmente pelo gerente comercial",
};

const identidade = {
  status: "confirmada" as const,
  confianca: 0.9,
  justificativa: "Site e CNPJ coerentes",
  fontes_coerentes: ["site", "cnpj"] as ("site" | "cnpj" | "frase")[],
  alertas: ["UF do CNPJ (RJ) difere da UF informada (SP)"],
};

const fontes = {
  cnpj: { status: "ok" as const },
  site: {
    status: "ok" as const,
    url: "https://empresa.com.br",
    titulo: "Empresa",
    caracteres: 120,
  },
  frase: { status: "ok" as const },
};

const entradas = {
  descricao: "Vendemos alimentos para supermercados do interior",
  site: "https://empresa.com.br",
  cnpj: "11222333000181",
};

function makeRow(overrides: Partial<BusinessProfileRow> = {}): BusinessProfileRow {
  return {
    lead_id: "lead-1",
    status: "gerado",
    origem: "llm",
    fontes,
    perfil_gerado: perfilGerado,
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
    gerado_em: "2026-12-08T11:00:00.000Z",
    modelo_negocio: null,
    pais: null,
    uf: null,
    municipio: null,
    created_at: "2026-12-08T10:00:00.000Z",
    updated_at: "2026-12-08T12:00:00.000Z",
    ...overrides,
  };
}

const DTO_KEYS = [
  "leadId",
  "status",
  "origem",
  "perfil",
  "perfilGerado",
  "editado",
  "identidade",
  "fontes",
  "entradas",
  "semPerfil",
  "modelo",
  "erro",
  "geradoEm",
  "editadoEm",
  "editadoPorEmail",
  "confirmadoEm",
  "confirmadoPorEmail",
  "entradasEditadasEm",
  "entradasEditadasPorEmail",
];

describe("toBusinessProfileDTO", () => {
  it("usa perfil_editado quando existe e marca editado", () => {
    const dto = toBusinessProfileDTO(
      makeRow({
        perfil_editado: perfilEditado,
        editado_por: "manager-1",
        editado_por_email: "gerente@rhema.com",
        editado_em: "2026-12-08T11:30:00.000Z",
      }),
      entradas,
    );

    expect(dto.perfil).toEqual(perfilEditado);
    expect(dto.perfilGerado).toEqual(perfilGerado);
    expect(dto.editado).toBe(true);
    expect(dto.editadoEm).toBe("2026-12-08T11:30:00.000Z");
    expect(dto.editadoPorEmail).toBe("gerente@rhema.com");
  });

  it("usa perfil_gerado quando não há edição", () => {
    const dto = toBusinessProfileDTO(makeRow(), entradas);

    expect(dto.perfil).toEqual(perfilGerado);
    expect(dto.perfilGerado).toEqual(perfilGerado);
    expect(dto.editado).toBe(false);
    expect(dto.editadoEm).toBeNull();
    expect(dto.editadoPorEmail).toBeNull();
  });

  it("devolve perfil nulo quando não há perfil gerado nem editado", () => {
    const dto = toBusinessProfileDTO(makeRow({ perfil_gerado: null, status: "falha" }), entradas);

    expect(dto.perfil).toBeNull();
    expect(dto.perfilGerado).toBeNull();
    expect(dto.editado).toBe(false);
  });

  it("jsonb inválido em identidade vira null sem lançar", () => {
    const dto = toBusinessProfileDTO(makeRow({ identidade: { status: "x" } }), entradas);

    expect(dto.identidade).toBeNull();
  });

  it("jsonb inválido em fontes vira null sem lançar", () => {
    const dto = toBusinessProfileDTO(makeRow({ fontes: { cnpj: "x" } }), entradas);

    expect(dto.fontes).toBeNull();
  });

  it("expõe a autoria da correção de site e CNPJ (REV-30)", () => {
    const dto = toBusinessProfileDTO(
      makeRow({
        entradas_editadas_por_email: "gerente@rhema.com",
        entradas_editadas_em: "2026-12-08T11:45:00.000Z",
      }),
      entradas,
    );

    expect(dto.entradasEditadasEm).toBe("2026-12-08T11:45:00.000Z");
    expect(dto.entradasEditadasPorEmail).toBe("gerente@rhema.com");
  });

  it("devolve as entradas e os campos de status/erro como vieram do banco", () => {
    const dto = toBusinessProfileDTO(
      makeRow({ status: "falha", erro: "Não foi possível gerar o perfil" }),
      entradas,
    );

    expect(dto.status).toBe("falha");
    expect(dto.erro).toBe("Não foi possível gerar o perfil");
    expect(dto.entradas).toEqual(entradas);
    expect(dto.modelo).toBe("deepseek/deepseek-v4.1-flash");
  });

  it("não expõe chaves além das do contrato", () => {
    const dto = toBusinessProfileDTO(makeRow(), entradas);

    expect(Object.keys(dto).sort()).toEqual([...DTO_KEYS].sort());
  });
});
