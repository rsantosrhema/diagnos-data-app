import { z } from "zod";
import type { AgentPayload } from "@/lib/screener/agent-payload";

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
    key: z.enum(["segmento", "faturamento", "porte", "concorrentes"]),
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
      z.enum(["nome", "nome_parcial", "segmento", "cidade", "estado", "dominio_email"]),
    ),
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

export type { AgentPayload };
