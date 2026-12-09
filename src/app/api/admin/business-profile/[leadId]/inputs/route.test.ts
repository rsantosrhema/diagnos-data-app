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

const { mockUpdateInputs, mockCreateService } = vi.hoisted(() => ({
  mockUpdateInputs: vi.fn(),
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

vi.mock("@/lib/supabase/server", () => ({
  getServiceClient: vi.fn().mockReturnValue({}),
}));

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";
const MANAGER = { id: "manager-1", email: "gerente@rhema.com" };

function makeRequest(body: unknown): Request {
  return new Request(`http://localhost/api/admin/business-profile/${LEAD_ID}/inputs`, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-internal-api-key": "key" },
    body: JSON.stringify(body),
  });
}

function context(leadId = LEAD_ID) {
  return { params: { leadId } };
}

beforeEach(() => {
  mockVerifyInternalApiKey.mockReset().mockReturnValue(true);
  mockRequireManager.mockReset().mockResolvedValue(MANAGER);
  mockUnauthorized.mockReset().mockReturnValue(
    new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401 }),
  );
  mockUpdateInputs.mockReset();
  mockCreateService.mockReset().mockReturnValue({ updateInputs: mockUpdateInputs });
});

describe("PUT /api/admin/business-profile/[leadId]/inputs", () => {
  it("retorna 401 sem chave interna (REV-29)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ companySite: "empresa.com.br" }), context());

    expect(res.status).toBe(401);
    expect(mockUpdateInputs).not.toHaveBeenCalled();
  });

  it("retorna 401 sem gerente (REV-29)", async () => {
    mockRequireManager.mockResolvedValue(null);
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ companySite: "empresa.com.br" }), context());

    expect(res.status).toBe(401);
  });

  it("retorna 400 quando o leadId não é UUID (REV-29)", async () => {
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ companySite: "empresa.com.br" }), context("x"));

    expect(res.status).toBe(400);
    expect(mockUpdateInputs).not.toHaveBeenCalled();
  });

  it("retorna 400 com issues quando o corpo é inválido (REV-29)", async () => {
    const { PUT } = await import("./route");

    const res = await PUT(
      makeRequest({ companySite: "localhost", cnpj: "11222333000182" }),
      context(),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Dados inválidos");
    expect(body.issues).toBeTruthy();
    expect(mockUpdateInputs).not.toHaveBeenCalled();
  });

  it("salva com o gerente da sessão e devolve o perfil (REV-29)", async () => {
    const profile = { leadId: LEAD_ID, status: "gerado" };
    mockUpdateInputs.mockResolvedValue(profile);
    const { PUT } = await import("./route");

    const res = await PUT(
      makeRequest({ companySite: "empresa.com.br", cnpj: "12.ABC.345/01DE-35" }),
      context(),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ profile });
    expect(mockUpdateInputs).toHaveBeenCalledWith(
      LEAD_ID,
      { companySite: "empresa.com.br", cnpj: "12.ABC.345/01DE-35" },
      MANAGER,
    );
  });

  it("mapeia o erro tipado do service (REV-29)", async () => {
    const { BusinessProfileServiceError } = await import(
      "@/lib/service/business-profile-service"
    );
    mockUpdateInputs.mockRejectedValue(
      new BusinessProfileServiceError("CNPJ só se aplica a empresas no Brasil", 400),
    );
    const { PUT } = await import("./route");

    const res = await PUT(
      makeRequest({ companySite: "empresa.com", cnpj: "11222333000181" }),
      context(),
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "CNPJ só se aplica a empresas no Brasil",
    });
  });

  it("responde 500 genérico em erro inesperado (REV-26)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockUpdateInputs.mockRejectedValue(new Error("stack interno"));
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ companySite: "empresa.com.br" }), context());

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Erro interno" });
  });
});
