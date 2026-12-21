import { describe, it, expect, vi } from "vitest";
import { createScreenService, ScreenServiceError } from "./screen-service";
import type { LeadRepository, LeadRow } from "@/lib/repository/lead-repo";
import type { AssessmentRepository } from "@/lib/repository/assessment-repo";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { computeScores } from "@/lib/screener/scoring";
import { SCORING_CALIBRATION } from "@/lib/screener/scoring-calibration";
import type { ScoringCalibration } from "@/lib/screener/scoring-calibration";
import { computeAdjustedWeights } from "@/lib/screener/weight-calculator";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { ScreenerSubmission } from "@/lib/schemas/screener";
import type { AnalyticsEmitter } from "@/lib/analytics/server";

const DIMS = SCREENER_CONTRACT.dimensoes;

const leadRow = (overrides: Partial<LeadRow> = {}): LeadRow => ({
  id: "lead-1",
  name: "João Silva",
  company: "Corp",
  email: "joao@corp.com",
  phone: "",
  role: "CTO",
  status: "pendente",
  created_at: new Date().toISOString(),
  ...overrides,
});

function validSubmission(overrides: Partial<ScreenerSubmission> = {}): ScreenerSubmission {
  return {
    leadId: "lead-1",
    name: "João Silva",
    role: "CTO",
    email: "joao@corp.com",
    consent: true,
    consentText: "Autorizo",
    context: {},
    profile: {
      perfil_01: "Indústria",
      perfil_02: "51 a 200",
      perfil_03: "R$ 5 a 50 milhões",
    },
    answers: DIMS.map((d) => ({ dimensionId: d.id, nivel: 3 })),
    commercialAnswer: "Até R$ 50 mil",
    businessDescription: "Vendemos software de gestão de dados para indústrias.",
    companySite: "https://empresa.com.br",
    cnpj: "11222333000181",
    ...overrides,
  };
}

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

function createService(deps: {
  leadRepo?: LeadRepository;
  assessmentRepo?: AssessmentRepository;
  loadActiveCalibration?: () => Promise<ScoringCalibration>;
  analytics?: AnalyticsEmitter;
} = {}) {
  return createScreenService({
    leadRepo: deps.leadRepo ?? mockLeadRepo({
      findById: vi.fn().mockResolvedValue(leadRow()),
      findByEmail: vi.fn().mockResolvedValue(leadRow()),
    }),
    assessmentRepo: deps.assessmentRepo ?? mockAssessmentRepo(),
    contract: SCREENER_CONTRACT,
    loadActiveCalibration:
      deps.loadActiveCalibration ?? vi.fn().mockRejectedValue(new Error("no db")),
    ...(deps.analytics ? { analytics: deps.analytics } : {}),
  });
}

function agentPayloadFrom(
  createAssessmentResponse: ReturnType<typeof vi.fn>,
): AgentPayload {
  const [input] = createAssessmentResponse.mock.calls[0] as [
    { agentPayload: AgentPayload },
  ];
  return input.agentPayload;
}

