import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { METHOD_NOTE } from "@/lib/maturity/methodology";

export type PublicMethodology = {
  dimensions: { id: string; nome: string; areaDmbok: string }[];
  levels: { nivel: number; rotulo: string }[];
  bands: { rotulo: string; descricao: string }[];
  reference: string;
  disclaimer: string;
};

export function getPublicMethodology(): PublicMethodology {
  return {
    dimensions: SCREENER_CONTRACT.dimensoes.map((d) => ({
      id: d.id,
      nome: d.nome,
      areaDmbok: d.area_dmbok,
    })),
    levels: SCREENER_CONTRACT.meta.escala_niveis.map((n) => ({
      nivel: n.nivel,
      rotulo: n.rotulo,
    })),
    bands: SCREENER_CONTRACT.scoring.faixas.map((f) => ({
      rotulo: f.rotulo,
      descricao: f.descricao,
    })),
    reference: METHOD_NOTE,
    disclaimer: SCREENER_CONTRACT.meta.aviso_metodologico,
  };
}
