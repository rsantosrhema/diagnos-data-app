import { describe, it, expect } from "vitest";
import {
  MODELOS_NEGOCIO,
  PUBLICOS,
  SEGMENTO_PARA_MODELO,
  agentBusinessProfileSchema,
  businessProfileSchema,
  cnpjDadosSchema,
  profileIdentitySchema,
  profileSourcesSchema,
  type BusinessProfile,
} from "./schema";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";

const PERFIL: BusinessProfile = {
  descricao_curta: "Distribuidora atacadista de alimentos e bebidas para o varejo.",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "distribuição atacadista de alimentos",
  o_que_vende: ["alimentos", "bebidas", "limpeza"],
  publico: "B2B",
  clientes_alvo: "supermercados e mercearias",
  canais: ["venda direta", "representantes"],
  palavras_chave_mercado: ["atacado alimentar", "food service"],
  tipos_concorrente: ["distribuidoras atacadistas"],
};

const IDENTIDADE = {
  status: "confirmada" as const,
  confianca: 0.85,
  justificativa: "Site e CNPJ descrevem o mesmo negócio.",
  fontes_coerentes: ["site", "cnpj"] as const,
  alertas: [] as string[],
};

const CNPJ_DADOS = {
  razao_social: "EMPRESA SA",
  nome_fantasia: null,
  cnae_principal: { codigo: "4637107", descricao: "Comércio atacadista de alimentos" },
  cnaes_secundarios: [],
  municipio: "Votorantim",
  uf: "SP",
  situacao_cadastral: "ATIVA",
  porte: "DEMAIS",
  data_inicio_atividade: "2001-02-03",
};

describe("businessProfileSchema", () => {
  it("aceita perfil completo válido", () => {
    expect(businessProfileSchema.safeParse(PERFIL).success).toBe(true);
  });

  it("aceita descricao_curta com exatamente 10 e 300 caracteres", () => {
    const dez = "a".repeat(10);
    const trezentos = "a".repeat(300);
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, descricao_curta: dez }).success,
    ).toBe(true);
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, descricao_curta: trezentos }).success,
    ).toBe(true);
  });

  it("recusa descricao_curta com 9 e 301 caracteres", () => {
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, descricao_curta: "a".repeat(9) }).success,
    ).toBe(false);
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, descricao_curta: "a".repeat(301) }).success,
    ).toBe(false);
  });

  it("recusa descricao_curta só com espaços após o trim", () => {
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, descricao_curta: " ".repeat(40) }).success,
    ).toBe(false);
  });

  it("aceita o_que_vende com 1 e 6 itens e recusa 0 e 7", () => {
    const um = ["alimentos"];
    const seis = ["a1", "a2", "a3", "a4", "a5", "a6"];
    const sete = [...seis, "a7"];
    expect(businessProfileSchema.safeParse({ ...PERFIL, o_que_vende: um }).success).toBe(true);
    expect(businessProfileSchema.safeParse({ ...PERFIL, o_que_vende: seis }).success).toBe(true);
    expect(businessProfileSchema.safeParse({ ...PERFIL, o_que_vende: [] }).success).toBe(false);
    expect(businessProfileSchema.safeParse({ ...PERFIL, o_que_vende: sete }).success).toBe(false);
  });

  it("recusa palavras_chave_mercado com 11 itens e aceita 10", () => {
    const dez = Array.from({ length: 10 }, (_, i) => `chave ${i}`);
    const onze = [...dez, "chave 10"];
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, palavras_chave_mercado: dez }).success,
    ).toBe(true);
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, palavras_chave_mercado: onze }).success,
    ).toBe(false);
  });

  it("recusa tipos_concorrente com 6 itens e aceita 5", () => {
    const cinco = ["a1", "a2", "a3", "a4", "a5"];
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, tipos_concorrente: cinco }).success,
    ).toBe(true);
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, tipos_concorrente: [...cinco, "a6"] })
        .success,
    ).toBe(false);
  });

  it("recusa canais com 7 itens e aceita lista vazia", () => {
    expect(businessProfileSchema.safeParse({ ...PERFIL, canais: [] }).success).toBe(true);
    expect(
      businessProfileSchema.safeParse({
        ...PERFIL,
        canais: ["c1", "c2", "c3", "c4", "c5", "c6", "c7"],
      }).success,
    ).toBe(false);
  });

  it("recusa modelo_negocio fora da taxonomia", () => {
    expect(
      businessProfileSchema.safeParse({ ...PERFIL, modelo_negocio: "tecnologia" }).success,
    ).toBe(false);
  });

  it("aceita os 16 modelos de negócio e os 5 públicos", () => {
    for (const modelo of MODELOS_NEGOCIO) {
      const parsed = businessProfileSchema.safeParse({ ...PERFIL, modelo_negocio: modelo });
      expect(parsed.success).toBe(true);
    }
    for (const publico of PUBLICOS) {
      const parsed = businessProfileSchema.safeParse({ ...PERFIL, publico });
      expect(parsed.success).toBe(true);
    }
  });

  it("recusa chave extra (strict)", () => {
    expect(businessProfileSchema.safeParse({ ...PERFIL, extra: 1 }).success).toBe(false);
  });
});