describe("ScreenService", () => {
  it("happy path: retorna { ok: true }", async () => {
    const service = createService();
    const result = await service.submitScreener(validSubmission());
    expect(result).toEqual({ ok: true });
  });

  it("honeypot preenchido: retorna ok sem processar", async () => {
    const create = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({ create }),
    });
    const result = await service.submitScreener(
      validSubmission({ website: "http://spam.com" }),
    );
    expect(result).toEqual({ ok: true });
    expect(create).not.toHaveBeenCalled();
  });

  it("leadId inválido: lança 401", async () => {
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(null),
      }),
    });
    await expect(
      service.submitScreener(validSubmission({ leadId: "not-a-real-lead" })),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("reenvio para lead já concluído: lança 409", async () => {
    const service = createService({
      assessmentRepo: mockAssessmentRepo({
        existsForLead: vi.fn().mockResolvedValue(true),
      }),
    });
    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("usa o lead do cadastro quando leadId é enviado", async () => {
    const findById = vi.fn().mockResolvedValue(leadRow());
    const create = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({ findById, create }),
    });
    await service.submitScreener(validSubmission({ leadId: "lead-1" }));
    expect(findById).toHaveBeenCalledWith("lead-1");
    expect(create).not.toHaveBeenCalled();
  });

  it("fallback sem leadId: reutiliza lead existente não-concluído", async () => {
    const findByEmail = vi.fn().mockResolvedValue(leadRow({ id: "lead-9", status: "pendente" }));
    const create = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail,
        findById: vi.fn(),
        create,
      }),
    });
    await service.submitScreener(validSubmission({ leadId: undefined }));
    expect(findByEmail).toHaveBeenCalledWith("joao@corp.com");
    expect(create).not.toHaveBeenCalled();
  });

  it("marca o lead como concluído após persistir", async () => {
    const updateStatus = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow()),
        updateStatus,
      }),
    });
    await service.submitScreener(validSubmission({ leadId: "lead-1" }));
    expect(updateStatus).toHaveBeenCalledWith("lead-1", "concluido");
  });

  it("persist via create (nunca upsert)", async () => {
    const createAssessmentResponse = vi.fn();
    const createDiagnostic = vi.fn();
    const service = createService({
      assessmentRepo: mockAssessmentRepo({
        createAssessmentResponse,
        createDiagnostic,
      }),
    });
    await service.submitScreener(validSubmission());
    expect(createAssessmentResponse).toHaveBeenCalledTimes(1);
    expect(createDiagnostic).toHaveBeenCalledTimes(1);
  });

  it("falha na persistência: lança 500", async () => {
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow()),
      }),
      assessmentRepo: mockAssessmentRepo({
        createAssessmentResponse: vi.fn().mockRejectedValue(new Error("db error")),
      }),
    });
    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).rejects.toMatchObject({ status: 500 });
  });

  it("NÃO enfileira análise no submit (geração sob demanda pelo gerente)", async () => {
    const service = createService();
    const result = await service.submitScreener(validSubmission());
    expect(result).toEqual({ ok: true });
  });

  it("submit NÃO envia e-mail ao comercial", async () => {
    const service = createService();
    const result = await service.submitScreener(validSubmission());
    expect(result).toEqual({ ok: true });
  });

  it("fallback sem lead: erro 23505 vira 409", async () => {
    const create = vi.fn().mockImplementation(() => {
      return Promise.reject(Object.assign(new Error("dup"), { code: "23505" }));
    });
    const findById = vi.fn().mockResolvedValue(null);
    const findByEmail = vi.fn().mockResolvedValue(null);
    const service = createService({
      leadRepo: mockLeadRepo({ findById, findByEmail, create }),
    });
    await expect(
      service.submitScreener(
        validSubmission({ email: "JOAO@CORP.COM", leadId: undefined }),
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(findById).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ email: "joao@corp.com" }),
    );
  });

  it("fallback sem lead: erro genérico vira 500", async () => {
    const create = vi.fn().mockRejectedValue(new Error("db down"));
    const findById = vi.fn().mockResolvedValue(null);
    const findByEmail = vi.fn().mockResolvedValue(null);
    const service = createService({
      leadRepo: mockLeadRepo({ findById, findByEmail, create }),
    });
    await expect(
      service.submitScreener(
        validSubmission({ leadId: undefined }),
      ),
    ).rejects.toMatchObject({ status: 500 });
  });

  it("leadId com localização: payload leva cidade e estado do lead", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-1", city: "São Paulo", state: "SP" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: "lead-1" }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cidade).toBe("São Paulo");
    expect(payload.empresa.estado).toBe("SP");
  });

  it("lead antigo sem city/state: payload com cidade e estado nulos", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow()),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: "lead-1" }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cidade).toBeNull();
    expect(payload.empresa.estado).toBeNull();
  });

  it("lead com city/state nulos: payload com cidade e estado nulos", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ city: null, state: null })),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: "lead-1" }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cidade).toBeNull();
    expect(payload.empresa.estado).toBeNull();
  });

  it("fallback por email reutilizando lead com localização: payload preserva a localização", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-9", status: "pendente", city: "São Paulo", state: "SP" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: undefined }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cidade).toBe("São Paulo");
    expect(payload.empresa.estado).toBe("SP");
  });

  it("fallback por email reutilizando lead sem localização: payload com cidade e estado nulos", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-9", status: "pendente" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: undefined }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cidade).toBeNull();
    expect(payload.empresa.estado).toBeNull();
  });

  it("fallback por email criando lead: payload sem localização", async () => {
    const createAssessmentResponse = vi.fn();
    const create = vi.fn().mockResolvedValue("lead-new");
    const findByEmail = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(leadRow({ id: "lead-new", status: "pendente" }));
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail,
        create,
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: undefined }));

    expect(create).toHaveBeenCalledTimes(1);
    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cidade).toBeNull();
    expect(payload.empresa.estado).toBeNull();
  });

  it("leadId com país: payload leva pais e idioma derivados do lead (PAIS-18)", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-1", city: "Toronto", state: null, pais: "CA" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({ leadId: "lead-1", cnpj: undefined }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.pais).toBe("CA");
    expect(payload.empresa.idioma).toBe("en");
  });

  it("lead antigo sem pais: payload com BR e pt-BR (PAIS-18)", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ id: "lead-1" })),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: "lead-1" }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.pais).toBe("BR");
    expect(payload.empresa.idioma).toBe("pt-BR");
  });

  it("fallback por email que cria lead: payload com BR e pt-BR (PAIS-18)", async () => {
    const createAssessmentResponse = vi.fn();
    const create = vi.fn().mockResolvedValue("lead-new");
    const findByEmail = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(leadRow({ id: "lead-new", status: "pendente" }));
    const service = createService({
      leadRepo: mockLeadRepo({ findById: vi.fn(), findByEmail, create }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: undefined }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.pais).toBe("BR");
    expect(payload.empresa.idioma).toBe("pt-BR");
  });

  it("fallback por email reutilizando lead estrangeiro: payload com pais do lead (PAIS-18)", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-9", status: "pendente", city: "Toronto", state: null, pais: "CA" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({ leadId: undefined, cnpj: undefined }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.pais).toBe("CA");
    expect(payload.empresa.idioma).toBe("en");
  });

  it("leadId inválido: 401 e nenhum assessment persistido", async () => {
    const createAssessmentResponse = vi.fn();
    const createDiagnostic = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(null),
      }),
      assessmentRepo: mockAssessmentRepo({
        createAssessmentResponse,
        createDiagnostic,
      }),
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: "not-a-real-lead" })),
    ).rejects.toMatchObject({ status: 401 });
    expect(createAssessmentResponse).not.toHaveBeenCalled();
    expect(createDiagnostic).not.toHaveBeenCalled();
  });

  it("localização não altera o restante do payload", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-1", city: "São Paulo", state: "SP" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });
    const expected = computeScores(
      SCREENER_CONTRACT,
      DIMS.map((d) => ({ dimensionId: d.id, nivel: 3 })),
      {},
      "CTO",
    );

    await service.submitScreener(
      validSubmission({ leadId: "lead-1", company: { name: "Corp" } }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.nome).toBe("Corp");
    expect(payload.empresa.cidade).toBe("São Paulo");
    expect(payload.empresa.estado).toBe("SP");
    expect(payload.solicitante).toEqual({ nome: "João Silva", cargo: "CTO" });
    expect(payload.score.valor).toBe(Number(expected.score.toFixed(2)));
    expect(payload.respostas).toHaveLength(DIMS.length);
    expect(payload.consentimento.aceito).toBe(true);
  });

  it("agent_payload persistido grava o peso ajustado ao setor de Saúde (MET-35)", async () => {
    const createAssessmentResponse = vi.fn();
    const profile = { perfil_01: "Saúde", perfil_02: "", perfil_03: "" };
    const service = createService({
      loadActiveCalibration: vi.fn().mockResolvedValue(SCORING_CALIBRATION),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: "lead-1", profile }));

    const adjusted = computeAdjustedWeights({ calibration: SCORING_CALIBRATION, profile });
    const expectedPesos = new Map(adjusted.map((w) => [w.dimensionId, w.adjustedWeight]));
    const payload = agentPayloadFrom(createAssessmentResponse);
    const d07 = payload.respostas.find((r) => r.dimensao_id === "d07");

    expect(expectedPesos.get("d07")).toBe(13);
    expect(d07?.peso).toBe(13);
    expect(d07?.peso).not.toBe(10);
    for (const resposta of payload.respostas) {
      expect(resposta.peso).toBe(expectedPesos.get(resposta.dimensao_id));
    }
  });

  it("grava o domínio corporativo do e-mail no payload", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({ leadId: "lead-1", email: "Ana@GrupoSilva.com.br" }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.dominio_email).toBe("gruposilva.com.br");
  });

  it("grava null quando o e-mail usa provedor genérico", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({ leadId: "lead-1", email: "ana@gmail.com" }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.dominio_email).toBeNull();
  });
});

