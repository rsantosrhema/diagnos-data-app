import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

const { mockProxyToInternal } = vi.hoisted(() => ({
  mockProxyToInternal: vi.fn(),
}));

vi.mock("@/lib/auth/proxy", () => ({
  proxyToInternal: mockProxyToInternal,
}));

beforeEach(() => {
  mockProxyToInternal.mockReset().mockReturnValue(NextResponse.json({}));
});

describe("proxy POST /api/admin-proxy/business-profile/confirm", () => {
  it("encaminha para a rota interna de confirmação (REV-25)", async () => {
    const { POST } = await import("./route");
    const req = new Request("http://localhost/api/admin-proxy/business-profile/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });

    await POST(req);

    expect(mockProxyToInternal).toHaveBeenCalledWith(req, {
      target: "admin/business-profile/confirm",
    });
  });
});
