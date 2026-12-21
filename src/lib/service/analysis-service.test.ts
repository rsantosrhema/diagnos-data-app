import { describe, it, expect, vi } from "vitest";
import { createAnalysisService, ARSENAL_SKIP_AFTER_MS } from "./analysis-service";
import type { AnalysisQueueRepository } from "@/lib/repository/analysis-queue-repo";
import type { MarketInsightsRepository } from "@/lib/repository/market-insights-repo";
import type { LeadRepository, LeadRow } from "@/lib/repository/lead-repo";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { MarketResearch, MarketAnalysis, InsightsBrief, JudgeAssessment } from "@/lib/agents/types";
import { computeJudgeDecision, JUDGE_CRITERION_IDS } from "@/lib/agents/judge-rubric";
import { makeArsenal } from "@/lib/agents/commercial-fixture";
import type { AnalyticsEmitter } from "@/lib/analytics/server";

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

const payloadComDimensoes: AgentPayload = {
  ...payload,
  respostas: [
    {
      dimensao_id: "d01",
      dimensao: "Governança de Dados",
      pergunta: "Como a governança é exercida?",
      nivel: 2,
      peso: 15,
      resposta: "Processos definidos informalmente",
    },
  ],
  resposta_comercial: { pergunta: "Qual o orçamento?", resposta: "Até R$ 50 mil" },
  score: { valor: 2, faixa: "Emergente", descricao: "descrição da faixa" },
  risco: { dimensao_id: "d01", nivel: 2 },
  desequilibrio: true,
};

const research: MarketResearch = {
  empresa: { segmento: "Indústria", faturamento: "R$ 5 a 50 milhões", funcionarios: "51 a 200", nome: "Corp" },
  sections: [],
  sources: ["https://example.com"],
};

const analysis: MarketAnalysis = { resumo: "resumo", dores: [], contexto_concorrentes: [] };

const insights: InsightsBrief = { bullets: [{ texto: "Insight", prioridade: "alta" }] };

const arsenal = makeArsenal();

const novoArsenal = makeArsenal({
  servico_recomendado: {
    servico_id: "analytics-bi",
    justificativa: "Recorte novo indicado pelo diagnóstico.",
    dimensoes_atacadas: ["d08"],
  },
});

function mockQueueRepo(overrides: Partial<AnalysisQueueRepository> = {}): AnalysisQueueRepository {
  return {
    enqueue: vi.fn(),
    read: vi.fn(),
    ack: vi.fn(),
    requeue: vi.fn(),
    cancel: vi.fn(),
    resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
    stats: vi.fn(),
    failStale: vi.fn(),
    ...overrides,
  };
}

function mockInsightsRepo(overrides: Partial<MarketInsightsRepository> = {}): MarketInsightsRepository {
  return {
    upsert: vi.fn(),
    findByLeadId: vi.fn(),
    markStatus: vi.fn(),
    logEvent: vi.fn(),
    ...overrides,
  };
}

function mockOrchestrator(overrides: {
  judge?: (input: {
    research: MarketResearch;
    payload: AgentPayload;
    tentativa: number;
  }) => Promise<JudgeAssessment>;
  commercial?: (input: {
    payload: AgentPayload;
    analysis: MarketAnalysis;
    insights: InsightsBrief;
  }) => Promise<ReturnType<typeof makeArsenal>>;
} = {}) {
  const { commercial } = overrides;
  return {
    research: vi.fn().mockResolvedValue(research),
    judge: overrides.judge,
    analyst: vi.fn().mockResolvedValue(analysis),
    writer: vi.fn().mockResolvedValue(insights),
    ...(commercial ? { commercial: vi.fn(commercial) } : {}),
  };
}

function mockGeneratePdf() {
  return vi.fn().mockResolvedValue({
    pdf: Buffer.from("fake-pdf"),
    filename: "diagnostico.pdf",
  });
}

function mockSendEmail() {
  return vi.fn().mockResolvedValue(undefined);
}

type AnalysisLeadRepo = Pick<LeadRepository, "updateStatus" | "findById">;

function mockLeadRepo(overrides: Partial<AnalysisLeadRepo> = {}): AnalysisLeadRepo {
  return {
    updateStatus: overrides.updateStatus ?? vi.fn().mockResolvedValue(undefined),
    findById: overrides.findById ?? vi.fn().mockResolvedValue(null),
  };
}

function mockLeadRow(overrides: Partial<LeadRow> = {}): LeadRow {
  return {
    id: "lead-1",
    name: "João",
    company: "Corp",
    email: "joao@corp.com",
    phone: "11999999999",
    role: "CTO",
    status: "concluido",
    created_at: "2026-08-29T00:00:00.000Z",
    ...overrides,
  };
}

