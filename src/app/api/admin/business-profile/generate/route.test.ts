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

const { mockGenerate, mockCreateService } = vi.hoisted(() => ({
  mockGenerate: vi.fn(),
  mockCreateService: vi.fn(),
}));

vi.mock("@/lib/service/business-profile-service", () => ({
  createBusinessProfileService: mockCreateService,
  BusinessProfileServiceError: class BusinessProfileServiceError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
}));

const { mockGetStageLlmModel, mockGetStageModelId } = vi.hoisted(() => ({
  mockGetStageLlmModel: vi.fn(() => "llm-profile"),
  mockGetStageModelId: vi.fn(() => "model-profile"),
}));

vi.mock("@/lib/agents/llm", () => ({
  getStageLlmModel: mockGetStageLlmModel,
  getStageModelId: mockGetStageModelId,
}));

const { mockCreateAgent } = vi.hoisted(() => ({
  mockCreateAgent: vi.fn(() => ({ run: vi.fn() })),
}));

vi.mock("@/lib/agents/business-profile", () => ({
  createBusinessProfileAgent: mockCreateAgent,
}));

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: vi.fn().mockReturnValue({}),
}));

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/admin/business-profile/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-api-key": "key" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset().mockReturnValue(true);
  mockRequireManager.mockReset().mockResolvedValue({ id: "manager-1", email: "m@rhema.com" });
  mockUnauthorized.mockReset().mockReturnValue(
    new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401 }),
  );
  mockGenerate.mockReset();
  mockCreateService.mockReset().mockReturnValue({ generate: mockGenerate });
  mockGetStageLlmModel.mockClear();
  mockGetStageModelId.mockClear();
  mockCreateAgent.mockClear();
});

describe("POST /api/admin/business-profile/generate", () => {
  it("exporta maxDuration = 90 (REV-06)", async () => {
    const route = await import("./route");
    expect(route.maxDuration).toBe(90);
  });

  it("retorna 401 sem chave interna (REV-06)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID }));

    expect(res.status).toBe(401);
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it("retorna 401 sem gerente (REV-06)", async () => {
    mockRequireManager.mockResolvedValue(null);
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID }));

    expect(res.status).toBe(401);
  });

  it("retorna 400 para leadId inválido com issues (REV-06)", async () => {
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: "nao-uuid" }));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Dados inválidos");
    expect(body.issues).toBeTruthy();
  });

  it("repassa regenerate e devolve o perfil (REV-06)", async () => {
    const profile = { leadId: LEAD_ID, status: "gerado" };
    mockGenerate.mockResolvedValue(profile);
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID, regenerate: true }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ profile });
    expect(mockGenerate).toHaveBeenCalledWith(LEAD_ID, { regenerate: true });
  });

  it("monta o agente com o modelo da etapa profile (REV-06)", async () => {
    mockGenerate.mockResolvedValue({ leadId: LEAD_ID, status: "gerado" });
    const { POST } = await import("./route");

    await POST(makeRequest({ leadId: LEAD_ID }));

    expect(mockGetStageLlmModel).toHaveBeenCalledWith("profile");
    expect(mockGetStageModelId).toHaveBeenCalledWith("profile");
    expect(mockCreateAgent).toHaveBeenCalledWith({ llm: "llm-profile" });
    expect(mockCreateService).toHaveBeenCalledWith(
      expect.objectContaining({ modelId: "model-profile" }),
    );
  });

  it("mapeia o 409 do service (REV-06)", async () => {
    const { BusinessProfileServiceError } = await import(
      "@/lib/service/business-profile-service"
    );
    mockGenerate.mockRejectedValue(
      new BusinessProfileServiceError("Perfil já está sendo gerado", 409),
    );
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID }));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Perfil já está sendo gerado" });
  });

  it("responde 500 genérico em erro inesperado (REV-26)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockGenerate.mockRejectedValue(new Error("stack interno"));
    const { POST } = await import("./route");

    const res = await POST(makeRequest({ leadId: LEAD_ID }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Erro interno" });
  });
});
