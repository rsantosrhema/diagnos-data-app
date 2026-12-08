import { z } from "zod";
import { businessProfileSchema } from "@/lib/business-profile/schema";
import { normalizeCompanySite } from "@/lib/validation/site-url";
import { isValidCnpj } from "@/lib/validation/cnpj";

export const leadIdParamSchema = z.string().uuid();

export const generateProfileSchema = z
  .object({
    leadId: z.string().uuid(),
    regenerate: z.boolean().optional(),
  })
  .strict();

export const saveProfileSchema = z
  .object({
    perfil: businessProfileSchema,
  })
  .strict();

export const confirmProfileSchema = z
  .object({
    leadId: z.string().uuid(),
    perfil: businessProfileSchema.optional(),
    semPerfil: z.literal(true).optional(),
  })
  .strict()
  .refine((value) => !(value.perfil && value.semPerfil), {
    message: "Use perfil ou semPerfil, não os dois",
    path: ["semPerfil"],
  });

const SITE_ERROR = "Informe um site válido (ex.: www.suaempresa.com.br)";
const CNPJ_ERROR = "Informe um CNPJ válido";

export const updateInputsSchema = z
  .object({
    companySite: z.string().trim().min(1).max(300),
    cnpj: z.string().trim().max(32).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!normalizeCompanySite(value.companySite).ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: SITE_ERROR,
        path: ["companySite"],
      });
    }
    if (value.cnpj != null && value.cnpj !== "" && !isValidCnpj(value.cnpj)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: CNPJ_ERROR,
        path: ["cnpj"],
      });
    }
  });