function createService(deps: {
  queueRepo?: AnalysisQueueRepository;
  insightsRepo?: MarketInsightsRepository;
  orchestrator?: ReturnType<typeof mockOrchestrator>;
  judgeMaxRetries?: number;
  judgeInfo?: { modelo: string; esforco: string };
  payloadLoader?: (leadId: string) => Promise<AgentPayload | null>;
  leadRepo?: AnalysisLeadRepo;
  generatePdf?: ReturnType<typeof mockGeneratePdf>;
  sendEmail?: ReturnType<typeof mockSendEmail>;
  now?: () => number;
  analytics?: AnalyticsEmitter;
}) {
  return createAnalysisService({
    queueRepo: deps.queueRepo ?? mockQueueRepo(),
    insightsRepo: deps.insightsRepo ?? mockInsightsRepo(),
    orchestrator: deps.orchestrator ?? mockOrchestrator(),
    ...(deps.judgeMaxRetries !== undefined ? { judgeMaxRetries: deps.judgeMaxRetries } : {}),
    ...(deps.judgeInfo !== undefined ? { judgeInfo: deps.judgeInfo } : {}),
    payloadLoader: deps.payloadLoader ?? (async () => payload),
    leadRepo: deps.leadRepo ?? mockLeadRepo(),
    generatePdf: deps.generatePdf ?? mockGeneratePdf(),
    sendEmail: deps.sendEmail ?? mockSendEmail(),
    ...(deps.now !== undefined ? { now: deps.now } : {}),
    ...(deps.analytics ? { analytics: deps.analytics } : {}),
  });
}

