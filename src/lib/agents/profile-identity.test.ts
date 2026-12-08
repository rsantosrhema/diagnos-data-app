import { describe, it, expect } from "vitest";
import { identityFromProfile } from "./profile-identity";
import { identidadeEmpresaSchema } from "./types";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type {
  AgentBusinessProfile,
  BusinessProfile,
  CnpjDados,
} from "@/lib/business-profile/schema";

const PERFIL: BusinessProfile = {
  descricao_curta: "Distribuidora atacadista de alimentos e bebidas para o varejo.",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "distribuição atacadista de alimentos",
  o_que_vende: ["alimentos", "bebidas"],
  publico: "B2B",
  clientes_alvo: "supermercados e mercearias",
  canais: ["venda direta"],
  palavras_chave_mercado: ["atacado alimentar"],
  tipos_concorrente: ["distribuidoras atacadistas"],
};

const CNPJ: CnpjDados = {
  razao_social: "DISTRIBUIDORA SILVA SA",
  nome_fantasia: "Grupo Silva",
  cnae_principal: { codigo: "4637107", descricao: "Comércio atacadista de alimentos" },
  cnaes_secundarios: [],
  municipio: "Votorantim",
  uf: "SP",
  situacao_cadastral: "ATIVA",
  porte: "DEMAIS",
  data_inicio_atividade: "2001-02-03",
};

function perfilNegocio(
  overrides: Partial<AgentBusinessProfile> = {},
): AgentBusinessProfile {
  return {
    perfil: PERFIL,
    identidade: {
      status: "confirmada",
      confianca: 0.85,
      justificativa: "Site e CNPJ descrevem o mesmo negócio.",
      fontes_coerentes: ["site", "cnpj"],
      alertas: [],
    },
    cnpj: CNPJ,
    site: "https://empresa.com.br",
    editado_pelo_gerente: false,
    confirmado_em: "2026-12-08T12:00:00Z",
    ...overrides,
  };
}

function makePayload(overrides: Partial<AgentPayload> = {}): AgentPayload {
  return {
    versao: "1.0",
    solicitante: { nome: "Ana", cargo: "Diretora" },
    empresa: {
      nome: "Grupo Silva",
      porte: "51 a 200",
      segmento: "Varejo",
      funcionarios: "51 a 200",
      faturamento: "R$ 5 a 50 milhões",
      cidade: "São Paulo",
      estado: "SP",
      dominio_email: "gruposilva.com.br",
    },
    contexto: {},
    perfil_empresa: {},
    respostas: [
      {
        dimensao_id: "d01",
        dimensao: "Governança",
        pergunta: "Como a empresa governa dados?",
        nivel: 2,
        peso: 10,
        resposta: "Ad hoc",
      },
    ],
    resposta_comercial: { pergunta: "Qual a faixa de investimento?", resposta: "Até R$ 50 mil" },
    score: { valor: 2.1, faixa: "Emergente", descricao: "Início" },
    risco: { dimensao_id: "d01", nivel: 2 },
    desequilibrio: false,
    consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-23T12:00:00Z" },
    ...overrides,
  };
}

describe("identityFromProfile", () => {
  it("mapeia o perfil confirmado com site e CNPJ (MERC-08)", () => {
    const identidade = identityFromProfile(
      makePayload({ perfil_negocio: perfilNegocio() }),
    );

    expect(identidade).toEqual({
      status: "confirmada",
      nome_pesquisado: "Grupo Silva",
      pontuacao: 0.85,
      sinais: ["perfil", "nome", "site", "cnpj"],
      origem: "perfil",
      site: "https://empresa.com.br",
      descricao: "Distribuidora atacadista de alimentos e bebidas para o varejo.",
      fontes: ["https://empresa.com.br"],
      verificacao_llm: "sim",
      dominio_email: { uso: "ausente" },
    });
    expect(identidadeEmpresaSchema.parse(identidade)).toEqual(identidade);
  });

  it("usa a razão social quando não há nome fantasia", () => {
    const identidade = identityFromProfile(
      makePayload({
        perfil_negocio: perfilNegocio({ cnpj: { ...CNPJ, nome_fantasia: null } }),
      }),
    );

    expect(identidade?.nome_pesquisado).toBe("DISTRIBUIDORA SILVA SA");
  });

  it("não marca o sinal cnpj no perfil provável sem dados de CNPJ", () => {
    const identidade = identityFromProfile(
      makePayload({
        perfil_negocio: perfilNegocio({
          cnpj: null,
          identidade: { ...perfilNegocio().identidade, status: "provavel", confianca: 0.6 },
        }),
      }),
    );

    expect(identidade).not.toBeNull();
    expect(identidade!.status).toBe("provavel");
    expect(identidade!.sinais).toEqual(["perfil", "nome", "site"]);
    expect(identidade!.sinais).not.toContain("cnpj");
    expect(identidade!.nome_pesquisado).toBe("Grupo Silva");
    expect(identidade!.fontes).toEqual(["https://empresa.com.br"]);
    expect(identidadeEmpresaSchema.parse(identidade)).toEqual(identidade);
  });

  it("devolve null para divergente, insuficiente e sem perfil", () => {
    for (const status of ["divergente", "insuficiente"] as const) {
      expect(
        identityFromProfile(
          makePayload({
            perfil_negocio: perfilNegocio({
              identidade: { ...perfilNegocio().identidade, status },
            }),
          }),
        ),
      ).toBeNull();
    }

    expect(identityFromProfile(makePayload())).toBeNull();
  });
});
