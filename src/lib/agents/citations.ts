import { sanitizeUntrusted } from "./sanitize";
import type { AchadoPesquisa } from "./types";

export type RawAchado = {
  tema: string;
  pergunta: string;
  achado: string;
  fontes: string[];
};

export type FilteredCitations = {
  achados: AchadoPesquisa[];
  lacunasExtras: string[];
};

const MAX_ACHADO_LEN = 600;

export function filterCitations(
  achados: RawAchado[],
  allowedUrls: ReadonlySet<string>,
): FilteredCitations {
  const result: AchadoPesquisa[] = [];
  const lacunasExtras: string[] = [];

  for (const achado of achados) {
    const fontes = [
      ...new Set(
        achado.fontes
          .map((url) => url.trim())
          .filter((url) => url.length > 0 && allowedUrls.has(url)),
      ),
    ];

    if (fontes.length === 0) {
      lacunasExtras.push(achado.pergunta);
      continue;
    }

    result.push({
      tema: achado.tema,
      pergunta: achado.pergunta,
      achado: sanitizeUntrusted(achado.achado, MAX_ACHADO_LEN),
      fontes,
    });
  }

  return { achados: result, lacunasExtras };
}

export function collectSources(...lists: string[][]): string[] {
  return [...new Set(lists.flat())];
}