describe("AnalysisService", () => {
  describe("enqueue", () => {
    it("chama queueRepo.enqueue com o leadId e retorna {ok, queued}", async () => {
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
      const service = createService({ queueRepo: mockQueueRepo({ enqueue }) });

      const result = await service.enqueue("lead-1");

      expect(enqueue).toHaveBeenCalledWith("lead-1");
      expect(result).toEqual({ ok: true, queued: true });
    });

    it("propaga erro do enfileiramento (não engole)", async () => {
      const enqueue = vi.fn().mockRejectedValue(new Error("queue down"));
      const service = createService({ queueRepo: mockQueueRepo({ enqueue }) });

      await expect(service.enqueue("lead-1")).rejects.toThrow("queue down");
      expect(enqueue).toHaveBeenCalledWith("lead-1");
    });

    it("failStale repassa o limite ao queueRepo", async () => {
      const failStale = vi.fn().mockResolvedValue(3);
      const service = createService({ queueRepo: mockQueueRepo({ failStale }) });

      const result = await service.failStale(30);

      expect(failStale).toHaveBeenCalledWith(30);
      expect(result).toBe(3);
    });
  });

  describe("processNext", () => {
    it("fila vazia: retorna { processed: false }", async () => {
      const queueRepo = mockQueueRepo({ read: vi.fn().mockResolvedValue(null) });
      const insightsRepo = mockInsightsRepo();
      const service = createService({ queueRepo, insightsRepo });

      const result = await service.processNext();

      expect(result).toEqual({ processed: false });
      expect(insightsRepo.upsert).not.toHaveBeenCalled();
      expect(insightsRepo.markStatus).not.toHaveBeenCalled();
    });

    it("happy path: read → payload → agentes granulares → upsert analisado + ack + log de etapas + e-mail real", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const payloadLoader = vi.fn().mockResolvedValue(payload);
      const orchestrator = mockOrchestrator();
      const upsert = vi.fn().mockResolvedValue(undefined);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert, logEvent });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        payloadLoader,
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(payloadLoader).toHaveBeenCalledWith("lead-1");
      expect(orchestrator.research).toHaveBeenCalledWith(payload);
      expect(orchestrator.analyst).toHaveBeenCalledWith({ research, payload });
      expect(orchestrator.writer).toHaveBeenCalledWith({ analysis, payload });
      expect(upsert).toHaveBeenCalledWith({
        leadId: "lead-1",
        research,
        analysis,
        insights,
        sources: research.sources,
        status: "analisado",
        arsenal: null,
        researchReview: expect.objectContaining({ status: "nao_avaliado" }),
      });
      expect(logEvent).toHaveBeenCalledWith("lead-1", "researcher", "tentativa 1", expect.any(Number));
      expect(logEvent).toHaveBeenCalledWith("lead-1", "analyst", undefined, expect.any(Number));
      expect(logEvent).toHaveBeenCalledWith("lead-1", "writer", undefined, expect.any(Number));
      // pdf/email logados DEPOIS do envio real
      expect(logEvent).toHaveBeenCalledWith("lead-1", "pdf", undefined, expect.any(Number));
      expect(logEvent).toHaveBeenCalledWith("lead-1", "email", undefined, expect.any(Number));
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "analisado", undefined, expect.any(Number));
      // EMAIL-02: e-mail com PDF enriquecido (insights/analysis no input)
      expect(generatePdf).toHaveBeenCalledWith(
        expect.objectContaining({
          insights,
          analysis,
        }),
      );
      expect(sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: expect.any(String),
          subject: expect.stringContaining("João"),
          attachment: expect.objectContaining({ filename: "diagnostico.pdf" }),
        }),
      );
    });

    it("lead com localização: o PDF recebe { city, state, pais } (LOC-16, PAIS-30)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const findById = vi.fn().mockResolvedValue(mockLeadRow({ city: "São Paulo", state: "SP" }));
      const generatePdf = mockGeneratePdf();

      const service = createService({
        queueRepo,
        leadRepo: mockLeadRepo({ findById }),
        generatePdf,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(findById).toHaveBeenCalledWith("lead-1");
      expect(generatePdf).toHaveBeenCalledWith(
        expect.objectContaining({ location: { city: "São Paulo", state: "SP", pais: "BR" } }),
      );
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "analisado", undefined, expect.any(Number));
    });

    it("lead estrangeiro: o PDF recebe { city, state: null, pais } (PAIS-30)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const findById = vi.fn().mockResolvedValue(
        mockLeadRow({ city: "Toronto", state: null, pais: "CA" }),
      );
      const generatePdf = mockGeneratePdf();

      const service = createService({
        queueRepo,
        leadRepo: mockLeadRepo({ findById }),
        generatePdf,
      });

      await service.processNext();

      expect(generatePdf).toHaveBeenCalledWith(
        expect.objectContaining({
          location: { city: "Toronto", state: null, pais: "CA" },
        }),
      );
    });

    it("lead antigo sem localização: o input do PDF não tem a chave location", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const findById = vi.fn().mockResolvedValue(mockLeadRow({ city: null, state: null }));
      const generatePdf = mockGeneratePdf();

      const service = createService({
        queueRepo,
        leadRepo: mockLeadRepo({ findById }),
        generatePdf,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      const pdfInput = generatePdf.mock.calls[0]?.[0];
      expect(pdfInput).toBeDefined();
      expect(pdfInput).not.toHaveProperty("location");
    });

    it("findById falha: o pipeline segue e o PDF é gerado sem localização", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const findById = vi.fn().mockRejectedValue(new Error("db down"));
      const generatePdf = mockGeneratePdf();
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const service = createService({
        queueRepo,
        leadRepo: mockLeadRepo({ findById }),
        generatePdf,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "analisado", undefined, expect.any(Number));
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("localização"), expect.any(Error));
      const pdfInput = generatePdf.mock.calls[0]?.[0];
      expect(pdfInput).not.toHaveProperty("location");
      errorSpy.mockRestore();
    });

    it("falha definitiva: o PDF de fallback também recebe a localização do lead", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
        requeue: vi.fn().mockResolvedValue(undefined),
        resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
      });
      const orchestrator = mockOrchestrator();
      orchestrator.research.mockRejectedValue(new Error("llm down"));
      const findByLeadId = vi.fn().mockResolvedValue({ attempts: 2 } as never);
      const insightsRepo = mockInsightsRepo({ findByLeadId });
      const findById = vi.fn().mockResolvedValue(mockLeadRow({ city: "São Paulo", state: "SP" }));
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        leadRepo: mockLeadRepo({ findById }),
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(generatePdf).toHaveBeenCalledWith(
        expect.objectContaining({ location: { city: "São Paulo", state: "SP", pais: "BR" } }),
      );
      expect(generatePdf).toHaveBeenCalledWith(
        expect.not.objectContaining({ insights: expect.anything() }),
      );
      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it("buildPdfInput mantém os campos anteriores (regressão)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const generatePdf = mockGeneratePdf();

      const service = createService({
        queueRepo,
        payloadLoader: async () => payloadComDimensoes,
        generatePdf,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(generatePdf).toHaveBeenCalledWith(
        expect.objectContaining({
          respondentName: "João",
          band: { rotulo: "Emergente", descricao: "descrição da faixa" },
          // MET-26: a dimensão passa a carregar peso padrão e área DMBOK2.
          dimensionScores: [
            {
              name: "Governança de Dados",
              nivel: 2,
              peso: 15,
              pesoPadrao: 12,
              areaDmbok: "Data Governance",
            },
          ],
          riskDimension: { name: "Governança de Dados", nivel: 2 },
          imbalance: true,
          commercialAnswer: "Até R$ 50 mil",
        }),
      );
      const pdfInput = generatePdf.mock.calls[0]?.[0];
      expect(pdfInput).not.toHaveProperty("location");
    });

    it("dimensionScores carregam peso padrão e área DMBOK2 da dimensão (MET-26)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const generatePdf = mockGeneratePdf();
      const payloadComPesoSetorial: AgentPayload = {
        ...payload,
        respostas: [
          {
            dimensao_id: "d07",
            dimensao: "Segurança e Conformidade (LGPD)",
            pergunta: "Como a segurança é tratada?",
            nivel: 3,
            peso: 13,
            resposta: "Política formalizada",
          },
        ],
        risco: { dimensao_id: "d07", nivel: 3 },
      };

      const service = createService({
        queueRepo,
        payloadLoader: async () => payloadComPesoSetorial,
        generatePdf,
      });

      await service.processNext();

      expect(generatePdf.mock.calls[0]?.[0].dimensionScores).toEqual([
        {
          name: "Segurança e Conformidade (LGPD)",
          nivel: 3,
          peso: 13,
          pesoPadrao: 10,
          areaDmbok: "Data Security",
        },
      ]);
    });

    it("dimensão fora do contrato usa o peso informado e área vazia, sem lançar (MET-26 edge)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const generatePdf = mockGeneratePdf();
      const payloadComDimensaoDesconhecida: AgentPayload = {
        ...payload,
        respostas: [
          {
            dimensao_id: "x99",
            dimensao: "Dimensão Legada",
            pergunta: "p",
            nivel: 2,
            peso: 7,
            resposta: "r",
          },
        ],
        risco: { dimensao_id: "x99", nivel: 2 },
      };

      const service = createService({
        queueRepo,
        payloadLoader: async () => payloadComDimensaoDesconhecida,
        generatePdf,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(generatePdf.mock.calls[0]?.[0].dimensionScores).toEqual([
        {
          name: "Dimensão Legada",
          nivel: 2,
          peso: 7,
          pesoPadrao: 7,
          areaDmbok: "",
        },
      ]);
    });

    it("payload ausente: ack falha + log failed e NÃO envia e-mail", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const payloadLoader = vi.fn().mockResolvedValue(null);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ logEvent });
      const orchestrator = mockOrchestrator();
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        payloadLoader,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(logEvent).toHaveBeenCalledWith("lead-1", "failed", "agent_payload não encontrado para o lead");
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "falha", "agent_payload não encontrado para o lead", expect.any(Number));
      expect(orchestrator.research).not.toHaveBeenCalled();
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it("falha do pipeline com attempts < 2: requeue 1x + NÃO envia e-mail no retry (EMAIL-03 só na falha final)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
        requeue: vi.fn().mockResolvedValue(undefined),
        resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
      });
      const orchestrator = mockOrchestrator();
      orchestrator.research.mockRejectedValue(new Error("llm down"));
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const findByLeadId = vi.fn().mockResolvedValue({ attempts: 1 } as never);
      const insightsRepo = mockInsightsRepo({ logEvent, findByLeadId });
      const updateStatus = vi.fn().mockResolvedValue(undefined);
      const leadRepo = mockLeadRepo({ updateStatus });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        leadRepo,
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(logEvent).toHaveBeenCalledWith("lead-1", "failed", expect.stringContaining("llm down"), expect.any(Number));
      // retry: não arquiva, devolve à fila (com lock), NÃO envia e-mail
      expect(queueRepo.ack).not.toHaveBeenCalled();
      expect(queueRepo.resetReadCount).toHaveBeenCalledWith("42");
      expect(insightsRepo.markStatus).not.toHaveBeenCalled();
      expect(logEvent).toHaveBeenCalledWith("lead-1", "requeue", expect.stringContaining("fila"));
      // lead marcado para reprocessamento manual
      expect(updateStatus).toHaveBeenCalledWith("lead-1", "analise_pendente");
      expect(generatePdf).not.toHaveBeenCalled();
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it("falha do pipeline com attempts < 2 e lock já tomado: encerra sem efeitos (sem requeue duplicado, sem e-mail)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
        requeue: vi.fn().mockResolvedValue(undefined),
        resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: true }),
      });
      const orchestrator = mockOrchestrator();
      orchestrator.research.mockRejectedValue(new Error("llm down"));
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const findByLeadId = vi.fn().mockResolvedValue({ attempts: 1 } as never);
      const insightsRepo = mockInsightsRepo({ logEvent, findByLeadId });
      const updateStatus = vi.fn().mockResolvedValue(undefined);
      const leadRepo = mockLeadRepo({ updateStatus });
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        leadRepo,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(queueRepo.ack).not.toHaveBeenCalled();
      expect(queueRepo.requeue).not.toHaveBeenCalled();
      expect(updateStatus).not.toHaveBeenCalled();
      expect(insightsRepo.markStatus).not.toHaveBeenCalled();
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it("falha do pipeline com attempts >= 2: ack falha definitivo + PDF básico + e-mail (EMAIL-03)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
        requeue: vi.fn().mockResolvedValue(undefined),
        resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
      });
      const orchestrator = mockOrchestrator();
      orchestrator.research.mockRejectedValue(new Error("llm down"));
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const findByLeadId = vi.fn().mockResolvedValue({ attempts: 2 } as never);
      const insightsRepo = mockInsightsRepo({ logEvent, findByLeadId });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(queueRepo.resetReadCount).not.toHaveBeenCalled();
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "falha", expect.stringContaining("llm down"), expect.any(Number));
      expect(generatePdf).toHaveBeenCalledWith(
        expect.not.objectContaining({ insights: expect.anything() }),
      );
      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it("falha de e-mail (Resend down): mantém analisado + loga email_failed (opção A)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const orchestrator = mockOrchestrator();
      const upsert = vi.fn().mockResolvedValue(undefined);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert, logEvent });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();
      sendEmail.mockRejectedValue(new Error("resend down"));

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ status: "analisado" }));
      expect(logEvent).toHaveBeenCalledWith("lead-1", "pdf", undefined, expect.any(Number));
      expect(logEvent).toHaveBeenCalledWith("lead-1", "email_failed", "resend down", undefined);
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "analisado", undefined, expect.any(Number));
    });

    it("falha de PDF: ack falha + marca analise_pendente (relatório não existe)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const orchestrator = mockOrchestrator();
      const upsert = vi.fn().mockResolvedValue(undefined);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert, logEvent });
      const generatePdf = vi.fn().mockRejectedValue(new Error("pdf renderer down"));
      const sendEmail = mockSendEmail();
      const updateStatus = vi.fn().mockResolvedValue(undefined);
      const leadRepo = mockLeadRepo({ updateStatus });

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        leadRepo,
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(logEvent).toHaveBeenCalledWith("lead-1", "pdf_failed", "pdf renderer down", undefined);
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "falha", "Falha ao gerar o PDF do relatório", expect.any(Number));
      expect(updateStatus).toHaveBeenCalledWith("lead-1", "analise_pendente");
    });

    it("chama o agente comercial com a saída do pipeline e loga arsenal entre writer e pdf com a duração exata (ARS-19)", async () => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date("2026-11-24T12:00:00.000Z"));
        const queueRepo = mockQueueRepo({
          read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
          ack: vi.fn().mockResolvedValue(undefined),
        });
        const commercial = vi.fn(async () => {
          vi.advanceTimersByTime(2500);
          return arsenal;
        });
        const orchestrator = mockOrchestrator({ commercial });
        const logEvent = vi.fn().mockResolvedValue(undefined);
        const insightsRepo = mockInsightsRepo({ logEvent });

        const service = createService({ queueRepo, insightsRepo, orchestrator });

        const result = await service.processNext();

        expect(result).toEqual({ processed: true });
        expect(commercial).toHaveBeenCalledTimes(1);
        expect(commercial).toHaveBeenCalledWith({ payload, analysis, insights });
        expect(logEvent).toHaveBeenCalledWith("lead-1", "arsenal", undefined, 2500);
        const steps = logEvent.mock.calls.map((call) => call[1]);
        expect(steps.indexOf("arsenal")).toBeGreaterThan(steps.indexOf("writer"));
        expect(steps.indexOf("arsenal")).toBeLessThan(steps.indexOf("pdf"));
      } finally {
        vi.useRealTimers();
      }
    });

    it("chama o agente comercial e persiste o arsenal com insights sem bullets (ARS-19)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const emptyInsights: InsightsBrief = { bullets: [] };
      const commercial = vi.fn().mockResolvedValue(arsenal);
      const orchestrator = mockOrchestrator({ commercial });
      orchestrator.writer.mockResolvedValue(emptyInsights);
      const upsert = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert });

      const service = createService({ queueRepo, insightsRepo, orchestrator });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(commercial).toHaveBeenCalledTimes(1);
      expect(commercial).toHaveBeenCalledWith({
        payload,
        analysis,
        insights: emptyInsights,
      });
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          leadId: "lead-1",
          insights: emptyInsights,
          arsenal,
          status: "analisado",
        }),
      );
    });

    it("persiste o arsenal no mesmo upsert e o repassa ao PDF (ARS-20)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const commercial = vi.fn().mockResolvedValue(arsenal);
      const orchestrator = mockOrchestrator({ commercial });
      const upsert = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert });
      const generatePdf = mockGeneratePdf();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        generatePdf,
      });

      await service.processNext();

      expect(upsert).toHaveBeenCalledWith({
        leadId: "lead-1",
        research,
        analysis,
        insights,
        sources: research.sources,
        status: "analisado",
        arsenal,
        researchReview: expect.objectContaining({ status: "nao_avaliado" }),
      });
      const pdfInput = generatePdf.mock.calls[0]?.[0];
      expect(pdfInput?.arsenal).toEqual(arsenal);
    });

    it("falha do agente comercial: loga arsenal_failed, mantém analisado e segue sem Arsenal (ARS-21)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
        requeue: vi.fn().mockResolvedValue(undefined),
        resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
      });
      const commercial = vi.fn().mockRejectedValue(new Error("falha simulada"));
      const orchestrator = mockOrchestrator({ commercial });
      const upsert = vi.fn().mockResolvedValue(undefined);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert, logEvent });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        generatePdf,
        sendEmail,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(logEvent).toHaveBeenCalledWith(
        "lead-1",
        "arsenal_failed",
        "falha simulada",
        expect.any(Number),
      );
      expect(upsert).toHaveBeenCalledWith({
        leadId: "lead-1",
        research,
        analysis,
        insights,
        sources: research.sources,
        status: "analisado",
        arsenal: null,
        researchReview: expect.objectContaining({ status: "nao_avaliado" }),
      });
      const pdfInput = generatePdf.mock.calls[0]?.[0];
      expect(pdfInput).toBeDefined();
      expect("arsenal" in pdfInput!).toBe(false);
      expect(sendEmail).toHaveBeenCalledTimes(1);
      expect(queueRepo.ack).toHaveBeenCalledWith("42", "lead-1", "analisado", undefined, expect.any(Number));
      expect(queueRepo.resetReadCount).not.toHaveBeenCalled();
      expect(queueRepo.requeue).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("reprocesso sempre escreve a chave arsenal, com o novo valor ou null (ARS-22)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const commercial = vi
        .fn()
        .mockResolvedValueOnce(arsenal)
        .mockRejectedValueOnce(new Error("falha simulada"))
        .mockResolvedValueOnce(novoArsenal);
      const orchestrator = mockOrchestrator({ commercial });
      const upsert = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert });
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const service = createService({ queueRepo, insightsRepo, orchestrator });

      await service.processNext();
      await service.processNext();
      await service.processNext();

      expect(upsert.mock.calls[0][0]).toEqual(expect.objectContaining({ arsenal }));
      expect(upsert.mock.calls[1][0]).toEqual(expect.objectContaining({ arsenal: null }));
      expect(upsert.mock.calls[2][0]).toEqual(
        expect.objectContaining({ arsenal: novoArsenal }),
      );
      expect(upsert.mock.calls[2][0].arsenal.servico_recomendado.servico_id).toBe("analytics-bi");
      expect(upsert.mock.calls.every(([args]) => "arsenal" in args)).toBe(true);
      errorSpy.mockRestore();
    });

    it("falha do pipeline não chama o agente comercial e o PDF de fallback não tem Arsenal (ARS-23)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const commercial = vi.fn().mockResolvedValue(arsenal);
      const orchestrator = mockOrchestrator({ commercial });
      orchestrator.analyst.mockRejectedValue(new Error("analyst down"));
      const findByLeadId = vi.fn().mockResolvedValue({ attempts: 2 } as never);
      const insightsRepo = mockInsightsRepo({ findByLeadId });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        generatePdf,
        sendEmail,
      });

      await service.processNext();

      expect(commercial).not.toHaveBeenCalled();
      expect(sendEmail).toHaveBeenCalledTimes(1);
      const fallbackInput = generatePdf.mock.calls[0]?.[0];
      expect(fallbackInput).toBeDefined();
      expect("arsenal" in fallbackInput!).toBe(false);
    });

    it("pula o Arsenal quando o job já passou de 420 s e segue com o relatório", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const commercial = vi.fn().mockResolvedValue(arsenal);
      const orchestrator = mockOrchestrator({ commercial });
      const upsert = vi.fn().mockResolvedValue(undefined);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert, logEvent });
      const generatePdf = mockGeneratePdf();
      const sendEmail = mockSendEmail();
      let agora = 1_000_000;
      orchestrator.writer.mockImplementation(async () => {
        agora += ARSENAL_SKIP_AFTER_MS + 1_000;
        return insights;
      });

      const service = createService({
        queueRepo,
        insightsRepo,
        orchestrator,
        generatePdf,
        sendEmail,
        now: () => agora,
      });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      expect(commercial).not.toHaveBeenCalled();
      expect(logEvent).toHaveBeenCalledWith(
        "lead-1",
        "arsenal_failed",
        "pulado: orçamento de tempo do job",
        undefined,
      );
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({ arsenal: null, status: "analisado" }),
      );
      expect(sendEmail).toHaveBeenCalledTimes(1);
      expect(queueRepo.ack).toHaveBeenCalledWith(
        "42",
        "lead-1",
        "analisado",
        undefined,
        expect.any(Number),
      );
    });

    it("roda o Arsenal quando o job ainda está dentro do orçamento de 420 s", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const commercial = vi.fn().mockResolvedValue(arsenal);
      const orchestrator = mockOrchestrator({ commercial });
      let agora = 1_000_000;
      orchestrator.writer.mockImplementation(async () => {
        agora += ARSENAL_SKIP_AFTER_MS;
        return insights;
      });

      const service = createService({
        queueRepo,
        insightsRepo: mockInsightsRepo(),
        orchestrator,
        now: () => agora,
      });

      await service.processNext();

      expect(commercial).toHaveBeenCalledTimes(1);
    });

    it("sem agente comercial no orchestrator: nenhum log de arsenal e comportamento atual (ARS-22)", async () => {
      const queueRepo = mockQueueRepo({
        read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
        ack: vi.fn().mockResolvedValue(undefined),
      });
      const orchestrator = mockOrchestrator();
      const upsert = vi.fn().mockResolvedValue(undefined);
      const logEvent = vi.fn().mockResolvedValue(undefined);
      const insightsRepo = mockInsightsRepo({ upsert, logEvent });
      const generatePdf = mockGeneratePdf();

      const service = createService({ queueRepo, insightsRepo, orchestrator, generatePdf });

      const result = await service.processNext();

      expect(result).toEqual({ processed: true });
      const steps = logEvent.mock.calls.map((call) => call[1]);
      expect(steps).not.toContain("arsenal");
      expect(steps).not.toContain("arsenal_failed");
      expect(upsert.mock.calls[0][0]).toEqual(expect.objectContaining({ arsenal: null }));
      const pdfInput = generatePdf.mock.calls[0]?.[0];
      expect("arsenal" in pdfInput!).toBe(false);
    });
  });
});

