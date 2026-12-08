import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockVerifyInternalApiKey, mockRequireManager, mockUnauthorized } = vi.hoisted(
  () => ({
    mockVerifyInternalApiKey: vi.fn(),
    mockRequireManager: vi.fn(),
    mockUnauthorized: vi.fn(),
  }),
);

vi.mock("@/lib/auth/internal-key", () => ({
  verifyInternalApiKey: mockVerifyInternalApiKey,
}));

vi.mock("@/lib/auth/guard", () => ({
  requireManager: mockRequireManager,
  unauthorized: mockUnauthorized,
}));

const { mockConfirm, mockCreateProfileService } = vi.hoisted(() => ({
  mockConfirm: vi.fn(),
  mockCreateProfileService: vi.fn(),
}));

vi.mock("@/lib/service/business-profile-service", () => ({
  createBusinessProfileService: mockCreateProfileService,
  BusinessProfileServiceError: class BusinessProfileServiceError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
}));

const { mockGenerateReport, mockCreateAdminService } = vi.hoisted(() => ({
  mockGenerateReport: vi.fn(),
  mockCreateAdminService: vi.fn(),
}));

vi.mock("@/lib/service/admin-service", () => ({
  createAdminService: mockCreateAdminService,
  AdminServiceError: class AdminServiceError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
}));

const { mockDispatchWorker } = vi.hoisted(() => ({
  mockDispatchWorker: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/http/dispatch-worker", () => ({
  dispatchWorker: mockDispatchWorker,
}));

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: vi.fn().mockReturnValue({}),
}));

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";
const MANAGER = { id: "manager-1", email: "gerente@rhema.com" };

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/admin/business-profile/confirm", {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-api-key": "key" },
    body: JSON.stringify(body),
  });
}

function validPerfil() {
  return {
    descricao_curta: "Distribuidora de alimentos para o varejo do interior paulista.",
    modelo_negocio: "distribuicao_atacado",
    modelo_negocio_detalhe: "Distribuição atacadista de alimentos",
    o_que_vende: ["Alimentos secos"],
    publico: "B2B",
    clientes_alvo: "Supermercados do interior",
    canais: ["Venda direta"],
    palavras_chave_mercado: ["distribuição de alimentos"],
    tipos_concorrente: ["Distribuidoras regionais"],
  };
}

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset().mockReturnValue(true);
  mockRequireManager.mockReset().mockResolvedValue(MANAGER);
  mockUnauthorized.mockReset().mockReturnValue(
    new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401 }),
  );
  mockConfirm
    .mockReset()
    .mockImplementation(
      async (
        _leadId: string,
        _input: unknown,
        _manager: unknown,
        options?: { enqueue?: () => Promise<void> },
      ) => {
        await options?.enqueue?.();
      },
    );
  mockCreateProfileService.mockReset().mockReturnValue({ confirm: mockConfirm });
  mockGenerateReport.mockReset().mockResolvedValue({ ok: true, queued: true });
  mockCreateAdminService.mockReset().mockReturnValue({
    generateReport: mockGenerateReport,
  });
  mockDispatchWorker.mockReset().mockResolvedValue(undefined);
});

describe("POST /api/admin/business-profile/confirm", () => {
  it("retorna 401 sem chave interna (REV-16)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID }));

    expect(res.status).toBe(401);
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it("retorna 401 sem gerente (REV-16)", async () => {
    mockRequireManager.mockResolvedValue(null);
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID }));

    expect(res.status).toBe(401);
  });

  it("retorna 400 quando perfil e semPerfil vêm juntos (REV-19)", async () => {
    const { POST } = await import("./route");

    const res = await POST(
      makeRequest({ leadId: LEAD_ID, perfil: validPerfil(), semPerfil: true }),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Dados inválidos");
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it("confirma, enfileira e aciona o worker (REV-16/REV-20)", async () => {
    const { POST } = await import("./route");
    const perfil = validPerfil();

    const res = await POST(makeRequest({ leadId: LEAD_ID, perfil }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, queued: true });
    expect(mockConfirm).toHaveBeenCalledWith(
      LEAD_ID,
      { perfil, semPerfil: undefined },
      MANAGER,
      { enqueue: expect.any(Function) },
    );
    expect(mockGenerateReport).toHaveBeenCalledWith(LEAD_ID);
    expect(mockDispatchWorker).toHaveBeenCalledTimes(1);
    const confirmOrder = mockConfirm.mock.invocationCallOrder[0];
    const generateOrder = mockGenerateReport.mock.invocationCallOrder[0];
    const dispatchOrder = mockDispatchWorker.mock.invocationCallOrder[0];
    expect(confirmOrder).toBeLessThan(generateOrder);
    expect(generateOrder).toBeLessThan(dispatchOrder);
  });

  it("não enfileira dois jobs no duplo clique (REV-17)", async () => {
    const { AdminServiceError } = await import("@/lib/service/admin-service");
    const { POST } = await import("./route");
    mockGenerateReport
      .mockResolvedValueOnce({ ok: true, queued: true })
      .mockRejectedValueOnce(
        new AdminServiceError("Relatório já está na fila ou em processamento", 409),
      );

    const first = await POST(makeRequest({ leadId: LEAD_ID, semPerfil: true }));
    const second = await POST(makeRequest({ leadId: LEAD_ID, semPerfil: true }));

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({
      error: "Relatório já está na fila ou em processamento",
    });
    expect(mockGenerateReport).toHaveBeenCalledTimes(2);
    expect(mockDispatchWorker).toHaveBeenCalledTimes(1);
  });

  it("confirma sem perfil explicitamente (REV-18)", async () => {
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID, semPerfil: true }));

    expect(res.status).toBe(200);
    expect(mockConfirm).toHaveBeenCalledWith(
      LEAD_ID,
      { perfil: undefined, semPerfil: true },
      MANAGER,
      { enqueue: expect.any(Function) },
    );
  });

  it("mapeia o 409 do generateReport e não aciona o worker (REV-17)", async () => {
    const { AdminServiceError } = await import("@/lib/service/admin-service");
    mockGenerateReport.mockRejectedValue(
      new AdminServiceError("Confirme o perfil do negócio antes de gerar o relatório", 409),
    );
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID, semPerfil: true }));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Confirme o perfil do negócio antes de gerar o relatório",
    });
    expect(mockDispatchWorker).not.toHaveBeenCalled();
  });

  it("mapeia o 409 do confirm e não enfileira (REV-19)", async () => {
    const { BusinessProfileServiceError } = await import(
      "@/lib/service/business-profile-service"
    );
    mockConfirm.mockRejectedValue(
      new BusinessProfileServiceError("Perfil em geração; aguarde", 409),
    );
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID, semPerfil: true }));

    expect(res.status).toBe(409);
    expect(mockGenerateReport).not.toHaveBeenCalled();
    expect(mockDispatchWorker).not.toHaveBeenCalled();
  });

  it("responde 500 genérico em erro inesperado (REV-26)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockConfirm.mockRejectedValue(new Error("stack interno"));
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID, semPerfil: true }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Erro interno" });
  });
});
