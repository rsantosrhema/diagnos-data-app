import { describe, it, expect, vi } from "vitest";
import { createAdminService, AdminServiceError } from "./admin-service";
import type { LeadRepository, LeadRow } from "@/lib/repository/lead-repo";
import type { AssessmentRepository } from "@/lib/repository/assessment-repo";
import type { MarketInsightsRepository, MarketInsightsRow } from "@/lib/repository/market-insights-repo";
import type { AnalysisQueueRepository } from "@/lib/repository/analysis-queue-repo";
import type {
  BusinessProfileRepository,
  BusinessProfileRow,
} from "@/lib/repository/business-profile-repo";
import type { AdminLogEntryDTO } from "@/lib/dto/admin";
import type { AgentPayload } from "@/lib/schemas/agent-payload";
import type { GeneratePdfInput } from "@/lib/service/screen-service";
import { buildPdfInput } from "@/lib/report/build-pdf-input";
import { makeArsenal } from "@/lib/agents/commercial-fixture";

function mockLeadRepo(overrides: Partial<LeadRepository> = {}): LeadRepository {
  return {
    findById: vi.fn(),
    findByEmail: vi.fn(),
    findByEmailAndStatus: vi.fn(),
    create: vi.fn(),
    updateStatus: vi.fn(),
    updateLocation: vi.fn(),
    findAll: vi.fn(),
    findNameAndEmail: vi.fn(),
    findProfileById: vi.fn(),
    updateBusinessInfo: vi.fn(),
    updateCompanyIdentifiers: vi.fn(),
    ...overrides,
  };
}

function mockAssessmentRepo(overrides: Partial<AssessmentRepository> = {}): AssessmentRepository {
  return {
    existsForLead: vi.fn().mockResolvedValue(false),
    createAssessmentResponse: vi.fn(),
    createDiagnostic: vi.fn(),
    findByLeadId: vi.fn(),
    ...overrides,
  };
}

function mockMarketInsightsRepo(
  overrides: Partial<MarketInsightsRepository> = {},
): MarketInsightsRepository {
  return {
    upsert: vi.fn(),
    findByLeadId: vi.fn().mockResolvedValue(null),
    markStatus: vi.fn(),
    logEvent: vi.fn(),
    ...overrides,
  };
}

function mockQueueRepo(overrides: Partial<AnalysisQueueRepository> = {}): AnalysisQueueRepository {
  return {
    enqueue: vi.fn(),
    read: vi.fn(),
    ack: vi.fn(),
    requeue: vi.fn(),
    cancel: vi.fn().mockResolvedValue({ cancelled: true }),
    resetReadCount: vi.fn().mockResolvedValue({ alreadyRetried: false }),
    stats: vi.fn().mockResolvedValue({
      queueLength: 0,
      oldestAgeSec: null,
      pendente: 0,
      processando: 0,
      analisado: 0,
      falha: 0,
    }),
    failStale: vi.fn(),
    ...overrides,
  };
}

function mockLogLoader(logs: AdminLogEntryDTO[] = []) {
  return vi.fn().mockResolvedValue(logs);
}

function insightRow(overrides: Partial<MarketInsightsRow> = {}): MarketInsightsRow {
  return {
    id: "ins-1",
    lead_id: "l1",
    research: null,
    analysis: null,
    insights: null,
    sources: null,
    status: "analisado",
    error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    queued_at: null,
    processing_started_at: null,
    completed_at: null,
    attempts: 0,
    ...overrides,
  };
}

function mockAnalysisService(overrides: { enqueue?: (leadId: string) => Promise<{ ok: boolean; queued: boolean }> } = {}) {
  return {
    enqueue: overrides.enqueue ?? vi.fn().mockResolvedValue({ ok: true, queued: true }),
  };
}

