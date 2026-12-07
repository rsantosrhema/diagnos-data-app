import { describe, it, expect } from "vitest";
import { resolveResearchLocale } from "./research-locale";
import type { AgentPayload } from "@/lib/screener/agent-payload";

const PAYLOAD = { empresa: { nome: "Corp LTDA" } } as unknown as AgentPayload;

describe("resolveResearchLocale (stub F1)", () => {
  it("devolve o locale padrão do Brasil para qualquer payload", () => {
    expect(resolveResearchLocale(PAYLOAD)).toEqual({
      pais: "BR",
      paisNome: "Brasil",
      idioma: "pt-BR",
      idiomaNome: "português",
    });
  });
});