function makeJudgeAssessment(
  notas: Partial<Record<(typeof JUDGE_CRITERION_IDS)[number], number>> = {},
): JudgeAssessment {
  const notasCompletas = JUDGE_CRITERION_IDS.map((criterio) => ({
    criterio,
    nota: notas[criterio] ?? 4,
    justificativa: "ok",
  }));

  return {
    tentativa: 1,
    output: {
      empresa_identificada: "Corp",
      notas: notasCompletas,
      problemas: [{ criterio: "identidade_empresa", descricao: "nome divergente" }],
      feedback_pesquisador: {
        instrucoes: "refazer a busca",
        queries_sugeridas: [{ key: "concorrentes", query: "Corp concorrentes" }],
        descartar_fontes: [],
      },
      veredito_sugerido: "reprovado",
    },
    decision: computeJudgeDecision(notasCompletas),
  };
}

describe("AnalysisService — agente juiz", () => {
  function baseQueue() {
    return mockQueueRepo({
      read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
      ack: vi.fn().mockResolvedValue(undefined),
    });
  }

  it("sem juiz: persiste review nao_avaliado", async () => {
    const upsert = vi.fn().mockResolvedValue(undefined);
    const logEvent = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ upsert, logEvent }),
    });

    await service.processNext();

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        researchReview: expect.objectContaining({
          status: "nao_avaliado",
          score: null,
          notas: [],
          modelo: null,
        }),
      }),
    );
    expect(logEvent).toHaveBeenCalledWith("lead-1", "researcher", "tentativa 1", expect.any(Number));
  });

  it("reprova e aprova: loga researcher, judge, research_retry, researcher, judge, analyst…", async () => {
    const logEvent = vi.fn().mockResolvedValue(undefined);
    const upsert = vi.fn().mockResolvedValue(undefined);
    const pesquisas = [research, { ...research, sources: ["https://exemplo.com/2"] }];
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(pesquisas[0])
      .mockResolvedValueOnce(pesquisas[1]);
    const judge = vi
      .fn()
      .mockResolvedValueOnce(
        makeJudgeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))),
      )
      .mockResolvedValueOnce(makeJudgeAssessment());
    const orchestrator = { ...mockOrchestrator({ judge }), research: researchFn };
    const sendEmail = mockSendEmail();

    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ upsert, logEvent }),
      orchestrator,
      sendEmail,
    });

    await service.processNext();

    const steps = logEvent.mock.calls.map((call) => call[1]);
    expect(steps).toEqual([
      "researcher",
      "judge",
      "research_retry",
      "researcher",
      "judge",
      "analyst",
      "writer",
      "pdf",
      "email",
    ]);

    const judgeCall = logEvent.mock.calls.find((call) => call[1] === "judge");
    expect(judgeCall?.[2]).toMatch(/^tentativa 1: reprovado, score \d+\/100/);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        researchReview: expect.objectContaining({ status: "aprovado" }),
      }),
    );
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("juiz e Arsenal no mesmo job: loga as etapas dos dois e persiste review e arsenal", async () => {
    const logEvent = vi.fn().mockResolvedValue(undefined);
    const upsert = vi.fn().mockResolvedValue(undefined);
    const researchFn = vi
      .fn()
      .mockResolvedValueOnce(research)
      .mockResolvedValueOnce({ ...research, sources: ["https://exemplo.com/2"] });
    const judge = vi
      .fn()
      .mockResolvedValueOnce(
        makeJudgeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))),
      )
      .mockResolvedValueOnce(makeJudgeAssessment());
    const commercial = vi.fn().mockResolvedValue(arsenal);
    const orchestrator = { ...mockOrchestrator({ judge, commercial }), research: researchFn };
    const generatePdf = mockGeneratePdf();

    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ upsert, logEvent }),
      orchestrator,
      generatePdf,
    });

    await service.processNext();

    expect(logEvent.mock.calls.map((call) => call[1])).toEqual([
      "researcher",
      "judge",
      "research_retry",
      "researcher",
      "judge",
      "analyst",
      "writer",
      "arsenal",
      "pdf",
      "email",
    ]);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        arsenal,
        researchReview: expect.objectContaining({ status: "aprovado" }),
      }),
    );
    expect(generatePdf.mock.calls[0]?.[0]?.arsenal).toEqual(arsenal);
  });

  it("juiz lança: loga judge com erro, segue o relatório e arquiva analisado", async () => {
    const logEvent = vi.fn().mockResolvedValue(undefined);
    const upsert = vi.fn().mockResolvedValue(undefined);
    const judge = vi.fn().mockRejectedValue(new Error("juiz fora do ar"));
    const queueRepo = baseQueue();
    const sendEmail = mockSendEmail();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const service = createService({
      queueRepo,
      insightsRepo: mockInsightsRepo({ upsert, logEvent }),
      orchestrator: mockOrchestrator({ judge }),
      sendEmail,
    });

    await service.processNext();

    const judgeCall = logEvent.mock.calls.find((call) => call[1] === "judge");
    expect(judgeCall?.[2]).toMatch(/^erro: /);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(queueRepo.ack).toHaveBeenCalledWith(
      "42",
      "lead-1",
      "analisado",
      undefined,
      expect.any(Number),
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        researchReview: expect.objectContaining({ status: "nao_avaliado" }),
      }),
    );
    errorSpy.mockRestore();
  });

  it("baixa confiança: analista recebe o review", async () => {
    const upsert = vi.fn().mockResolvedValue(undefined);
    const judge = vi
      .fn()
      .mockResolvedValue(
        makeJudgeAssessment(Object.fromEntries(JUDGE_CRITERION_IDS.map((id) => [id, 3]))),
      );
    const orchestrator = mockOrchestrator({ judge });

    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ upsert }),
      orchestrator,
      judgeMaxRetries: 0,
    });

    await service.processNext();

    expect(orchestrator.analyst).toHaveBeenCalledWith(
      expect.objectContaining({
        research,
        payload,
        review: expect.objectContaining({ status: "baixa_confianca" }),
      }),
    );
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        researchReview: expect.objectContaining({ status: "baixa_confianca" }),
      }),
    );
  });

  it("falha de logEvent no step judge não derruba o pipeline", async () => {
    const upsert = vi.fn().mockResolvedValue(undefined);
    const logEvent = vi.fn().mockImplementation((_leadId: string, step: string) => {
      if (step === "judge") return Promise.reject(new Error("log down"));
      return Promise.resolve(undefined);
    });
    const judge = vi.fn().mockResolvedValue(makeJudgeAssessment());
    const sendEmail = mockSendEmail();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ upsert, logEvent }),
      orchestrator: mockOrchestrator({ judge }),
      sendEmail,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });
});

