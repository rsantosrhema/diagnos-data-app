import { z } from "zod";
import { JUDGE_CRITERION_IDS, type JudgeDecision } from "./judge-rubric";
import type { AgentPayload } from "@/lib/screener/agent-payload";

function clampedString(max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.length > max ? truncateAtWord(v, max) : v),
    z.string().max(max),
  );
}

function clampedOptionalString(max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.length > max ? truncateAtWord(v, max) : v),
    z.string().max(max).optional(),
  );
}

function truncateAtWord(text: string, max: number): string {
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export const researchResultSchema = z
  .object({
    title: z.string(),
    url: z.string(),
    snippet: z.string(),
  })
  .strict();
export type ResearchResult = z.infer<typeof researchResultSchema>;

export const researchSectionSchema = z
  .object({
    key: z.enum([
      "segmento",
      "faturamento",
      "porte",
      "concorrentes",
      "mercado",
      "uso_dados",
      "indicadores",
      "concorrentes_similares",
    ]),
    query: z.string(),
    results: z.array(researchResultSchema),
    status: z.enum(["ok", "erro"]),
    error: z.string().optional(),
  })
  .strict();
export type ResearchSection = z.infer<typeof researchSectionSchema>;

export const identidadeStatusSchema = z.enum([
  "confirmada",
  "provavel",
  "nao_encontrada",
]);
export type IdentidadeStatus = z.infer<typeof identidadeStatusSchema>;

export const identidadeEmpresaSchema = z
  .object({
    status: identidadeStatusSchema,
    nome_pesquisado: z.string(),
    pontuacao: z.number().min(0).max(1),
    sinais: z.array(
      z.enum([
        "nome",
        "nome_parcial",
        "segmento",
        "cidade",
        "estado",
        "dominio_email",
        "site",
        "cnpj",
        "perfil",
      ]),
    ),
    origem: z.enum(["perfil", "busca"]).optional(),
    site: z.string().optional(),
    descricao: z.string().optional(),
    fontes: z.array(z.string()),
    verificacao_llm: z.enum(["sim", "nao", "incerto", "nao_executada"]),
    dominio_email: z
      .object({
        uso: z.enum([
          "ausente",
          "ignorado_generico",
          "ignorado_divergente",
          "sem_resultado",
          "confirmou",
        ]),
        dominio: z.string().optional(),
      })
      .strict(),
  })
  .strict();
export type IdentidadeEmpresa = z.infer<typeof identidadeEmpresaSchema>;

export const achadoPesquisaSchema = z
  .object({
    tema: z.string(),
    pergunta: z.string(),
    achado: z.string(),
    fontes: z.array(z.string()).min(1),
  })
  .strict();
export type AchadoPesquisa = z.infer<typeof achadoPesquisaSchema>;

export const consultaPesquisaSchema = z
  .object({
    rodada: z.union([z.literal(1), z.literal(2)]),
    tema: z.string(),
    query: z.string(),
    status: z.enum(["ok", "erro"]),
    resultados: z.array(researchResultSchema),
    error: z.string().optional(),
  })
  .strict();
export type ConsultaPesquisa = z.infer<typeof consultaPesquisaSchema>;

export const aprofundamentoSchema = z
  .object({
    metodologia: z.string(),
    rodadas: z.number().int().min(0).max(2),
    consultas: z.array(consultaPesquisaSchema),
    achados: z.array(achadoPesquisaSchema),
    lacunas: z.array(z.string()),
    encerramento: z.enum([
      "completo",
      "orcamento_esgotado",
      "tempo_esgotado",
      "falha_llm",
    ]),
    feedback_aplicado: z.boolean(),
    idioma: z.string(),
  })
  .strict();
export type Aprofundamento = z.infer<typeof aprofundamentoSchema>;

export const marketResearchSchema = z
  .object({
    empresa: z
      .object({
        segmento: z.string().nullable(),
        faturamento: z.string().nullable(),
        funcionarios: z.string().nullable(),
        nome: z.string().nullable(),
        porte: z.string().nullable().optional(),
        cidade: z.string().nullable().optional(),
        estado: z.string().nullable().optional(),
        pais: z.string().nullable().optional(),
        idioma: z.string().nullable().optional(),
      })
      .strict(),
    sections: z.array(researchSectionSchema),
    sources: z.array(z.string()),
    locale: z
      .object({ pais: z.string(), idioma: z.string(), idiomaBusca: z.string() })
      .strict()
      .optional(),
    identidade: identidadeEmpresaSchema.optional(),
    aprofundamento: aprofundamentoSchema.optional(),
  })
  .strict();
export type MarketResearch = z.infer<typeof marketResearchSchema>;

export const analysisPainSchema = z
  .object({
    dimensao_id: z.string(),
    dimensao: z.string(),
    dor: z.string(),
    evidencia_mercado: z.boolean(),
    confianca: z.number().min(0).max(1),
    nivel_atual: z.number().int().min(1).max(5).optional(),
    impacto_negocio: clampedOptionalString(300),
    recomendacao_curta: clampedOptionalString(300),
  })
  .strict();
export type AnalysisPain = z.infer<typeof analysisPainSchema>;

export const competitorContextSchema = z
  .object({
    nome: z.string(),
    contexto: z.string(),
    url: z.string().optional(),
    diferencial: clampedOptionalString(300),
  })
  .strict();
export type CompetitorContext = z.infer<typeof competitorContextSchema>;

export const marketAnalysisSchema = z
  .object({
    resumo: z.string(),
    dores: z.array(analysisPainSchema),
    contexto_concorrentes: z.array(competitorContextSchema),
    referencias_mercado: z.array(competitorContextSchema).max(4).optional(),
    posicionamento_setor: clampedOptionalString(500),
    oportunidade_principal: clampedOptionalString(300),
  })
  .strict();
export type MarketAnalysis = z.infer<typeof marketAnalysisSchema>;

export const insightBulletSchema = z
  .object({
    texto: z.string(),
    prioridade: z.enum(["alta", "media", "baixa"]),
    titulo: clampedOptionalString(70),
    dimensao_ids: z.array(z.string()).optional(),
    proximo_passo: clampedOptionalString(300),
  })
  .strict();
export type InsightBullet = z.infer<typeof insightBulletSchema>;

export const insightsBriefSchema = z
  .object({
    bullets: z.array(insightBulletSchema).max(13),
  })
  .strict();
export type InsightsBrief = z.infer<typeof insightsBriefSchema>;

export const judgeCriterionIdSchema = z.enum(JUDGE_CRITERION_IDS);

export const judgeLlmOutputSchema = z
  .object({
    empresa_identificada: z
      .string()
      .max(200)
      .nullish()
      .catch(null)
      .transform((valor) => valor ?? null),
    notas: z
      .array(
        z
          .object({
            criterio: judgeCriterionIdSchema,
            nota: z.number().int().min(0).max(5),
            justificativa: clampedString(300),
          })
          .strict(),
      )
      .length(6)
      .superRefine((notas, ctx) => {
        for (const id of JUDGE_CRITERION_IDS) {
          const count = notas.filter((n) => n.criterio === id).length;
          if (count !== 1) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `critério ${id} deve aparecer exatamente uma vez`,
            });
          }
        }
      }),
    problemas: z
      .array(
        z
          .object({
            criterio: judgeCriterionIdSchema,
            descricao: clampedString(300),
            fonte_url: z.string().optional(),
          })
          .strict(),
      )
      .transform((problemas) => problemas.slice(0, 10)),
    feedback_pesquisador: z
      .object({
        instrucoes: clampedString(1000),
        queries_sugeridas: z
          .array(
            z
              .object({
                key: researchSectionSchema.shape.key,
                query: clampedString(200),
              })
              .strict(),
          )
          .transform((queries) => queries.slice(0, 4)),
        descartar_fontes: z
          .array(z.string())
          .transform((fontes) => fontes.slice(0, 20)),
      })
      .strict(),
    veredito_sugerido: z.enum(["aprovado", "reprovado"]),
  })
  .strict();
