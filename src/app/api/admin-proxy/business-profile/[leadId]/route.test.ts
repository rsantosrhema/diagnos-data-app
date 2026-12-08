import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

const { mockProxyToInternal } = vi.hoisted(() => ({
  mockProxyToInternal: vi.fn(),
}));

vi.mock("@/lib/auth/proxy", () => ({
  proxyToInternal: mockProxyToInternal,
}));

const LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";

function makeRequest(method: "GET" | "PUT" = "GET"): Request {
  return new Request(`http://localhost/api/admin-proxy/business-profile/${LEAD_ID}`, {
    method,
    ...(method === "PUT"
      ? { headers: { "content-type": "application/json" }, body: "{}" }
      : {}),
  });
}

beforeEach(() => {
  mockProxyToInternal.mockReset().mockReturnValue(NextResponse.json({ profile: null }));
});

describe("proxy /api/admin-proxy/business-profile/[leadId]", () => {
  it.each(["GET", "PUT"] as const)(
    "%s recusa leadId que não é UUID sem chamar o proxy (REV-25)",
    async (method) => {
      const route = await import("./route");
      const handler = route[method];

      const res = await handler(makeRequest(method), { params: { leadId: "../../../etc" } });

      expect(res.status).toBe(400);
      expect(mockProxyToInternal).not.toHaveBeenCalled();
    },
  );

  it.each(["GET", "PUT"] as const)(
    "%s encaminha para admin/business-profile/<id> (REV-25)",
    async (method) => {
      const route = await import("./route");
      const handler = route[method];
      const req = makeRequest(method);

      await handler(req, { params: { leadId: LEAD_ID } });

      expect(mockProxyToInternal).toHaveBeenCalledWith(req, {
        target: `admin/business-profile/${LEAD_ID}`,
      });
    },
  );
});
