import type { AgentPayload } from "@/lib/schemas/agent-payload";
import {
  getCountry,
  idiomaNome,
  isPaisCode,
  type PaisCode,
} from "@/lib/geo/countries";
import { isQueryLanguage, type QueryLanguage } from "./research-query-templates";

export interface ResearchLocale {
  pais: PaisCode;
  paisNome: string;
  paisNomeBusca: string;
  idioma: string;
  idiomaNome: string;
  idiomaBusca: QueryLanguage;
  isBrasil: boolean;
}

const IDIOMA_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;

export function resolveResearchLocale(
  payload: Pick<AgentPayload, "empresa">,
): ResearchLocale {
  const empresa = payload.empresa;

  const pais: PaisCode = isPaisCode(empresa.pais) ? empresa.pais : "BR";
  const country = getCountry(pais)!;

  const idioma =
    typeof empresa.idioma === "string" && IDIOMA_PATTERN.test(empresa.idioma)
      ? empresa.idioma
      : country.idioma;

  const prefixo = idioma.split("-")[0];
  const idiomaBusca: QueryLanguage = isQueryLanguage(prefixo) ? prefixo : "en";

  return {
    pais,
    paisNome: country.nome,
    paisNomeBusca: idiomaBusca === "pt" ? country.nome : country.nomeEn,
    idioma,
    idiomaNome: idiomaNome(idioma),
    idiomaBusca,
    isBrasil: pais === "BR",
  };
}

export function buildResearchLanguageInstruction(locale: ResearchLocale): string {
  if (locale.isBrasil) {
    return "Pesquise em português do Brasil (pt-BR), priorizando fontes do Brasil. O relatório final é escrito em português do Brasil.";
  }

  return `Pesquise em ${locale.idiomaNome} (${locale.idioma}), o idioma predominante do país da empresa (${locale.paisNome}), priorizando fontes locais desse país. Escreva as consultas de busca em ${locale.idiomaNome}. O relatório final é escrito em português do Brasil.`;
}
