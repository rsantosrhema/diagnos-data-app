import { describe, expect, it } from "vitest";

import { formatCnpj, isValidCnpj, normalizeCnpj } from "./cnpj";

describe("normalizeCnpj", () => {
  it("remove máscara, espaços e normaliza para maiúsculas", () => {
    expect(normalizeCnpj(" 11.222.333/0001-81 ")).toBe("11222333000181");
    expect(normalizeCnpj("12.abc.345/01de-35")).toBe("12ABC34501DE35");
  });
});

describe("isValidCnpj — numérico", () => {
  it("aceita CNPJ válido com e sem máscara", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
  });

  it("recusa dígito verificador errado", () => {
    expect(isValidCnpj("11222333000182")).toBe(false);
  });
});

describe("isValidCnpj — alfanumérico (IN RFB 2.229/2024)", () => {
  it("aceita CNPJ alfanumérico com máscara e minúsculo", () => {
    expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true);
    expect(isValidCnpj("12abc34501de35")).toBe(true);
  });

  it("recusa dígito verificador errado", () => {
    expect(isValidCnpj("12ABC34501DE36")).toBe(false);
  });
});

describe("isValidCnpj — casos inválidos", () => {
  it("recusa sequências repetidas", () => {
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
    expect(isValidCnpj("11111111111111")).toBe(false);
  });

  it("recusa tamanho diferente de 14", () => {
    expect(isValidCnpj("1122233300018")).toBe(false);
    expect(isValidCnpj("112223330001811")).toBe(false);
    expect(isValidCnpj("")).toBe(false);
  });

  it("recusa letra nas posições dos dígitos verificadores", () => {
    expect(isValidCnpj("12ABC34501DE3A")).toBe(false);
  });
});

describe("isValidCnpj — dígito verificador 0 (resto da soma < 2)", () => {
  it.each([
    ["10000000000900", "dez primeiros DVs 0"],
    ["10000000000307", "primeiro DV 0"],
    ["10000000000650", "segundo DV 0"],
  ])("aceita o numérico %s (%s)", (cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
  });

  it.each([
    ["12ABC3450EDE00", "dois DVs 0"],
    ["12ABC34502DE06", "primeiro DV 0"],
    ["12ABC34503DE60", "segundo DV 0"],
  ])("aceita o alfanumérico %s (%s)", (cnpj) => {
    expect(isValidCnpj(cnpj)).toBe(true);
  });

  it("aceita com máscara", () => {
    expect(isValidCnpj("10.000.000/0009-00")).toBe(true);
    expect(isValidCnpj("12.ABC.345/0EDE-00")).toBe(true);
  });
});

describe("formatCnpj", () => {
  it("aplica a máscara 00.000.000/0000-00", () => {
    expect(formatCnpj("12ABC34501DE35")).toBe("12.ABC.345/01DE-35");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});
