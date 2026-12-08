import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

const { mockProxyToInternal } = vi.hoisted(() => ({
  mockProxyToInternal: vi.fn(),
}));

vi.mock("@/lib/auth/proxy", () => ({
  proxyToInternal: mockProxyToInternal,
}));

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";

function makeRequest(): Request {
  return new Request(
    `http://localhost/api/admin-proxy/business-profile/${LEAD_ID}/inputs`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ companySite: "empresa.com.br" }),
    },
  );
}

beforeEach(() => {
  mockProxyToInternal.mockReset().mockReturnValue(NextResponse.json({ profile: null }));
});

describe("proxy PUT /api/admin-proxy/business-profile/[leadId]/inputs", () => {
  it("recusa leadId que não é UUID sem chamar o proxy (REV-29)", async () => {
    const { PUT } = await import("./route");

    const res = await PUT(makeRequest(), { params: { leadId: "../../x" } });

    expect(res.status).toBe(400);
    expect(mockProxyToInternal).not.toHaveBeenCalled();
  });

  it("encaminha para a rota interna de inputs (REV-29)", async () => {
    const { PUT } = await import("./route");
    const req = makeRequest();

    await PUT(req, { params: { leadId: LEAD_ID } });

    expect(mockProxyToInternal).toHaveBeenCalledWith(req, {
      target: `admin/business-profile/${LEAD_ID}/inputs`,
    });
  });
});
