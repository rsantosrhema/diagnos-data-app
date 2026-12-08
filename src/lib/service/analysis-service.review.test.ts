import { describe, expect, it, vi } from "vitest";

const { mockRunResearchWithReview } = vi.hoisted(() => ({
  mockRunResearchWithReview: vi.fn(),
}));

vi.mock("@/lib/agents/orchestrator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agents/orchestrator")>();
  return { ...actual, runResearchWithReview: mockRunResearchWithReview };
});

import { createAnalysisService } from "./analysis-service";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { MarketResearch, MarketAnalysis, InsightsBrief } from "@/lib/agents/types";

const payload: AgentPayload = {
  versao: "1.0",
  solicitante: { nome: "João", cargo: "CTO" },
  empresa: {
    nome: "Corp",
    porte: "Médio",
    segmento: "Indústria",
    funcionarios: "51 a 200",
    faturamento: "R$ 5 a 50 milhões",
  },
  contexto: {},
  perfil_empresa: {},
  respostas: [],
  resposta_comercial: { pergunta: "p", resposta: "r" },
  score: { valor: 3, faixa: "Estruturado", descricao: "d" },
  risco: { dimensao_id: "d01", nivel: 1 },
  desequilibrio: false,
  consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-29" },
};

const research: MarketResearch = {
  empresa: { segmento: "Indústria", faturamento: null, funcionarios: null, nome: "Corp" },
  sections: [],
  sources: [],
};

const analysis: MarketAnalysis = { resumo: "resumo", dores: [], contexto_concorrentes: [] };
const insights: InsightsBrief = { bullets: [{ texto: "Insight", prioridade: "alta" }] };

describe("AnalysisService — orçamento de refações do juiz", () => {
  it("sem judgeMaxRetries explícito, usa o padrão de 1 refação", async () => {
    mockRunResearchWithReview.mockResolvedValue({
      research,
      review: {
        versao_rubrica: "juiz-mercado@2",
        status: "nao_avaliado",
        tentativas: 1,
        tentativa_escolhida: 1,
        score: null,
        limiar: 70,
        notas: [],
        problemas: [],
        historico: [{ tentativa: 1, score: null, aprovado: null }],
        modelo: null,
        esforco: null,
      },
    });

    const service = createAnalysisService({
      queueRepo: {
        enqueue: vi.fn(),
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
        requeue: vi.fn(),
        cancel: vi.fn(),
        resetReadCount: vi.fn(),
        stats: vi.fn(),
        failStale: vi.fn(),
      },
      insightsRepo: {
        upsert: vi.fn().mockResolvedValue(undefined),
        findByLeadId: vi.fn(),
        markStatus: vi.fn(),
        logEvent: vi.fn().mockResolvedValue(undefined),
      },
      orchestrator: {
        research: vi.fn(),
        analyst: vi.fn().mockResolvedValue(analysis),
        writer: vi.fn().mockResolvedValue(insights),
      },
      payloadLoader: async () => payload,
      leadRepo: {
        updateStatus: vi.fn().mockResolvedValue(undefined),
        findById: vi.fn().mockResolvedValue(null),
      },
      generatePdf: vi.fn().mockResolvedValue({
        pdf: Buffer.from("fake-pdf"),
        filename: "diagnostico.pdf",
      }),
      sendEmail: vi.fn().mockResolvedValue(undefined),
    });

    await service.processNext();

    expect(mockRunResearchWithReview).toHaveBeenCalledWith(
      expect.objectContaining({ maxRetries: 1 }),
      payload,
    );
  });
});

describe("AnalysisService — research_review inválido", () => {
  it("não grava researchReview e segue o relatório", async () => {
    mockRunResearchWithReview.mockResolvedValue({
      research,
      review: {
        versao_rubrica: "juiz-mercado@1",
        status: "aprovado",
        tentativas: 1,
        tentativa_escolhida: 1,
        score: 80,
        limiar: 70,
        notas: [],
        problemas: [],
        historico: [{ tentativa: 1, score: 80, aprovado: true, erro: "x".repeat(300) }],
        modelo: null,
        esforco: null,
      },
    });

    const upsert = vi.fn().mockResolvedValue(undefined);
    const logEvent = vi.fn().mockResolvedValue(undefined);
    const ack = vi.fn().mockResolvedValue(undefined);
    const sendEmail = vi.fn().mockResolvedValue(undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const service = createAnalysisService({
      queueRepo: {
        enqueue: vi.fn(),
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack,
        requeue: vi.fn(),
        cancel: vi.fn(),
        resetReadCount: vi.fn(),
        stats: vi.fn(),
        failStale: vi.fn(),
      },
      insightsRepo: {
        upsert,
        findByLeadId: vi.fn(),
        markStatus: vi.fn(),
        logEvent,
      },
      orchestrator: {
        research: vi.fn(),
        analyst: vi.fn().mockResolvedValue(analysis),
        writer: vi.fn().mockResolvedValue(insights),
      },
      payloadLoader: async () => payload,
      leadRepo: {
        updateStatus: vi.fn().mockResolvedValue(undefined),
        findById: vi.fn().mockResolvedValue(null),
      },
      generatePdf: vi.fn().mockResolvedValue({
        pdf: Buffer.from("fake-pdf"),
        filename: "diagnostico.pdf",
      }),
      sendEmail,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).not.toHaveProperty("researchReview");
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(ack).toHaveBeenCalledWith(
      "42",
      "lead-1",
      "analisado",
      undefined,
      expect.any(Number),
    );
    expect(errorSpy).toHaveBeenCalledWith(
      "[analysis-service] research_review inválido:",
      expect.anything(),
    );
    errorSpy.mockRestore();
  });
});