describe("profileIdentitySchema", () => {
  it("aceita identidade válida", () => {
    expect(profileIdentitySchema.safeParse(IDENTIDADE).success).toBe(true);
  });

  it("recusa confianca 1.01 e aceita 1", () => {
    expect(
      profileIdentitySchema.safeParse({ ...IDENTIDADE, confianca: 1.01 }).success,
    ).toBe(false);
    expect(profileIdentitySchema.safeParse({ ...IDENTIDADE, confianca: 1 }).success).toBe(true);
  });

  it("recusa 6 alertas e aceita 5", () => {
    const cinco = Array.from({ length: 5 }, () => "alerta");
    expect(
      profileIdentitySchema.safeParse({ ...IDENTIDADE, alertas: cinco }).success,
    ).toBe(true);
    expect(
      profileIdentitySchema.safeParse({ ...IDENTIDADE, alertas: [...cinco, "sexto"] }).success,
    ).toBe(false);
  });

  it("aceita web como fonte coerente e recusa fonte fora do conjunto", () => {
    expect(
      profileIdentitySchema.safeParse({
        ...IDENTIDADE,
        fontes_coerentes: ["site", "frase", "web", "cnpj"],
      }).success,
    ).toBe(true);
    expect(
      profileIdentitySchema.safeParse({ ...IDENTIDADE, fontes_coerentes: ["busca"] }).success,
    ).toBe(false);
    expect(
      profileIdentitySchema.safeParse({
        ...IDENTIDADE,
        fontes_coerentes: ["site", "cnpj", "frase", "web", "site"],
      }).success,
    ).toBe(false);
  });

  it("recusa status fora do conjunto", () => {
    expect(
      profileIdentitySchema.safeParse({ ...IDENTIDADE, status: "nao_encontrada" }).success,
    ).toBe(false);
  });
});

describe("cnpjDadosSchema", () => {
  it("aceita dados válidos", () => {
    expect(cnpjDadosSchema.safeParse(CNPJ_DADOS).success).toBe(true);
  });

  it("recusa qsa (dado de sócio nunca trafega)", () => {
    expect(
      cnpjDadosSchema.safeParse({
        ...CNPJ_DADOS,
        qsa: [{ nome_socio: "FULANO DE TAL" }],
      }).success,
    ).toBe(false);
  });

  it("aceita CNAE principal nulo", () => {
    expect(cnpjDadosSchema.safeParse({ ...CNPJ_DADOS, cnae_principal: null }).success).toBe(true);
  });
});