function businessProfileRow(
  status: BusinessProfileRow["status"],
): BusinessProfileRow {
  return {
    lead_id: "l1",
    status,
    origem: "llm",
    fontes: null,
    perfil_gerado: null,
    identidade: null,
    perfil_editado: null,
    editado_por: null,
    editado_por_email: null,
    editado_em: null,
    perfil_confirmado: null,
    sem_perfil: false,
    confirmado_por: null,
    confirmado_por_email: null,
    confirmado_em: null,
    modelo: null,
    erro: null,
    entradas_editadas_por: null,
    entradas_editadas_por_email: null,
    entradas_editadas_em: null,
    geracao_iniciada_em: null,
    gerado_em: null,
    modelo_negocio: null,
    pais: null,
    uf: null,
    municipio: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function mockBusinessProfileRepo(
  status: BusinessProfileRow["status"] | null = "confirmado",
): Pick<BusinessProfileRepository, "findByLeadId"> {
  return {
    findByLeadId: vi
      .fn()
      .mockResolvedValue(status === null ? null : businessProfileRow(status)),
  };
}

function createAdminServiceForTest(deps: {
  leadRepo?: LeadRepository;
  assessmentRepo?: AssessmentRepository;
  marketInsightsRepo?: MarketInsightsRepository;
  queueRepo?: AnalysisQueueRepository;
  logLoader?: ReturnType<typeof mockLogLoader>;
  analysisService?: { enqueue: (leadId: string) => Promise<{ ok: boolean; queued: boolean }> };
  generatePdf?: (input: GeneratePdfInput) => Promise<{ pdf: Buffer; filename: string }>;
  businessProfileRepo?: Pick<BusinessProfileRepository, "findByLeadId">;
}) {
  return createAdminService({
    leadRepo: deps.leadRepo ?? mockLeadRepo(),
    assessmentRepo: deps.assessmentRepo ?? mockAssessmentRepo(),
    marketInsightsRepo: deps.marketInsightsRepo ?? mockMarketInsightsRepo(),
    queueRepo: deps.queueRepo ?? mockQueueRepo(),
    logLoader: deps.logLoader ?? mockLogLoader(),
    analysisService: deps.analysisService ?? mockAnalysisService(),
    generatePdf: deps.generatePdf ?? vi.fn().mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico.pdf" }),
    businessProfileRepo: deps.businessProfileRepo ?? mockBusinessProfileRepo(),
  });
}

describe("AdminService", () => {
  describe("getDashboard", () => {
    const leads: LeadRow[] = [
      { id: "l1", name: "Alice", company: "A Corp", email: "a@a.com", phone: "1", role: "CEO", status: "concluido", created_at: new Date().toISOString() },
      { id: "l2", name: "Bob", company: "B Corp", email: "b@b.com", phone: "2", role: "CTO", status: "pendente", created_at: new Date().toISOString() },
    ];

    it("retorna KPIs, rows, queue e logs", async () => {
      const existsForLead = vi
        .fn()
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);
      const findByLeadId = vi
        .fn()
        .mockResolvedValueOnce(insightRow({ lead_id: "l1", status: "analisado", queued_at: new Date().toISOString() }))
        .mockResolvedValueOnce(null);
      const queueRepo = mockQueueRepo({
        stats: vi.fn().mockResolvedValue({
          queueLength: 2,
          oldestAgeSec: 45,
          pendente: 1,
          processando: 1,
          analisado: 3,
          falha: 0,
        }),
      });
      const logs: AdminLogEntryDTO[] = [
        { leadId: "l1", leadName: "Alice", step: "completed", message: null, durationMs: 1500, createdAt: new Date().toISOString() },
      ];
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findAll: vi.fn().mockResolvedValue(leads) }),
        assessmentRepo: mockAssessmentRepo({ existsForLead }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId }),
        queueRepo,
        logLoader: mockLogLoader(logs),
      });

      const result = await service.getDashboard();

      expect(result.kpis).toEqual({
        leadsTotal: 2,
        diagnosticosConcluidos: 1,
        relatoriosPendentes: 0,
        relatoriosFalha: 0,
        relatoriosEmProcessamento: 0,
      });
      expect(result.queue).toEqual({
        queueLength: 2,
        oldestAgeSec: 45,
        pendente: 1,
        processando: 1,
        analisado: 3,
        falha: 0,
      });
      expect(result.logs).toEqual(logs);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toMatchObject({
        leadId: "l1",
        name: "Alice",
        hasDiagnostic: true,
        analysisStatus: "analisado",
        attempts: 0,
      });
      expect(result.rows[1]).toMatchObject({
        leadId: "l2",
        hasDiagnostic: false,
        analysisStatus: null,
      });
    });

    it("conta relatórios pendentes, em processamento e com falha", async () => {
      const existsForLead = vi.fn().mockResolvedValue(true);
      const findByLeadId = vi
        .fn()
        .mockResolvedValueOnce(insightRow({ lead_id: "l1", status: "processando" }))
        .mockResolvedValueOnce(insightRow({ lead_id: "l2", status: "falha" }));
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findAll: vi.fn().mockResolvedValue(leads) }),
        assessmentRepo: mockAssessmentRepo({ existsForLead }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId }),
      });

      const result = await service.getDashboard();

      expect(result.kpis).toMatchObject({
        relatoriosPendentes: 1,
        relatoriosEmProcessamento: 1,
        relatoriosFalha: 1,
        diagnosticosConcluidos: 2,
      });
    });

    it("expõe errorMessage e ageSeconds por linha quando pendente/processando", async () => {
      const existsForLead = vi.fn().mockResolvedValue(true);
      const queuedAt = new Date(Date.now() - 10_000).toISOString();
      const findByLeadId = vi
        .fn()
        .mockResolvedValueOnce(insightRow({ lead_id: "l1", status: "processando", queued_at: queuedAt, attempts: 2 }))
        .mockResolvedValueOnce(insightRow({ lead_id: "l2", status: "falha", error: "llm down" }));
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findAll: vi.fn().mockResolvedValue(leads) }),
        assessmentRepo: mockAssessmentRepo({ existsForLead }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId }),
      });

      const result = await service.getDashboard();

      expect(result.rows[0]).toMatchObject({
        analysisStatus: "processando",
        attempts: 2,
        ageSeconds: expect.any(Number),
        processingStartedAt: null,
      });
      expect(result.rows[1]).toMatchObject({
        analysisStatus: "falha",
        errorMessage: "llm down",
      });
    });

    it("retorna rows vazias sem leads", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findAll: vi.fn().mockResolvedValue([]) }),
        assessmentRepo: mockAssessmentRepo(),
        marketInsightsRepo: mockMarketInsightsRepo(),
      });

      const result = await service.getDashboard();
      expect(result.rows).toEqual([]);
      expect(result.kpis.leadsTotal).toBe(0);
    });
  });

  describe("cancelReport", () => {
    it("cancela job em andamento", async () => {
      const cancel = vi.fn().mockResolvedValue({ cancelled: true });
      const service = createAdminServiceForTest({ queueRepo: mockQueueRepo({ cancel }) });

      await expect(service.cancelReport("l1")).resolves.toEqual({ ok: true, cancelled: true });
      expect(cancel).toHaveBeenCalledWith("l1");
    });

    it("rejeita com 409 quando não há job em andamento", async () => {
      const service = createAdminServiceForTest({
        queueRepo: mockQueueRepo({ cancel: vi.fn().mockResolvedValue({ cancelled: false }) }),
      });

      await expect(service.cancelReport("l1")).rejects.toMatchObject({ status: 409 });
    });
  });

  describe("generateReport", () => {
    const leadBase: LeadRow = {
      id: "l1",
      name: "Alice",
      company: "A Corp",
      email: "a@a.com",
      phone: "1",
      role: "CEO",
      status: "concluido",
      created_at: new Date().toISOString(),
    };

    it("enfileira para lead recém-concluído sem análise anterior (GER-01)", async () => {
      const findById = vi.fn().mockResolvedValue(leadBase);
      const existsForLead = vi.fn().mockResolvedValue(true);
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById }),
        assessmentRepo: mockAssessmentRepo({ existsForLead }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService({ enqueue }),
      });

      const result = await service.generateReport("l1");

      expect(result).toEqual({ ok: true, queued: true });
      expect(findById).toHaveBeenCalledWith("l1");
      expect(existsForLead).toHaveBeenCalledWith("l1");
      expect(enqueue).toHaveBeenCalledWith("l1");
    });

    it("rejeita com 409 quando já existe job pendente/processando (dedup)", async () => {
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: false });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({
          findById: vi.fn().mockResolvedValue({ ...leadBase, status: "analisado" }),
        }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(true) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService({ enqueue }),
      });

      await expect(service.generateReport("l1")).rejects.toMatchObject({
        name: "AdminServiceError",
        status: 409,
      });
    });

    it("enfileira para status de regeração (analisado/falha/analise_pendente)", async () => {
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({
          findById: vi.fn().mockResolvedValue({ ...leadBase, status: "analisado" }),
        }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(true) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService({ enqueue }),
      });

      await expect(service.generateReport("l1")).resolves.toEqual({ ok: true, queued: true });
      expect(enqueue).toHaveBeenCalledWith("l1");
    });

    it("lança 400 quando o lead não existe", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(null) }),
        assessmentRepo: mockAssessmentRepo(),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService(),
      });

      await expect(service.generateReport("l1")).rejects.toMatchObject({
        name: "AdminServiceError",
        status: 400,
      });
    });

    it("lança 400 quando o lead não tem diagnóstico", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(leadBase) }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(false) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService(),
      });

      await expect(service.generateReport("l1")).rejects.toMatchObject({ status: 400 });
    });

    it("lança 400 para status inelegível (pendente/token_gerado)", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({
          findById: vi.fn().mockResolvedValue({ ...leadBase, status: "pendente" }),
        }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(true) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService(),
      });

      await expect(service.generateReport("l1")).rejects.toMatchObject({
        name: "AdminServiceError",
        status: 400,
      });
    });

    it("propaga erro de enqueue sem capturar", async () => {
      const findById = vi.fn().mockResolvedValue(leadBase);
      const enqueue = vi.fn().mockRejectedValue(new Error("queue down"));
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(true) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService({ enqueue }),
      });

      await expect(service.generateReport("l1")).rejects.toThrow("queue down");
    });

    it("enfileira quando o perfil está confirmado (REV-21)", async () => {
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(leadBase) }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(true) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService({ enqueue }),
        businessProfileRepo: mockBusinessProfileRepo("confirmado"),
      });

      await expect(service.generateReport("l1")).resolves.toEqual({ ok: true, queued: true });
      expect(enqueue).toHaveBeenCalledWith("l1");
    });

    it.each(["gerado", "falha"] as const)(
      "não enfileira quando o perfil está %s (REV-21)",
      async (status) => {
        const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
        const service = createAdminServiceForTest({
          leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(leadBase) }),
          assessmentRepo: mockAssessmentRepo({
            existsForLead: vi.fn().mockResolvedValue(true),
          }),
          marketInsightsRepo: mockMarketInsightsRepo(),
          analysisService: mockAnalysisService({ enqueue }),
          businessProfileRepo: mockBusinessProfileRepo(status),
        });

        await expect(service.generateReport("l1")).rejects.toMatchObject({
          name: "AdminServiceError",
          status: 409,
          message: "Confirme o perfil do negócio antes de gerar o relatório",
        });
        expect(enqueue).not.toHaveBeenCalled();
      },
    );

    it("não enfileira quando não existe perfil para o lead (REV-21)", async () => {
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(leadBase) }),
        assessmentRepo: mockAssessmentRepo({ existsForLead: vi.fn().mockResolvedValue(true) }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        analysisService: mockAnalysisService({ enqueue }),
        businessProfileRepo: mockBusinessProfileRepo(null),
      });

      await expect(service.generateReport("l1")).rejects.toMatchObject({ status: 409 });
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("responde 500 sem o repositório de perfil injetado (REV-21)", async () => {
      const enqueue = vi.fn().mockResolvedValue({ ok: true, queued: true });
      const service = createAdminService({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(leadBase) }),
        assessmentRepo: mockAssessmentRepo({
          existsForLead: vi.fn().mockResolvedValue(true),
        }),
        marketInsightsRepo: mockMarketInsightsRepo(),
        queueRepo: mockQueueRepo(),
        logLoader: mockLogLoader(),
        analysisService: mockAnalysisService({ enqueue }),
      });

      await expect(service.generateReport("l1")).rejects.toMatchObject({
        name: "AdminServiceError",
        status: 500,
        message: "Erro interno",
      });
      expect(enqueue).not.toHaveBeenCalled();
    });
  });

  describe("getReportPdf", () => {
    const lead: LeadRow = {
      id: "l1",
      name: "Alice",
      company: "A Corp",
      email: "a@a.com",
      phone: "1",
      role: "CEO",
      status: "analisado",
      created_at: new Date().toISOString(),
    };

    const agentPayload: AgentPayload = {
      versao: "1",
      solicitante: { nome: "Alice", cargo: "CEO" },
      empresa: { nome: "A Corp", porte: null, segmento: null, funcionarios: null, faturamento: null },
      contexto: {},
      perfil_empresa: {},
      respostas: [
        { dimensao_id: "governanca", dimensao: "Governança", pergunta: "p", nivel: 3, peso: 10, resposta: "r" },
      ],
      resposta_comercial: { pergunta: "q", resposta: "a" },
      score: { valor: 30, faixa: "Estruturado", descricao: "desc" },
      risco: { dimensao_id: "governanca", nivel: 3 },
      desequilibrio: false,
      consentimento: { aceito: true, texto: "t", aceito_em: "2024-01-01T00:00:00.000Z" },
    };

    const assessment = {
      id: "a1",
      lead_id: "l1",
      context: {},
      answers: [],
      commercial_answer: null,
      consent: null,
      agent_payload: agentPayload,
      created_at: new Date().toISOString(),
    };

    const analyzedInsights = insightRow({
      lead_id: "l1",
      status: "analisado",
      analysis: { resumo: "resumo", dores: [], contexto_concorrentes: [] },
      insights: { bullets: [{ texto: "b", prioridade: "alta" }] },
    });

    it("gera o PDF a partir do payload e insights salvos", async () => {
      const generatePdf = vi.fn().mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId: vi.fn().mockResolvedValue(analyzedInsights) }),
        generatePdf,
      });

      const result = await service.getReportPdf("l1");

      expect(result.filename).toBe("diagnostico-alice.pdf");
      expect(generatePdf).toHaveBeenCalledTimes(1);
      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input.respondentName).toBe("Alice");
      // MET-26: id fora do contrato cai para o peso informado e área vazia.
      expect(input.dimensionScores).toEqual([
        { name: "Governança", nivel: 3, peso: 10, pesoPadrao: 10, areaDmbok: "" },
      ]);
      expect(input.band.rotulo).toBe("Estruturado");
      expect(input.analysis?.resumo).toBe("resumo");
      expect(input.insights?.bullets).toHaveLength(1);
    });

    it("dimensionScores carregam peso padrão e área DMBOK2, com fallback para id desconhecido (MET-26)", async () => {
      const generatePdf = vi.fn().mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const payloadComDuasDimensoes: AgentPayload = {
        ...agentPayload,
        respostas: [
          {
            dimensao_id: "d07",
            dimensao: "Segurança e Conformidade (LGPD)",
            pergunta: "p",
            nivel: 3,
            peso: 13,
            resposta: "r",
          },
          {
            dimensao_id: "x99",
            dimensao: "Dimensão Legada",
            pergunta: "p",
            nivel: 2,
            peso: 7,
            resposta: "r",
          },
        ],
      };
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({
          findByLeadId: vi.fn().mockResolvedValue({
            ...assessment,
            agent_payload: payloadComDuasDimensoes,
          }),
        }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId: vi.fn().mockResolvedValue(analyzedInsights) }),
        generatePdf,
      });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input.dimensionScores).toEqual([
        {
          name: "Segurança e Conformidade (LGPD)",
          nivel: 3,
          peso: 13,
          pesoPadrao: 10,
          areaDmbok: "Data Security",
        },
        {
          name: "Dimensão Legada",
          nivel: 2,
          peso: 7,
          pesoPadrao: 7,
          areaDmbok: "",
        },
      ]);
    });

    function serviceWithLead(leadOverride: Partial<LeadRow>) {
      const generatePdf = vi
        .fn()
        .mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({
          findById: vi.fn().mockResolvedValue({ ...lead, ...leadOverride }),
        }),
        assessmentRepo: mockAssessmentRepo({
          findByLeadId: vi.fn().mockResolvedValue(assessment),
        }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue(analyzedInsights),
        }),
        generatePdf,
      });
      return { service, generatePdf };
    }

    it("passa location com país ao PDF para lead estrangeiro (PAIS-30)", async () => {
      const { service, generatePdf } = serviceWithLead({
        city: "Toronto",
        state: null,
        pais: "CA",
      });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input.location).toEqual({ city: "Toronto", state: null, pais: "CA" });
    });

    it("passa location ao PDF quando o lead tem cidade e estado (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({ city: "São Paulo", state: "SP" });

      await service.getReportPdf("l1");

      expect(generatePdf).toHaveBeenCalledTimes(1);
      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input.location).toEqual({ city: "São Paulo", state: "SP", pais: "BR" });
    });

    it("omite a chave location para lead legado sem cidade e estado (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({});

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input).not.toHaveProperty("location");
      expect(Object.keys(input)).not.toContain("location");
      expect("location" in input).toBe(false);
    });

    it("omite a chave location para lead legado com cidade e estado nulos (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({ city: null, state: null });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input).not.toHaveProperty("location");
      expect(Object.keys(input)).not.toContain("location");
    });

    it("omite location quando só a cidade está preenchida (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({ city: "São Paulo", state: null });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input).not.toHaveProperty("location");
    });

    it("omite location quando só o estado está preenchido (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({ city: null, state: "SP" });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input).not.toHaveProperty("location");
    });

    it("omite location quando cidade é apenas espaço em branco (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({ city: "   ", state: "SP" });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input).not.toHaveProperty("location");
    });

    it("faz trim de cidade e estado antes de enviar ao PDF (LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({
        city: "  São José do Rio Preto  ",
        state: "  SP ",
      });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input.location).toEqual({
        city: "São José do Rio Preto",
        state: "SP",
        pais: "BR",
      });
    });

    it("mantém os campos existentes do PDF sem localização (regressão LOC-16)", async () => {
      const { service, generatePdf } = serviceWithLead({});

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(Object.keys(input).sort()).toEqual([
        "analysis",
        "band",
        "commercialAnswer",
        "dimensionScores",
        "imbalance",
        "insights",
        "respondentName",
        "riskDimension",
      ]);
      expect(input.respondentName).toBe("Alice");
      expect(input.band).toEqual({ rotulo: "Estruturado", descricao: "desc" });
      expect(input.dimensionScores).toEqual([
        { name: "Governança", nivel: 3, peso: 10, pesoPadrao: 10, areaDmbok: "" },
      ]);
      expect(input.riskDimension).toEqual({ name: "Governança", nivel: 3 });
      expect(input.imbalance).toBe(false);
      expect(input.commercialAnswer).toBe("a");
      expect(input.analysis?.resumo).toBe("resumo");
      expect(input.insights?.bullets).toHaveLength(1);
    });

    it("passa o Arsenal persistido ao PDF quando ele valida no schema (ARS-38)", async () => {
      const arsenal = makeArsenal();
      const generatePdf = vi
        .fn()
        .mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue({ ...analyzedInsights, arsenal }),
        }),
        generatePdf,
      });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input.arsenal).toEqual(arsenal);
    });

    it("arsenal nulo gera o PDF sem a chave arsenal e resolve (ARS-39)", async () => {
      const generatePdf = vi
        .fn()
        .mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue({ ...analyzedInsights, arsenal: null }),
        }),
        generatePdf,
      });

      await expect(service.getReportPdf("l1")).resolves.toMatchObject({
        filename: "diagnostico-alice.pdf",
      });
      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect("arsenal" in input).toBe(false);
    });

    it("arsenal ausente no registro gera o PDF sem a chave arsenal (ARS-39)", async () => {
      const generatePdf = vi
        .fn()
        .mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue(analyzedInsights),
        }),
        generatePdf,
      });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect("arsenal" in input).toBe(false);
    });

    it("arsenal com serviço fora do catálogo é ignorado sem lançar (ARS-39)", async () => {
      const invalido = {
        ...makeArsenal(),
        servico_recomendado: {
          ...makeArsenal().servico_recomendado,
          servico_id: "inexistente",
        },
      };
      const generatePdf = vi
        .fn()
        .mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue({ ...analyzedInsights, arsenal: invalido }),
        }),
        generatePdf,
      });

      await expect(service.getReportPdf("l1")).resolves.toMatchObject({
        filename: "diagnostico-alice.pdf",
      });
      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect("arsenal" in input).toBe(false);
    });

    it("o input do PDF é igual ao buildPdfInput compartilhado (ARS-40)", async () => {
      const arsenal = makeArsenal();
      const generatePdf = vi
        .fn()
        .mockResolvedValue({ pdf: Buffer.from("pdf"), filename: "diagnostico-alice.pdf" });
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({
          findById: vi.fn().mockResolvedValue({ ...lead, city: "São Paulo", state: "SP" }),
        }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue({ ...analyzedInsights, arsenal }),
        }),
        generatePdf,
      });

      await service.getReportPdf("l1");

      const input = generatePdf.mock.calls[0][0] as GeneratePdfInput;
      expect(input).toEqual(
        buildPdfInput(
          agentPayload,
          {
            analysis: { resumo: "resumo", dores: [], contexto_concorrentes: [] },
            insights: { bullets: [{ texto: "b", prioridade: "alta" }] },
            arsenal,
          },
          { city: "São Paulo", state: "SP", pais: "BR" },
        ),
      );
    });

    it("lança 404 quando o lead não existe", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(null) }),
      });

      await expect(service.getReportPdf("l1")).rejects.toMatchObject({
        name: "AdminServiceError",
        status: 404,
      });
    });

    it("lança 404 quando não há diagnóstico", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(null) }),
      });

      await expect(service.getReportPdf("l1")).rejects.toMatchObject({ status: 404 });
    });

    it("lança 409 quando a análise não está concluída", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({
          findByLeadId: vi.fn().mockResolvedValue(insightRow({ status: "processando" })),
        }),
      });

      await expect(service.getReportPdf("l1")).rejects.toMatchObject({ status: 409 });
    });

    it("lança 404 quando o agent_payload é inválido", async () => {
      const service = createAdminServiceForTest({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({
          findByLeadId: vi.fn().mockResolvedValue({ ...assessment, agent_payload: { foo: "bar" } }),
        }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId: vi.fn().mockResolvedValue(analyzedInsights) }),
      });

      await expect(service.getReportPdf("l1")).rejects.toMatchObject({ status: 404 });
    });

    it("lança 500 quando generatePdf não foi injetado", async () => {
      const service = createAdminService({
        leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(lead) }),
        assessmentRepo: mockAssessmentRepo({ findByLeadId: vi.fn().mockResolvedValue(assessment) }),
        marketInsightsRepo: mockMarketInsightsRepo({ findByLeadId: vi.fn().mockResolvedValue(analyzedInsights) }),
        queueRepo: mockQueueRepo(),
        logLoader: mockLogLoader(),
        analysisService: mockAnalysisService(),
      });

      await expect(service.getReportPdf("l1")).rejects.toMatchObject({ status: 500 });
    });
  });
});