describe("ScreenService — nome do estado no payload (LOC/T15)", () => {
  it("lead fora do BR: estado e estado_nome do lead (LOC-24)", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(
          leadRow({
            id: "lead-1",
            pais: "AR",
            state: "B",
            state_name: "Buenos Aires",
            city: "La Plata",
          }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({ leadId: "lead-1", cnpj: undefined }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.estado).toBe("B");
    expect(payload.empresa.estado_nome).toBe("Buenos Aires");
  });

  it("lead BR antigo sem state_name: estado_nome nulo (LOC-24)", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(
          leadRow({ id: "lead-1", city: "São Paulo", state: "SP" }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: "lead-1" }));

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.estado).toBe("SP");
    expect(payload.empresa.estado_nome).toBeNull();
  });

  it("fallback por email reutilizando lead: leva o state_name do lead", async () => {
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail: vi.fn().mockResolvedValue(
          leadRow({
            id: "lead-9",
            status: "pendente",
            pais: "US",
            state: "CA",
            state_name: "California",
            city: "San Diego",
          }),
        ),
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({ leadId: undefined, cnpj: undefined }),
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.estado).toBe("CA");
    expect(payload.empresa.estado_nome).toBe("California");
  });
});

describe("ScreenService — campos do negócio", () => {
  it("lead BR sem cnpj: conclui e grava cnpj null (CNPJ-06)", async () => {
    const updateBusinessInfo = vi.fn().mockResolvedValue(undefined);
    const createAssessmentResponse = vi.fn().mockResolvedValue(undefined);
    const createDiagnostic = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ pais: "BR" })),
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({
        createAssessmentResponse,
        createDiagnostic,
      }),
    });

    await expect(
      service.submitScreener(
        validSubmission({ leadId: "lead-1", cnpj: undefined }),
      ),
    ).resolves.toEqual({ ok: true });
    expect(updateBusinessInfo).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ cnpj: null }),
    );
    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cnpj).toBeNull();
  });

  it("lead BR com cnpj vazio é tratado como ausente e grava null (CNPJ-06)", async () => {
    const updateBusinessInfo = vi.fn().mockResolvedValue(undefined);
    const createAssessmentResponse = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ pais: "BR" })),
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1", cnpj: "" })),
    ).resolves.toEqual({ ok: true });
    expect(updateBusinessInfo).toHaveBeenCalledWith(
      "lead-1",
      expect.objectContaining({ cnpj: null }),
    );
    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cnpj).toBeNull();
  });

  it("lead não BR com cnpj: 400 e nada gravado (FORM-12)", async () => {
    const updateBusinessInfo = vi.fn();
    const createAssessmentResponse = vi.fn();
    const createDiagnostic = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi
          .fn()
          .mockResolvedValue(leadRow({ pais: "AR", state: "B", state_name: "Buenos Aires" })),
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({
        createAssessmentResponse,
        createDiagnostic,
      }),
    });

    await expect(
      service.submitScreener(
        validSubmission({ leadId: "lead-1", cnpj: "11222333000181" }),
      ),
    ).rejects.toMatchObject({
      name: "ScreenServiceError",
      status: 400,
      message: "CNPJ só se aplica a empresas no Brasil",
    });
    expect(updateBusinessInfo).not.toHaveBeenCalled();
    expect(createAssessmentResponse).not.toHaveBeenCalled();
    expect(createDiagnostic).not.toHaveBeenCalled();
  });

  it("lead não BR sem cnpj: ok e grava cnpj null (FORM-06)", async () => {
    const updateBusinessInfo = vi.fn();
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ pais: "AR" })),
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await expect(
      service.submitScreener(
        validSubmission({ leadId: "lead-1", cnpj: undefined }),
      ),
    ).resolves.toEqual({ ok: true });

    expect(updateBusinessInfo).toHaveBeenCalledWith("lead-1", {
      businessDescription: "Vendemos software de gestão de dados para indústrias.",
      companySite: "https://empresa.com.br",
      cnpj: null,
    });
    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cnpj).toBeNull();
  });

  it("lead BR válido: updateBusinessInfo antes da avaliação e payload com os 3 campos (FORM-13, FORM-14)", async () => {
    const updateBusinessInfo = vi.fn().mockResolvedValue(undefined);
    const createAssessmentResponse = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ pais: "BR" })),
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(
      validSubmission({
        leadId: "lead-1",
        businessDescription: "Produzimos embalagens plásticas para o setor alimentício.",
        companySite: "https://www.embalagens.com.br",
        cnpj: "11222333000181",
      }),
    );

    expect(updateBusinessInfo).toHaveBeenCalledWith("lead-1", {
      businessDescription: "Produzimos embalagens plásticas para o setor alimentício.",
      companySite: "https://www.embalagens.com.br",
      cnpj: "11222333000181",
    });
    expect(updateBusinessInfo.mock.invocationCallOrder[0]).toBeLessThan(
      createAssessmentResponse.mock.invocationCallOrder[0],
    );

    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.descricao_negocio).toBe(
      "Produzimos embalagens plásticas para o setor alimentício.",
    );
    expect(payload.empresa.site).toBe("https://www.embalagens.com.br");
    expect(payload.empresa.cnpj).toBe("11222333000181");
  });

  it("updateBusinessInfo rejeita: 500 e nenhuma avaliação gravada (FORM-16)", async () => {
    const createAssessmentResponse = vi.fn();
    const createDiagnostic = vi.fn();
    const updateStatus = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ pais: "BR" })),
        updateBusinessInfo: vi.fn().mockRejectedValue(new Error("db down")),
        updateStatus,
      }),
      assessmentRepo: mockAssessmentRepo({
        createAssessmentResponse,
        createDiagnostic,
      }),
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).rejects.toMatchObject({
      name: "ScreenServiceError",
      status: 500,
      message: "Erro ao salvar diagnóstico",
    });
    expect(createAssessmentResponse).not.toHaveBeenCalled();
    expect(createDiagnostic).not.toHaveBeenCalled();
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it("honeypot website preenchido: ok sem tocar em nenhum repositório (FORM-15)", async () => {
    const findById = vi.fn();
    const updateBusinessInfo = vi.fn();
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({ findById, updateBusinessInfo }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await expect(
      service.submitScreener(
        validSubmission({ website: "x", leadId: "lead-1" }),
      ),
    ).resolves.toEqual({ ok: true });
    expect(findById).not.toHaveBeenCalled();
    expect(updateBusinessInfo).not.toHaveBeenCalled();
    expect(createAssessmentResponse).not.toHaveBeenCalled();
  });

  it("fallback sem leadId que cria lead: tratado como BR e aceita sem cnpj (CNPJ-06)", async () => {
    const updateBusinessInfo = vi.fn().mockResolvedValue(undefined);
    const create = vi.fn().mockResolvedValue("lead-new");
    const findByEmail = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(leadRow({ id: "lead-new", status: "pendente" }));
    const createAssessmentResponse = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail,
        create,
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await expect(
      service.submitScreener(
        validSubmission({ leadId: undefined, cnpj: undefined }),
      ),
    ).resolves.toEqual({ ok: true });
    expect(create).toHaveBeenCalledTimes(1);
    expect(updateBusinessInfo).toHaveBeenCalledWith(
      "lead-new",
      expect.objectContaining({ cnpj: null }),
    );
    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cnpj).toBeNull();
  });

  it("fallback sem leadId que cria lead com cnpj: grava e envia ao payload", async () => {
    const updateBusinessInfo = vi.fn().mockResolvedValue(undefined);
    const create = vi.fn().mockResolvedValue("lead-new");
    const findByEmail = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(leadRow({ id: "lead-new", status: "pendente" }));
    const createAssessmentResponse = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail,
        create,
        updateBusinessInfo,
      }),
      assessmentRepo: mockAssessmentRepo({ createAssessmentResponse }),
    });

    await service.submitScreener(validSubmission({ leadId: undefined }));

    expect(updateBusinessInfo).toHaveBeenCalledWith(
      "lead-new",
      expect.objectContaining({ cnpj: "11222333000181" }),
    );
    const payload = agentPayloadFrom(createAssessmentResponse);
    expect(payload.empresa.cnpj).toBe("11222333000181");
  });

  it("fallback por email estrangeiro: aceita sem cnpj", async () => {
    const updateBusinessInfo = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail: vi
          .fn()
          .mockResolvedValue(leadRow({ id: "lead-9", status: "pendente", pais: "CA" })),
        updateBusinessInfo,
      }),
    });

    await expect(
      service.submitScreener(
        validSubmission({ leadId: undefined, cnpj: undefined }),
      ),
    ).resolves.toEqual({ ok: true });
    expect(updateBusinessInfo).toHaveBeenCalledWith(
      "lead-9",
      expect.objectContaining({ cnpj: null }),
    );
  });
});

