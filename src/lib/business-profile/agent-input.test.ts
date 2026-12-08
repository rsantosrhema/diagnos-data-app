import { describe, it, expect } from "vitest";
import { toAgentBusinessProfile } from "./agent-input";
import type { BusinessProfileRow } from "@/lib/repository/business-profile-repo";

const perfil = {
  descricao_curta: "Distribuidora de alimentos para o varejo do interior",
  modelo_negocio: "distribuicao_atacado" as const,
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B" as const,
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

const identidade = {
  status: "confirmada" as const,
  confianca: 0.9,
  justificativa: "Site e CNPJ coerentes",
  fontes_coerentes: ["site", "cnpj"] as ("site" | "cnpj" | "frase")[],
  alertas: [],
};

const cnpjDados = {
  razao_social: "Empresa Exemplo Ltda",
  nome_fantasia: "Empresa Exemplo",
  cnae_principal: { codigo: "4632001", descricao: "Comércio atacadista de alimentos" },
  cnaes_secundarios: [],
  municipio: "Sorocaba",
  uf: "SP",
  situacao_cadastral: "ATIVA",
  porte: "DEMAIS",
  data_inicio_atividade: "2010-01-01",
};

const fontes = {
  cnpj: { status: "ok" as const, dados: cnpjDados },
  site: {
    status: "ok" as const,
    url: "https://empresa.com.br",
    titulo: "Empresa",
    caracteres: 120,
  },
  frase: { status: "ok" as const },
};

function makeRow(overrides: Partial<BusinessProfileRow> = {}): BusinessProfileRow {
  return {
    lead_id: "lead-1",
    status: "confirmado",
    origem: "llm",
    fontes,
    perfil_gerado: perfil,
    identidade,
    perfil_editado: null,
    editado_por: null,
    editado_por_email: null,
    editado_em: null,
    perfil_confirmado: perfil,
    sem_perfil: false,
    confirmado_por: "manager-1",
    confirmado_por_email: "gerente@rhema.com",
    confirmado_em: "2026-12-08T12:00:00.000Z",
    modelo: "deepseek/deepseek-v4.1-flash",
    erro: null,
    entradas_editadas_por: null,
    entradas_editadas_por_email: null,
    entradas_editadas_em: null,
    geracao_iniciada_em: null,
    gerado_em: "2026-12-08T11:00:00.000Z",
    modelo_negocio: "distribuicao_atacado",
    pais: "BR",
    uf: "SP",
    municipio: "Sorocaba",
    created_at: "2026-12-08T10:00:00.000Z",
    updated_at: "2026-12-08T12:00:00.000Z",
    ...overrides,
  };
}

describe("toAgentBusinessProfile", () => {
  it("usa perfil_confirmado e marca edição quando perfil_editado existe", () => {
    const editado = { ...perfil, descricao_curta: "Perfil revisado pelo gerente" };
    const result = toAgentBusinessProfile(
      makeRow({ perfil_editado: editado, perfil_confirmado: editado }),
    );

    expect(result).not.toBeNull();
    expect(result?.perfil).toEqual(editado);
    expect(result?.editado_pelo_gerente).toBe(true);
    expect(result?.confirmado_em).toBe("2026-12-08T12:00:00.000Z");
  });

  it("marca editado_pelo_gerente false quando nunca houve edição", () => {
    const result = toAgentBusinessProfile(makeRow());

    expect(result).not.toBeNull();
    expect(result?.perfil).toEqual(perfil);
    expect(result?.editado_pelo_gerente).toBe(false);
  });

  it("devolve null quando o status não é confirmado", () => {
    expect(toAgentBusinessProfile(makeRow({ status: "gerado" }))).toBeNull();
  });

  it("devolve null quando sem_perfil é true", () => {
    expect(toAgentBusinessProfile(makeRow({ sem_perfil: true }))).toBeNull();
  });

  it("devolve null quando perfil_confirmado é inválido", () => {
    expect(
      toAgentBusinessProfile(makeRow({ perfil_confirmado: { ...perfil, modelo_negocio: "x" } })),
    ).toBeNull();
    expect(toAgentBusinessProfile(makeRow({ perfil_confirmado: null }))).toBeNull();
  });

  it("devolve null quando identidade ou fontes não validam", () => {
    expect(toAgentBusinessProfile(makeRow({ identidade: { status: "x" } }))).toBeNull();
    expect(toAgentBusinessProfile(makeRow({ fontes: { cnpj: { status: "ok" } } }))).toBeNull();
  });

  it("preenche cnpj de fontes.cnpj.dados e site de fontes.site.url", () => {
    const result = toAgentBusinessProfile(makeRow());

    expect(result?.cnpj).toEqual(cnpjDados);
    expect(result?.site).toBe("https://empresa.com.br");
  });

  it("usa null quando o CNPJ não foi consultado e o site está ausente", () => {
    const result = toAgentBusinessProfile(
      makeRow({
        fontes: {
          cnpj: { status: "ausente" },
          site: { status: "ausente", caracteres: 0 },
          frase: { status: "ok" },
        },
      }),
    );

    expect(result).not.toBeNull();
    expect(result?.cnpj).toBeNull();
    expect(result?.site).toBeNull();
  });

  it("devolve null quando confirmado_em está ausente", () => {
    expect(toAgentBusinessProfile(makeRow({ confirmado_em: null }))).toBeNull();
  });
});
