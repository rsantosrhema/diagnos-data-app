import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";
import { resetAllRateLimits } from "@/lib/rate-limit";

const PORTAL_LIMIT = 30;

function portalReq(ip = "203.0.113.7", token = "tok-1"): NextRequest {
  return new NextRequest(`http://localhost/api/public-proxy/portal/${token}`, {
    headers: { "x-real-ip": ip },
  });
}

describe("middleware rate limit (PORTAL-09)", () => {
  beforeEach(() => resetAllRateLimits());

  it("permite até 30 requisições por minuto ao endpoint do portal", () => {
    for (let i = 1; i <= PORTAL_LIMIT; i++) {
      const res = middleware(portalReq());
      expect(res.status).not.toBe(429);
    }
  });

  it("responde 429 com Retry-After ao exceder 30 requisições", () => {
    for (let i = 1; i <= PORTAL_LIMIT; i++) middleware(portalReq());
    const blocked = middleware(portalReq());
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    const body = blocked.body;
    expect(body).toBeTruthy();
  });

  it("não bloqueia IPs diferentes na mesma janela", () => {
    for (let i = 1; i <= PORTAL_LIMIT; i++) middleware(portalReq("203.0.113.7"));
    const other = middleware(portalReq("198.51.100.9"));
    expect(other.status).not.toBe(429);
  });
});

const LOCALIDADES_LIMIT = 60;

function localidadesReq(ip = "203.0.113.10", uf = "SP"): NextRequest {
  return new NextRequest(`http://localhost/api/public-proxy/localidades?uf=${uf}`, {
    headers: { "x-real-ip": ip },
  });
}

function portalTokenReq(ip = "203.0.113.10", token = "tok-1"): NextRequest {
  return new NextRequest(`http://localhost/api/public-proxy/portal/${token}`, {
    headers: { "x-real-ip": ip },
  });
}

describe("middleware rate limit (LOC-08)", () => {
  beforeEach(() => resetAllRateLimits());

  it("permite até 60 requisições por minuto ao endpoint de localidades", () => {
    for (let i = 1; i <= LOCALIDADES_LIMIT; i++) {
      const res = middleware(localidadesReq());
      expect(res.status).not.toBe(429);
    }
  });

  it("responde 429 com Retry-After na 61ª requisição ao endpoint de localidades", () => {
    for (let i = 1; i <= LOCALIDADES_LIMIT; i++) middleware(localidadesReq());
    const blocked = middleware(localidadesReq());
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    expect(blocked.body).toBeTruthy();
  });

  it("não bloqueia IPs diferentes na mesma janela em localidades", () => {
    for (let i = 1; i <= LOCALIDADES_LIMIT; i++) middleware(localidadesReq("203.0.113.10"));
    const other = middleware(localidadesReq("198.51.100.20"));
    expect(other.status).not.toBe(429);
  });

  it("isola o limite por caminho: esgotar localidades não bloqueia o portal", () => {
    for (let i = 1; i <= LOCALIDADES_LIMIT + 1; i++) middleware(localidadesReq());
    const portal = middleware(portalTokenReq());
    expect(portal.status).not.toBe(429);
  });

  it("isola o limite por caminho: esgotar o portal não bloqueia localidades", () => {
    for (let i = 1; i <= PORTAL_LIMIT + 1; i++) middleware(portalTokenReq());
    const localidades = middleware(localidadesReq());
    expect(localidades.status).not.toBe(429);
  });
});

const BUSINESS_GENERATE_LIMIT = 10;
const BUSINESS_GENERIC_LIMIT = 60;
const BUSINESS_LEAD_ID = "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f";

function businessReq(path: string, ip = "203.0.113.30"): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    headers: { "x-real-ip": ip },
  });
}

describe("middleware rate limit (REV-25)", () => {
  beforeEach(() => resetAllRateLimits());

  it("limita generate a 10 por minuto por IP", () => {
    for (let i = 1; i <= BUSINESS_GENERATE_LIMIT; i++) {
      const res = middleware(businessReq("/api/admin-proxy/business-profile/generate"));
      expect(res.status).not.toBe(429);
    }
    const blocked = middleware(businessReq("/api/admin-proxy/business-profile/generate"));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });

  it("limita a leitura/edição do perfil a 60 por minuto por IP", () => {
    const path = `/api/admin-proxy/business-profile/${BUSINESS_LEAD_ID}`;
    for (let i = 1; i <= BUSINESS_GENERIC_LIMIT; i++) {
      expect(middleware(businessReq(path)).status).not.toBe(429);
    }
    expect(middleware(businessReq(path)).status).toBe(429);
  });

  it("dá contadores próprios a generate e confirm", () => {
    for (let i = 1; i <= BUSINESS_GENERATE_LIMIT; i++) {
      middleware(businessReq("/api/admin-proxy/business-profile/generate"));
    }
    expect(
      middleware(businessReq("/api/admin-proxy/business-profile/generate")).status,
    ).toBe(429);

    expect(
      middleware(businessReq("/api/admin-proxy/business-profile/confirm")).status,
    ).not.toBe(429);
  });
});