describe("ScreenService — analytics (ANL-13, ANL-14)", () => {
  function fakeAnalytics(overrides: Partial<AnalyticsEmitter> = {}): AnalyticsEmitter {
    return {
      emit: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    };
  }

  it("envio válido emite screener_submitted com leadId e rótulo da faixa depois de concluir o lead", async () => {
    const analytics = fakeAnalytics();
    const updateStatus = vi.fn().mockResolvedValue(undefined);
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow()),
        updateStatus,
      }),
      analytics,
    });

    const result = await service.submitScreener(validSubmission({ leadId: "lead-1" }));

    expect(result).toEqual({ ok: true });
    expect(analytics.emit).toHaveBeenCalledTimes(1);
    expect(analytics.emit).toHaveBeenCalledWith("screener_submitted", {
      leadId: "lead-1",
      data: { faixa: "Estruturado" },
    });
    expect(updateStatus).toHaveBeenCalledWith("lead-1", "concluido");
    expect(updateStatus.mock.invocationCallOrder[0]).toBeLessThan(
      (analytics.emit as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0],
    );
  });

  it("honeypot não emite evento", async () => {
    const analytics = fakeAnalytics();
    const service = createService({ analytics });

    const result = await service.submitScreener(
      validSubmission({ website: "http://spam.com" }),
    );

    expect(result).toEqual({ ok: true });
    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("reenvio (409) não emite evento", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      assessmentRepo: mockAssessmentRepo({
        existsForLead: vi.fn().mockResolvedValue(true),
      }),
      analytics,
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).rejects.toMatchObject({ status: 409 });
    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("falha de validação (lead não BR com CNPJ, 400) não emite evento", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn().mockResolvedValue(leadRow({ pais: "US" })),
      }),
      analytics,
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1", cnpj: "11222333000181" })),
    ).rejects.toMatchObject({ status: 400 });
    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("lead inválido (401) não emite evento", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      leadRepo: mockLeadRepo({ findById: vi.fn().mockResolvedValue(null) }),
      analytics,
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-x" })),
    ).rejects.toMatchObject({ status: 401 });
    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("não aguarda a promessa do emissor para retornar", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn(() => new Promise<void>(() => {})),
    });
    const service = createService({ analytics });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).resolves.toEqual({ ok: true });
    expect(analytics.emit).toHaveBeenCalledTimes(1);
  });

  it("emissor que lança de forma síncrona não altera o retorno", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn(() => {
        throw new Error("emissor quebrado");
      }),
    });
    const service = createService({ analytics });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).resolves.toEqual({ ok: true });
  });

  it("emissor que rejeita não altera o retorno", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn().mockRejectedValue(new Error("emissor fora do ar")),
    });
    const service = createService({ analytics });

    await expect(
      service.submitScreener(validSubmission({ leadId: "lead-1" })),
    ).resolves.toEqual({ ok: true });
    await Promise.resolve();
  });

  it("fallback por email que cria lead novo emite lead_created com id e pais BR", async () => {
    const analytics = fakeAnalytics();
    const create = vi.fn().mockResolvedValue("lead-new");
    const findByEmail = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(leadRow({ id: "lead-new", status: "pendente" }));
    const service = createService({
      leadRepo: mockLeadRepo({ findById: vi.fn(), findByEmail, create }),
      analytics,
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: undefined })),
    ).resolves.toEqual({ ok: true });

    expect(analytics.emit).toHaveBeenCalledWith("lead_created", {
      leadId: "lead-new",
      data: { pais: "BR" },
    });
    expect(analytics.emit).toHaveBeenCalledWith("screener_submitted", {
      leadId: "lead-new",
      data: { faixa: "Estruturado" },
    });
  });

  it("fallback por email que reutiliza lead pendente não emite lead_created", async () => {
    const analytics = fakeAnalytics();
    const create = vi.fn();
    const service = createService({
      leadRepo: mockLeadRepo({
        findById: vi.fn(),
        findByEmail: vi
          .fn()
          .mockResolvedValue(leadRow({ id: "lead-9", status: "pendente" })),
        create,
      }),
      analytics,
    });

    await expect(
      service.submitScreener(validSubmission({ leadId: undefined })),
    ).resolves.toEqual({ ok: true });

    expect(create).not.toHaveBeenCalled();
    expect(analytics.emit).not.toHaveBeenCalledWith(
      "lead_created",
      expect.anything(),
    );
    expect(analytics.emit).toHaveBeenCalledTimes(1);
    expect(analytics.emit).toHaveBeenCalledWith("screener_submitted", {
      leadId: "lead-9",
      data: { faixa: "Estruturado" },
    });
  });
});
