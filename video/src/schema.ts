import { z } from "zod";

// Props das composições. Gancho e CTA são props para testes A/B sem duplicar cenas.
// Ao trocar o gancho, troque também a fala correspondente na narração (src/data/narration.json).
export const videoSchema = z.object({
  variant: z.enum(["vertical", "linkedin"]),
  hook: z.object({
    line1: z.string(),
    line2: z.string(),
  }),
  cta: z.object({
    title: z.string(),
    link: z.string(),
  }),
  // Trilha opcional (arquivo em public/), mixada abaixo da voz
  music: z.object({ src: z.string(), volume: z.number().min(0).max(1) }).nullable(),
  // Narração: false renderiza sem áudio (útil para stills de revisão)
  narration: z.boolean(),
});

export type VideoProps = z.infer<typeof videoSchema>;

export const DEFAULT_HOOK = {
  line1: "Investe em IA.",
  line2: "Nem sabe se o relatório está certo.",
};

export const verticalDefaults: VideoProps = {
  variant: "vertical",
  hook: DEFAULT_HOOK,
  cta: { title: "Faça o diagnóstico sem custo", link: "link na bio" },
  music: null,
  narration: true,
};

export const linkedinDefaults: VideoProps = {
  variant: "linkedin",
  hook: DEFAULT_HOOK,
  cta: { title: "Faça o diagnóstico sem custo", link: "link no 1º comentário" },
  music: null,
  narration: true,
};
