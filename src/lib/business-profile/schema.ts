import { z } from "zod";

export const MODELOS_NEGOCIO = [
  "industria",
  "distribuicao_atacado",
  "varejo_fisico",
  "ecommerce",
  "servicos_b2b",
  "servicos_b2c",
  "software_saas",
  "saude",
  "financeiro",
  "educacao",
  "agronegocio",
  "construcao_imobiliario",
  "logistica_transporte",
  "holding_grupo",
  "setor_publico",
  "outro",
] as const;
export type ModeloNegocio = (typeof MODELOS_NEGOCIO)[number];

export const PUBLICOS = ["B2B", "B2C", "B2B2C", "B2G", "misto"] as const;
export type Publico = (typeof PUBLICOS)[number];

export const BUSINESS_PROFILE_STATUSES = ["gerando", "gerado", "confirmado", "falha"] as const;
export type BusinessProfileStatus = (typeof BUSINESS_PROFILE_STATUSES)[number];

export const IDENTIDADE_PERFIL_STATUSES = [
  "confirmada",
  "provavel",
  "divergente",
  "insuficiente",
] as const;

export const businessProfileSchema = z
  .object({
    descricao_curta: z.string().trim().min(10).max(300),
    modelo_negocio: z.enum(MODELOS_NEGOCIO),
    modelo_negocio_detalhe: z.string().trim().min(3).max(200),
    o_que_vende: z.array(z.string().trim().min(2).max(120)).min(1).max(6),
    publico: z.enum(PUBLICOS),
    clientes_alvo: z.string().trim().min(3).max(200),
    canais: z.array(z.string().trim().min(2).max(80)).max(6),
    palavras_chave_mercado: z.array(z.string().trim().min(2).max(60)).min(1).max(10),
    tipos_concorrente: z.array(z.string().trim().min(2).max(120)).min(1).max(5),
  })
  .strict();
export type BusinessProfile = z.infer<typeof businessProfileSchema>;

export const profileIdentitySchema = z
  .object({
    status: z.enum(IDENTIDADE_PERFIL_STATUSES),
    confianca: z.number().min(0).max(1),
    justificativa: z.string().max(500),
    fontes_coerentes: z.array(z.enum(["site", "cnpj", "frase", "web"])).max(4),
    alertas: z.array(z.string().max(200)).max(5),
  })
  .strict();
export type ProfileIdentity = z.infer<typeof profileIdentitySchema>;

export const cnpjDadosSchema = z
  .object({
    razao_social: z.string().max(200),
    nome_fantasia: z.string().max(200).nullable(),
    cnae_principal: z
      .object({ codigo: z.string().max(10), descricao: z.string().max(200) })
      .strict()
      .nullable(),
    cnaes_secundarios: z
      .array(
        z
          .object({ codigo: z.string().max(10), descricao: z.string().max(200) })
          .strict(),
      )
      .max(20),
    municipio: z.string().max(120).nullable(),
    uf: z.string().max(2).nullable(),
    situacao_cadastral: z.string().max(60).nullable(),
    porte: z.string().max(60).nullable(),
    data_inicio_atividade: z.string().max(10).nullable(),
  })
  .strict();
export type CnpjDados = z.infer<typeof cnpjDadosSchema>;

export const profileSourcesSchema = z
  .object({
    cnpj: z
      .object({
        status: z.enum([
          "ok",
          "nao_encontrado",
          "indisponivel",
          "invalido",
          "ausente",
          "nao_aplicavel",
        ]),
        dados: cnpjDadosSchema.optional(),
      })
      .strict(),
    site: z
      .object({
        status: z.enum(["ok", "vazio", "indisponivel", "ausente"]),
        url: z.string().max(300).optional(),
        titulo: z.string().max(200).optional(),
        caracteres: z.number().int().min(0),
      })
      .strict(),
    frase: z.object({ status: z.enum(["ok", "ausente"]) }).strict(),
    web: z
      .object({
        status: z.enum(["ok", "vazio", "indisponivel", "ausente", "nao_aplicavel"]),
        resultados: z.number().int().min(0),
        caracteres: z.number().int().min(0),
      })
      .strict()
      .optional(),
  })
  .strict();
export type ProfileSources = z.infer<typeof profileSourcesSchema>;

// O que os agentes recebem em AgentPayload.perfil_negocio (anexado em memória pelo worker).
export const agentBusinessProfileSchema = z
  .object({
    perfil: businessProfileSchema,
    identidade: profileIdentitySchema,
    cnpj: cnpjDadosSchema.nullable(),
    site: z.string().max(300).nullable(),
    editado_pelo_gerente: z.boolean(),
    confirmado_em: z.string().min(1),
  })
  .strict();
export type AgentBusinessProfile = z.infer<typeof agentBusinessProfileSchema>;

/** Opções de `perfil_01` do contrato JSON → modelo de negócio inicial do editor. */
export const SEGMENTO_PARA_MODELO: Record<string, ModeloNegocio> = {
  Indústria: "industria",
  Varejo: "varejo_fisico",
  Serviços: "servicos_b2b",
  Saúde: "saude",
  "Finanças/Fintech": "financeiro",
  Educação: "educacao",
  Governo: "setor_publico",
  Agronegócio: "agronegocio",
  Outro: "outro",
};
