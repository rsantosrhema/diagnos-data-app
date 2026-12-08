import { describe, it, expect } from "vitest";
import { formatLocationLabel, toPdfLocation } from "./location-label";

describe("formatLocationLabel", () => {
  it("mantém Cidade/UF para o Brasil, com ou sem país explícito", () => {
    expect(formatLocationLabel({ city: "São Paulo", state: "SP" })).toBe("São Paulo/SP");
    expect(formatLocationLabel({ city: "São Paulo", state: "SP", pais: "BR" })).toBe(
      "São Paulo/SP",
    );
  });

  it("devolve null para localização brasileira incompleta ou vazia", () => {
    expect(formatLocationLabel({ city: "São Paulo", state: null, pais: "BR" })).toBeNull();
    expect(formatLocationLabel({ city: " ", state: "SP" })).toBeNull();
    expect(formatLocationLabel(null)).toBeNull();
    expect(formatLocationLabel(undefined)).toBeNull();
  });

  it("mostra Cidade, País para leads fora do Brasil", () => {
    expect(formatLocationLabel({ city: "Toronto", state: null, pais: "CA" })).toBe(
      "Toronto, Canadá",
    );
    expect(formatLocationLabel({ city: "Toronto", state: "ON", pais: "CA" })).toBe(
      "Toronto, Canadá",
    );
  });

  it("devolve null sem cidade e cai no código quando o país é desconhecido", () => {
    expect(formatLocationLabel({ city: "", pais: "CA" })).toBeNull();
    expect(formatLocationLabel({ city: "Lugar", pais: "XX" })).toBe("Lugar, XX");
  });

  it("apara espaços de cidade e estado", () => {
    expect(formatLocationLabel({ city: "  Campinas ", state: " SP " })).toBe("Campinas/SP");
    expect(formatLocationLabel({ city: " Toronto ", pais: " CA " })).toBe("Toronto, Canadá");
  });
});

describe("toPdfLocation", () => {
  it("devolve a localização completa de um lead estrangeiro", () => {
    expect(toPdfLocation({ city: "Toronto", state: null, pais: "CA" })).toEqual({
      city: "Toronto",
      state: null,
      pais: "CA",
    });
  });

  it("devolve a localização completa de um lead brasileiro", () => {
    expect(toPdfLocation({ city: "São Paulo", state: "SP" })).toEqual({
      city: "São Paulo",
      state: "SP",
      pais: "BR",
    });
  });

  it("devolve undefined quando o rótulo seria nulo", () => {
    expect(toPdfLocation({ city: "", state: "SP" })).toBeUndefined();
    expect(toPdfLocation({ city: "São Paulo", state: null })).toBeUndefined();
    expect(toPdfLocation(null)).toBeUndefined();
  });
});