describe("AnalysisService — analytics (ANL-15)", () => {
  function fakeAnalytics(overrides: Partial<AnalyticsEmitter> = {}): AnalyticsEmitter {
    return {
      emit: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    };
  }

  function baseQueue() {
    return mockQueueRepo({
      read: vi.fn().mockResolvedValue({ msgId: "42", leadId: "lead-1" }),
      ack: vi.fn().mockResolvedValue(undefined),
    });
  }

  it("PDF gerado emite report_generated e e-mail enviado emite report_email_sent com o leadId do job", async () => {
    const analytics = fakeAnalytics();
    const logEvent = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ logEvent }),
      analytics,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(analytics.emit).toHaveBeenCalledTimes(2);
    expect(analytics.emit).toHaveBeenNthCalledWith(1, "report_generated", {
      leadId: "lead-1",
    });
    expect(analytics.emit).toHaveBeenNthCalledWith(2, "report_email_sent", {
      leadId: "lead-1",
    });
    const emit = analytics.emit as ReturnType<typeof vi.fn>;
    const pdfLogOrder = logEvent.mock.invocationCallOrder.find(
      (_, index) => logEvent.mock.calls[index]?.[1] === "pdf",
    );
    const emailLogOrder = logEvent.mock.invocationCallOrder.find(
      (_, index) => logEvent.mock.calls[index]?.[1] === "email",
    );
    expect(pdfLogOrder).toBeDefined();
    expect(emailLogOrder).toBeDefined();
    expect(pdfLogOrder!).toBeLessThan(emit.mock.invocationCallOrder[0]!);
    expect(emit.mock.invocationCallOrder[0]!).toBeLessThan(emailLogOrder!);
    expect(emailLogOrder!).toBeLessThan(emit.mock.invocationCallOrder[1]!);
  });

  it("falha de PDF não emite report_generated nem report_email_sent", async () => {
    const analytics = fakeAnalytics();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const service = createService({
      queueRepo: baseQueue(),
      generatePdf: vi.fn().mockRejectedValue(new Error("pdf renderer down")),
      analytics,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(analytics.emit).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("falha de e-mail emite report_generated mas não report_email_sent", async () => {
    const analytics = fakeAnalytics();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sendEmail = mockSendEmail();
    sendEmail.mockRejectedValue(new Error("resend down"));
    const service = createService({
      queueRepo: baseQueue(),
      sendEmail,
      analytics,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(analytics.emit).toHaveBeenCalledTimes(1);
    expect(analytics.emit).toHaveBeenCalledWith("report_generated", {
      leadId: "lead-1",
    });
    errorSpy.mockRestore();
  });

  it("falha no log pdf não emite report_generated", async () => {
    const analytics = fakeAnalytics();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const logEvent = vi.fn().mockImplementation((_leadId: string, step: string) => {
      if (step === "pdf") return Promise.reject(new Error("log down"));
      return Promise.resolve(undefined);
    });
    const service = createService({
      queueRepo: baseQueue(),
      insightsRepo: mockInsightsRepo({ logEvent }),
      analytics,
    });

    await service.processNext();

    expect(analytics.emit).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("emissor que lança de forma síncrona não altera o status do job", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn(() => {
        throw new Error("emissor quebrado");
      }),
    });
    const queueRepo = baseQueue();
    const sendEmail = mockSendEmail();
    const service = createService({
      queueRepo,
      sendEmail,
      analytics,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(queueRepo.ack).toHaveBeenCalledWith(
      "42",
      "lead-1",
      "analisado",
      undefined,
      expect.any(Number),
    );
  });

  it("emissor que rejeita não altera o status do job", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn().mockRejectedValue(new Error("emissor fora do ar")),
    });
    const queueRepo = baseQueue();
    const sendEmail = mockSendEmail();
    const service = createService({
      queueRepo,
      sendEmail,
      analytics,
    });

    const result = await service.processNext();

    expect(result).toEqual({ processed: true });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(queueRepo.ack).toHaveBeenCalledWith(
      "42",
      "lead-1",
      "analisado",
      undefined,
      expect.any(Number),
    );
    await Promise.resolve();
  });
});
