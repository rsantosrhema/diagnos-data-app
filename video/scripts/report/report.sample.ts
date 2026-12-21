import { it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateScreenerPdf } from "@/lib/report/report-generator";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import type { GeneratePdfInput } from "@/lib/service/screen-service";

// Mesmos níveis do lead fictício criado por capture-screens.mjs (d01..d10)
const LEVELS = [3, 3, 4, 1, 3, 3, 3, 3, 2, 3];

const dimensionScores = SCREENER_CONTRACT.dimensoes.map((d, i) => ({
  name: d.nome,
  nivel: LEVELS[i],
  peso: d.peso,
  pesoPadrao: d.peso,
  areaDmbok: d.area_dmbok,
}));
const band = SCREENER_CONTRACT.scoring.faixas.find((f) => f.rotulo === "Estruturado")!;

// Sem `analysis` (contexto de mercado) e sem `arsenal`: o vídeo só mostra capa, índice e plano de ação.
const input: GeneratePdfInput = {
  respondentName: "Ana Souza",
  band: { rotulo: band.rotulo, descricao: band.descricao },
  dimensionScores,
  riskDimension: { name: "Qualidade de Dados", nivel: 1 },
  imbalance: false,
  commercialAnswer: "Entre R$ 250 mil e R$ 1 milhão",
  location: { city: "São Paulo", state: "SP", pais: "BR" },
  insights: {
    bullets: [
      { titulo: "Qualidade primeiro", texto: "Definir regras de validação para os indicadores de receita antes de novos modelos.", prioridade: "alta" },
      { titulo: "Indicador com dono", texto: "Nomear um responsável por domínio de dados e por métrica crítica.", prioridade: "alta" },
      { titulo: "Uma regra para todos", texto: "Publicar um glossário único de métricas entre Comercial e Financeiro.", prioridade: "media" },
      { titulo: "Acesso sob controle", texto: "Revisar perfis de acesso aos dados sensíveis e registrar a base legal (LGPD).", prioridade: "media" },
    ],
  },
} as GeneratePdfInput;

it("gera o PDF do lead fictício do vídeo", async () => {
  const out = process.env.REPORT_OUT_DIR;
  if (!out) throw new Error("defina REPORT_OUT_DIR");
  mkdirSync(out, { recursive: true });
  const { pdf } = await generateScreenerPdf(input);
  writeFileSync(join(out, "relatorio-exemplo.pdf"), pdf);
  expect(pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
});