export type JudgeLlmOutput = z.infer<typeof judgeLlmOutputSchema>;

export const researchFeedbackSchema = z
  .object({
    tentativa: z.number().int().min(2),
    instrucoes: z.string().max(1000),
    problemas: z.array(z.string().max(300)).max(10),
    criterios_reprovados: z.array(judgeCriterionIdSchema),
    queries_sugeridas: z
      .array(
        z
          .object({
            key: researchSectionSchema.shape.key,
            query: z.string().min(1).max(200),
          })
          .strict(),
      )
      .max(4),
    descartar_fontes: z.array(z.string().max(500)).max(20),
  })
  .strict();
export type ResearchFeedback = z.infer<typeof researchFeedbackSchema>;

export interface JudgeAssessment {
  tentativa: number;
  output: JudgeLlmOutput;
  decision: JudgeDecision;
}

export const researchReviewSchema = z
  .object({
    versao_rubrica: z.string(),
    status: z.enum(["aprovado", "baixa_confianca", "nao_avaliado"]),
    tentativas: z.number().int().min(1),
    tentativa_escolhida: z.number().int().min(1),
    score: z.number().int().min(0).max(100).nullable(),
    limiar: z.number().int(),
    notas: z.array(
      z
        .object({
          criterio: judgeCriterionIdSchema,
          nota: z.number().int().min(0).max(5),
          justificativa: z.string(),
        })
        .strict(),
    ),
    problemas: z.array(z.string()).max(10),
    historico: z.array(
      z
        .object({
          tentativa: z.number().int().min(1),
          score: z.number().int().nullable(),
          aprovado: z.boolean().nullable(),
          erro: z.string().max(200).optional(),
        })
        .strict(),
    ),
    modelo: z.string().nullable(),
    esforco: z.string().nullable(),
  })
  .strict();
export type ResearchReview = z.infer<typeof researchReviewSchema>;

export type { AgentPayload };
