import { z } from "zod";
import { sanitizeText } from "./lead";
import { isValidCnpj, normalizeCnpj } from "@/lib/validation/cnpj";
import { normalizeCompanySite } from "@/lib/validation/site-url";

const SITE_ERROR = "Informe um site válido (ex.: www.suaempresa.com.br)";
const CNPJ_ERROR = "Informe um CNPJ válido";

// --- Submission payload ---

const dimensionAnswerSchema = z.object({
  dimensionId: z.string().min(1),
  nivel: z.number().int().min(1).max(5),
});

export const screenerSubmissionSchema = z
  .object({
    leadId: z.string().uuid("leadId inválido").optional(),
    name: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(2, "Nome muito curto").max(120)),
    role: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(2, "Cargo muito curto").max(120))
      .optional(),
    email: z.string().trim().email("Email inválido").max(160),
    consent: z.literal(true, {
      errorMap: () => ({ message: "É necessário consentir para receber o diagnóstico" }),
    }),
    consentText: z.string().min(1).max(2000),
    context: z.record(z.string(), z.string().max(300)),
    profile: z.record(z.string(), z.string().max(300)).optional().default({}),
    answers: z
      .array(dimensionAnswerSchema)
      .min(10, "Responda todas as 10 dimensões")
      .max(10, "Responda apenas as 10 dimensões"),
    commercialAnswer: z.string().max(500).optional().default(""),
    company: z
      .object({
        name: z.string().max(200).optional(),
        size: z.string().max(100).optional(),
      })
      .optional(),
    businessDescription: z
      .string()
      .transform(sanitizeText)
      .pipe(
        z
          .string()
          .min(30, "Descreva em pelo menos 30 caracteres")
          .max(1500, "Use no máximo 1500 caracteres"),
      ),
    companySite: z
      .string()
      .trim()
      .min(1, "Informe o site da empresa")
      .max(300)
      .superRefine((value, ctx) => {
        if (!normalizeCompanySite(value).ok) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: SITE_ERROR });
        }
      })
      .transform((value) => {
        const normalized = normalizeCompanySite(value);
        return normalized.ok ? normalized.url : value;
      }),
    cnpj: z
      .string()
      .trim()
      .max(32)
      .optional()
      .superRefine((value, ctx) => {
        if (value !== undefined && value !== "" && !isValidCnpj(value)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: CNPJ_ERROR });
        }
      })
      .transform((value) => (value ? normalizeCnpj(value) : undefined)),
    website: z.string().optional(), // honeypot
  })
  .strict();

export type ScreenerSubmission = z.infer<typeof screenerSubmissionSchema>;

// --- Agent payload schema (legacy/duplicado — o worker usa @/lib/schemas/agent-payload) ---

const agentRespostaSchema = z.object({
  dimensao_id: z.string(),
  dimensao: z.string(),
  pergunta: z.string(),
  nivel: z.number().int().min(1).max(5),
  peso: z.number().positive(),
  resposta: z.string(),
});

export const agentPayloadSchema = z
  .object({
  versao: z.literal("1.0"),
  solicitante: z.object({ nome: z.string(), cargo: z.string() }),
  empresa: z.object({
    nome: z.string().nullable(),
    porte: z.string().nullable(),
    segmento: z.string().nullable(),
    funcionarios: z.string().nullable(),
    faturamento: z.string().nullable(),
  }),
  contexto: z.record(z.string(), z.string()),
  perfil_empresa: z.record(z.string(), z.string()),
  respostas: z.array(agentRespostaSchema).length(10),
  resposta_comercial: z.object({
    pergunta: z.string(),
    resposta: z.string(),
  }),
  score: z.object({
    valor: z.number(),
    faixa: z.string(),
    descricao: z.string(),
  }),
  risco: z.object({ dimensao_id: z.string(), nivel: z.number().int() }),
  desequilibrio: z.boolean(),
  consentimento: z.object({
    aceito: z.boolean(),
    texto: z.string(),
    aceito_em: z.string(),
  }),
});

export type AgentPayloadValidated = z.infer<typeof agentPayloadSchema>;
