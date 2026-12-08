import { z } from "zod";
import { businessProfileSchema } from "@/lib/business-profile/schema";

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