describe("profileSourcesSchema", () => {
  it("aceita fontes com CNPJ ok, site ok e frase ok", () => {
    expect(
      profileSourcesSchema.safeParse({
        cnpj: { status: "ok", dados: CNPJ_DADOS },
        site: { status: "ok", url: "https://empresa.com.br", caracteres: 1200 },
        frase: { status: "ok" },
      }).success,
    ).toBe(true);
  });

  it("aceita fontes sem dados de CNPJ e reconhece nao_aplicavel", () => {
    expect(
      profileSourcesSchema.safeParse({
        cnpj: { status: "nao_aplicavel" },
        site: { status: "ausente", caracteres: 0 },
        frase: { status: "ausente" },
      }).success,
    ).toBe(true);
  });

  it("aceita web com status, resultados e caracteres e mantém objeto antigo sem web", () => {
    const comWeb = profileSourcesSchema.safeParse({
      cnpj: { status: "ausente" },
      site: { status: "ok", url: "https://empresa.com.br", caracteres: 1200 },
      frase: { status: "ok" },
      web: { status: "ok", resultados: 3, caracteres: 2400 },
    });
    expect(comWeb.success).toBe(true);
    if (comWeb.success) {
      expect(comWeb.data.web).toEqual({ status: "ok", resultados: 3, caracteres: 2400 });
    }

    const antigo = profileSourcesSchema.safeParse({
      cnpj: { status: "ok", dados: CNPJ_DADOS },
      site: { status: "ok", caracteres: 1200 },
      frase: { status: "ok" },
    });
    expect(antigo.success).toBe(true);
    if (antigo.success) expect(antigo.data.web).toBeUndefined();

    for (const status of ["ok", "vazio", "indisponivel", "ausente", "nao_aplicavel"] as const) {
      expect(
        profileSourcesSchema.safeParse({
          cnpj: { status: "ausente" },
          site: { status: "ausente", caracteres: 0 },
          frase: { status: "ok" },
          web: { status, resultados: 0, caracteres: 0 },
        }).success,
      ).toBe(true);
    }
  });
});

describe("agentBusinessProfileSchema", () => {
  it("aceita o perfil confirmado no formato dos agentes", () => {
    expect(
      agentBusinessProfileSchema.safeParse({
        perfil: PERFIL,
        identidade: IDENTIDADE,
        cnpj: CNPJ_DADOS,
        site: "https://empresa.com.br",
        editado_pelo_gerente: true,
        confirmado_em: "2026-12-08T12:00:00Z",
      }).success,
    ).toBe(true);
  });

  it("recusa perfil com modelo inválido", () => {
    expect(
      agentBusinessProfileSchema.safeParse({
        perfil: { ...PERFIL, modelo_negocio: "tecnologia" },
        identidade: IDENTIDADE,
        cnpj: null,
        site: null,
        editado_pelo_gerente: false,
        confirmado_em: "2026-12-08T12:00:00Z",
      }).success,
    ).toBe(false);
  });
});

describe("SEGMENTO_PARA_MODELO", () => {
  it("cobre as 9 opções de perfil_01 do contrato JSON", () => {
    const opcoes = SCREENER_CONTRACT.perfil_empresa.find((q) => q.id === "perfil_01")?.opcoes;
    expect(opcoes).toHaveLength(9);
    for (const opcao of opcoes ?? []) {
      expect(SEGMENTO_PARA_MODELO[opcao]).toBeDefined();
      expect(MODELOS_NEGOCIO).toContain(SEGMENTO_PARA_MODELO[opcao]);
    }
  });

  it("mapeia os segmentos para o modelo esperado", () => {
    expect(SEGMENTO_PARA_MODELO.Indústria).toBe("industria");
    expect(SEGMENTO_PARA_MODELO.Varejo).toBe("varejo_fisico");
    expect(SEGMENTO_PARA_MODELO.Serviços).toBe("servicos_b2b");
    expect(SEGMENTO_PARA_MODELO.Saúde).toBe("saude");
    expect(SEGMENTO_PARA_MODELO["Finanças/Fintech"]).toBe("financeiro");
    expect(SEGMENTO_PARA_MODELO.Educação).toBe("educacao");
    expect(SEGMENTO_PARA_MODELO.Governo).toBe("setor_publico");
    expect(SEGMENTO_PARA_MODELO.Agronegócio).toBe("agronegocio");
    expect(SEGMENTO_PARA_MODELO.Outro).toBe("outro");
  });
});
