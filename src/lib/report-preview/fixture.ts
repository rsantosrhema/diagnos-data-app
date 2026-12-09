import type { PortalDTO } from "@/lib/dto/portal";
import { getStageByFaixa } from "@/lib/cmmi/stages";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";

// Empresa fictícia da prévia do relatório na landing. Nunca usar dados de lead real aqui.

type PreviewData = Pick<PortalDTO, "score" | "dimensions" | "risk" | "imbalance" | "stage" | "analysis" | "insights"> & {
  empresa: string;
  segmento: string;
  local: string;
};

// Níveis 1–5 por dimensão, na ordem do contrato (d01–d10): Qualidade de Dados é o maior risco
const LEVELS = [2, 3, 4, 1, 2, 3, 3, 4, 2, 3] as const;

const dimensions = SCREENER_CONTRACT.dimensoes.map((dim, index) => {
  const nivel = LEVELS[index] ?? 1;
  return {
    id: dim.id,
    name: dim.nome,
    nivel,
    peso: dim.peso,
    pesoPadrao: dim.peso,
    areaDmbok: dim.area_dmbok,
    score: nivel * dim.peso,
    pergunta: dim.pergunta,
    resposta: dim.opcoes.find((opcao) => opcao.nivel === nivel)?.texto ?? "",
  };
});

const scoreValue = dimensions.reduce((sum, d) => sum + d.nivel * d.peso, 0) / 100;
const band =
  SCREENER_CONTRACT.scoring.faixas.find((faixa) => scoreValue >= faixa.min && scoreValue < faixa.max) ??
  SCREENER_CONTRACT.scoring.faixas[SCREENER_CONTRACT.scoring.faixas.length - 1];
const lowest = dimensions.reduce((min, d) => (d.nivel < min.nivel ? d : min), dimensions[0]);
const levels = dimensions.map((d) => d.nivel);
// Mesma regra do relatório: desequilíbrio quando mais de 3 níveis separam a maior e a menor dimensão
const imbalance = Math.max(...levels) - Math.min(...levels) > 3;
const byId = (id: string) => dimensions.find((d) => d.id === id)?.name ?? id;

export const REPORT_PREVIEW: PreviewData = {
  empresa: "Exemplo Indústria Ltda.",
  segmento: "Indústria de componentes metálicos",
  local: "Campinas, SP",
  score: { valor: scoreValue, faixa: band.rotulo, descricao: band.descricao },
  dimensions,
  risk: { id: lowest.id, name: lowest.name, nivel: lowest.nivel },
  imbalance,
  stage: getStageByFaixa(band.rotulo),
  insights: {
    bullets: [
      {
        prioridade: "alta",
        titulo: "Um número só para o faturamento",
        texto: `Comercial e financeiro fecham o mês com valores diferentes. Sem regras de qualidade em ${byId("d04")}, cada reunião começa discutindo qual planilha está certa.`,
        dimensao_ids: ["d04", "d01"],
      },
      {
        prioridade: "alta",
        titulo: "Dono para os dados críticos",
        texto: "Cadastro de clientes e de produtos não tem responsável formal. Nomear donos é o passo mais barato para reduzir retrabalho.",
        dimensao_ids: ["d01", "d06"],
      },
      {
        prioridade: "media",
        titulo: "Rastrear de onde vem cada indicador",
        texto: "Os relatórios de produção saem de três sistemas sem documentação da origem. Um dicionário mínimo dos 20 indicadores principais encurta auditorias.",
        dimensao_ids: ["d05"],
      },
      {
        prioridade: "baixa",
        titulo: "Preparar a base para IA",
        texto: "Antes de pilotos de IA, consolidar o histórico de manutenção numa base única evita modelos treinados com dado incompleto.",
        dimensao_ids: ["d09", "d03"],
      },
    ],
  },
  analysis: {
    resumo:
      "A empresa tem uma base técnica acima da média do porte, mas a falta de governança faz os números divergirem entre áreas.",
    dores: [],
    contexto_concorrentes: [
      {
        nome: "Concorrente A",
        contexto: "Fabricante regional de peças usinadas, com portal de pedidos para distribuidores e estoque integrado.",
        diferencial: "Prazo de entrega informado em tempo real ao cliente.",
      },
      {
        nome: "Concorrente B",
        contexto: "Grupo do mesmo porte que centralizou indicadores de produção e qualidade num único painel.",
        diferencial: "Indicador de refugo acompanhado por turno.",
      },
    ],
    referencias_mercado: [
      {
        nome: "Referência do setor",
        contexto: "Líder nacional do segmento que usa dados de sensores para manutenção preditiva das prensas.",
        diferencial: "Parada não planejada caiu depois do monitoramento contínuo.",
      },
    ],
    posicionamento_setor:
      "Frente aos concorrentes mapeados na região, a empresa está atrás em confiabilidade dos números e à frente em integração de sistemas. Resolver a qualidade dos dados coloca a operação no patamar das referências do setor.",
    oportunidade_principal: "Transformar a integração que já existe em indicadores confiáveis para a diretoria.",
  },
};

export const PREVIEW_LEVELS: number[] = dimensions.map((d) => d.nivel);
