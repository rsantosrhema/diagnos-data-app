import { describe, it, expect } from "vitest";
import {
  GENERIC_EMAIL_PROVIDERS,
  corporateEmailDomain,
  extractEmailDomain,
  isGenericEmailProvider,
} from "./email-domain";

describe("GENERIC_EMAIL_PROVIDERS", () => {
  it("lista exatamente os 18 provedores genéricos", () => {
    expect([...GENERIC_EMAIL_PROVIDERS].sort()).toEqual(
      [
        "aol.com",
        "bol.com.br",
        "gmail.com",
        "gmx.com",
        "hotmail.com",
        "icloud.com",
        "ig.com.br",
        "live.com",
        "msn.com",
        "outlook.com",
        "proton.me",
        "protonmail.com",
        "terra.com.br",
        "uol.com.br",
        "yahoo.com",
        "yahoo.com.br",
        "yandex.com",
        "zoho.com",
      ].sort(),
    );
    expect(GENERIC_EMAIL_PROVIDERS.size).toBe(18);
  });
});

describe("extractEmailDomain", () => {
  it("extrai o domínio do e-mail em minúsculas", () => {
    expect(extractEmailDomain("Ana@GrupoSilva.com.br")).toBe("gruposilva.com.br");
  });

  it("remove espaços nas pontas", () => {
    expect(extractEmailDomain("  ana@gruposilva.com.br  ")).toBe("gruposilva.com.br");
  });

  it("usa a parte após o último @", () => {
    expect(extractEmailDomain("a@b@empresa.com")).toBe("empresa.com");
  });

  it("devolve null sem arroba", () => {
    expect(extractEmailDomain("semarroba")).toBeNull();
  });

  it("devolve null para domínio sem ponto", () => {
    expect(extractEmailDomain("a@localhost")).toBeNull();
  });

  it("devolve null para e-mail vazio", () => {
    expect(extractEmailDomain("")).toBeNull();
    expect(extractEmailDomain("   ")).toBeNull();
  });

  it("remove ponto final do domínio", () => {
    expect(extractEmailDomain("ana@gruposilva.com.br.")).toBe("gruposilva.com.br");
  });
});

describe("isGenericEmailProvider", () => {
  it("reconhece provedor genérico ignorando caixa", () => {
    expect(isGenericEmailProvider("GMail.com")).toBe(true);
    expect(isGenericEmailProvider("yahoo.com.br")).toBe(true);
  });

  it("não reconhece domínio corporativo", () => {
    expect(isGenericEmailProvider("gruposilva.com.br")).toBe(false);
  });
});

describe("corporateEmailDomain", () => {
  it("devolve o domínio corporativo", () => {
    expect(corporateEmailDomain("ana@gruposilva.com.br")).toBe("gruposilva.com.br");
  });

  it("devolve null para provedor genérico", () => {
    expect(corporateEmailDomain("x@gmail.com")).toBeNull();
    expect(corporateEmailDomain("x@yahoo.com.br")).toBeNull();
  });

  it("devolve null para e-mail inválido", () => {
    expect(corporateEmailDomain("semarroba")).toBeNull();
    expect(corporateEmailDomain("a@localhost")).toBeNull();
  });
});
