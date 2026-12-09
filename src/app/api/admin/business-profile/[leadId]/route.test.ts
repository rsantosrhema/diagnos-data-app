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

const { mockGet, mockSaveEdits } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockSaveEdits: vi.fn(),
}));

vi.mock("@/lib/service/business-profile-service", () => ({
  createBusinessProfileService: vi.fn().mockReturnValue({
    get: mockGet,
    saveEdits: mockSaveEdits,
  }),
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

function makeRequest(body?: unknown): Request {
  return new Request(`http://localhost/api/admin/business-profile/${LEAD_ID}`, {
    method: body === undefined ? "GET" : "PUT",
    headers: { "content-type": "application/json", "x-internal-api-key": "key" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function context(leadId = LEAD_ID) {
  return { params: { leadId } };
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
  mockVerifyInternalApiKey.mockReset();
  mockRequireManager.mockReset();
  mockUnauthorized.mockReset();
  mockGet.mockReset();
  mockSaveEdits.mockReset();
  mockVerifyInternalApiKey.mockReturnValue(true);
  mockRequireManager.mockResolvedValue(MANAGER);
  mockUnauthorized.mockReturnValue(
    new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401 }),
  );
});

describe("GET /api/admin/business-profile/[leadId]", () => {
  it("retorna 401 sem chave interna (REV-07)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { GET } = await import("./route");

    const res = await GET(makeRequest(), context());

    expect(res.status).toBe(401);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("retorna 401 sem gerente autenticado (REV-07)", async () => {
    mockRequireManager.mockResolvedValue(null);
    const { GET } = await import("./route");

    const res = await GET(makeRequest(), context());

    expect(res.status).toBe(401);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("retorna 400 quando o leadId não é UUID (REV-07)", async () => {
    const { GET } = await import("./route");

    const res = await GET(makeRequest(), context("nao-uuid"));

    expect(res.status).toBe(400);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("devolve { profile } no sucesso (REV-07)", async () => {
    const profile = { leadId: LEAD_ID, status: "gerado" };
    mockGet.mockResolvedValue(profile);
    const { GET } = await import("./route");

    const res = await GET(makeRequest(), context());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ profile });
    expect(mockGet).toHaveBeenCalledWith(LEAD_ID);
  });

  it("mapeia o erro tipado do service (REV-07)", async () => {
    const { BusinessProfileServiceError } = await import(
      "@/lib/service/business-profile-service"
    );
    mockGet.mockRejectedValue(new BusinessProfileServiceError("Lead sem diagnóstico", 404));
    const { GET } = await import("./route");

    const res = await GET(makeRequest(), context());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Lead sem diagnóstico" });
  });

  it("responde 500 genérico em erro inesperado (REV-26)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockGet.mockRejectedValue(new Error("stack secreto"));
    const { GET } = await import("./route");

    const res = await GET(makeRequest(), context());

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Erro interno" });
  });
});

describe("PUT /api/admin/business-profile/[leadId]", () => {
  it("retorna 401 sem chave interna (REV-11)", async () => {
    mockVerifyInternalApiKey.mockReturnValue(false);
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ perfil: validPerfil() }), context());

    expect(res.status).toBe(401);
  });

  it("retorna 401 sem gerente (REV-11)", async () => {
    mockRequireManager.mockResolvedValue(null);
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ perfil: validPerfil() }), context());

    expect(res.status).toBe(401);
  });

  it("retorna 400 para corpo inválido com issues (REV-11)", async () => {
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest({ perfil: { descricao_curta: "x" } }), context());

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Dados inválidos");
    expect(body.issues).toBeTruthy();
    expect(mockSaveEdits).not.toHaveBeenCalled();
  });

  it("salva a edição com o gerente da sessão (REV-11)", async () => {
    const profile = { leadId: LEAD_ID, status: "gerado" };
    mockSaveEdits.mockResolvedValue(profile);
    const sessionManager = { id: "guard-manager", email: "sessao@rhema.com" };
    mockRequireManager.mockResolvedValue(sessionManager);
    const { PUT } = await import("./route");
    const perfil = validPerfil();

    const res = await PUT(makeRequest({ perfil }), context());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ profile });
    expect(mockSaveEdits).toHaveBeenCalledWith(LEAD_ID, perfil, sessionManager);
  });

  it("recusa identidade do gerente no corpo (.strict) (REV-11)", async () => {
    const { PUT } = await import("./route");

    const res = await PUT(
      makeRequest({ perfil: validPerfil(), managerId: "atacante" }),
      context(),
    );

    expect(res.status).toBe(400);
    expect(mockSaveEdits).not.toHaveBeenCalled();
  });
});
