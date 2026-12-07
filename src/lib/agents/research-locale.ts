import type { AgentPayload } from "@/lib/screener/agent-payload";

export interface ResearchLocale {
  pais: string;
  paisNome: string;
  idioma: string;
  idiomaNome: string;
}

// Stub até a F1 (pais-idioma) mesclar: a versão da F1 resolve país e idioma do
// próprio payload e substitui este arquivo.
export function resolveResearchLocale(_payload: AgentPayload): ResearchLocale {
  return { pais: "BR", paisNome: "Brasil", idioma: "pt-BR", idiomaNome: "português" };
}
