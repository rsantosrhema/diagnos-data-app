import { z } from "zod";
import type { LanguageModel } from "ai";
import { generateValidatedJson } from "./llm-json";
import type { GenerateValidatedJsonOptions } from "./llm-json";
import { RESEARCHER_SYSTEM_PROMPT } from "./research-prompts";
import { sanitizeUntrusted } from "./sanitize";

const MAX_PLANNED_TEXT_CHARS = 300;
const PLANNER_MAX_OUTPUT_TOKENS = 8_000;
const PLANNER_ATTEMPTS = 2;

export const perguntaPlanoSchema = z
  .object({
    tema: z.string().min(1),
    pergunta: z.string().min(1),
    query: z.string().min(1),
  })
  .strict();

export type PerguntaPlano = z.infer<typeof perguntaPlanoSchema>;

export const researchPlanSchema = z
  .object({
    identidade_confere: z.enum(["sim", "nao", "incerto"]),
    justificativa_identidade: z.string(),
    perguntas: z.array(perguntaPlanoSchema).min(3),
  })
  .strict();

export type ResearchPlan = z.infer<typeof researchPlanSchema>;

export const achadoBrutoSchema = z
  .object({
    tema: z.string(),
    pergunta: z.string(),
    achado: z.string(),
    fontes: z.array(z.string()),
  })
  .strict();

export type AchadoBruto = z.infer<typeof achadoBrutoSchema>;

export const gapAnalysisSchema = z
  .object({
    achados: z.array(achadoBrutoSchema),
    lacunas: z.array(z.string()),
    novas_buscas: z.array(perguntaPlanoSchema),
  })
  .strict();

export type GapAnalysis = z.infer<typeof gapAnalysisSchema>;

export const synthesisSchema = z
  .object({
    achados: z.array(achadoBrutoSchema),
    lacunas: z.array(z.string()),
  })
  .strict();

export type Synthesis = z.infer<typeof synthesisSchema>;

export type GenerateFn = NonNullable<GenerateValidatedJsonOptions<unknown>["generate"]>;

function cleanLine(value: string): string {
  return sanitizeUntrusted(value, MAX_PLANNED_TEXT_CHARS)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PLANNED_TEXT_CHARS);
}

export function sanitizePlannedQueries(
  perguntas: { tema: string; pergunta: string; query: string }[],
  max: number,
): PerguntaPlano[] {
  const result: PerguntaPlano[] = [];

  for (const item of perguntas.slice(0, Math.max(0, max))) {
    const tema = cleanLine(item.tema);
    const pergunta = cleanLine(item.pergunta);
    const query = cleanLine(item.query);
    if (!tema || !pergunta || !query) continue;
    result.push({ tema, pergunta, query });
  }

  return result;
}

export function createResearchPlanner(deps: { llm: LanguageModel; generate?: GenerateFn }) {
  function run<T>(prompt: string, schema: GenerateValidatedJsonOptions<T>["schema"]): Promise<T> {
    return generateValidatedJson({
      llm: deps.llm,
      system: RESEARCHER_SYSTEM_PROMPT,
      prompt,
      schema,
      maxOutputTokens: PLANNER_MAX_OUTPUT_TOKENS,
      attempts: PLANNER_ATTEMPTS,
      generate: deps.generate,
    });
  }

  return {
    plan(prompt: string): Promise<ResearchPlan> {
      return run(prompt, researchPlanSchema);
    },

    gaps(prompt: string): Promise<GapAnalysis> {
      return run(prompt, gapAnalysisSchema);
    },

    synthesize(prompt: string): Promise<Synthesis> {
      return run(prompt, synthesisSchema);
    },
  };
}
