import { beforeEach, describe, expect, it, vi } from "vitest";
import { createResearcherAgent } from "./researcher";
import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { ResearchFeedback } from "./types";
import type { Exa } from "exa-js";

function makePayload(overrides: Partial<AgentPayload> = {}): AgentPayload {
  return {
    versao: "1.0",
    solicitante: { nome: "João Silva", cargo: "CTO" },
    empresa: {
      nome: "Corp LTDA",
      porte: "51 a 200",
      segmento: "Indústria",
      funcionarios: "51 a 200",
      faturamento: "R$ 5 a 50 milhões",
    },
    contexto: {},
    perfil_empresa: {},
    respostas: [],
    resposta_comercial: { pergunta: "Q?", resposta: "Até R$ 50 mil" },
    score: { valor: 2.1, faixa: "Emergente", descricao: "Início" },
    risco: { dimensao_id: "d01", nivel: 2 },
    desequilibrio: false,
    consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-23T12:00:00Z" },
    ...overrides,
  };
}

function makeFeedback(overrides: Partial<ResearchFeedback> = {}): ResearchFeedback {
  return {
    tentativa: 2,
    instrucoes: "refazer",
    problemas: [],
    criterios_reprovados: ["identidade_empresa"],
    queries_sugeridas: [],
    descartar_fontes: [],
    ...overrides,
  };
}

describe("researcher com feedback do juiz", () => {
  let searchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    searchMock = vi.fn().mockResolvedValue({ results: [] });
  });

  function agent() {
    return createResearcherAgent({ exa: { search: searchMock } as unknown as Pick<Exa, "search"> });
  }

  it("sem options usa exatamente as queries padrão", async () => {
    const semOptions = await agent().run(makePayload());
    const queriesSemOptions = searchMock.mock.calls.map((c) => c[0]);

    searchMock.mockClear();
    const comOptionsVazio = await agent().run(makePayload(), {});
    const queriesComOptions = searchMock.mock.calls.map((c) => c[0]);

    expect(queriesComOptions).toEqual(queriesSemOptions);
    expect(comOptionsVazio.sections.map((s) => s.query)).toEqual(
      semOptions.sections.map((s) => s.query),
    );
  });

  it("substitui só a query da seção de mesma key", async () => {
    const research = await agent().run(
      makePayload(),
      {
        feedback: makeFeedback({
          queries_sugeridas: [
            { key: "concorrentes", query: "Grupo Silva varejo Recife concorrentes" },
          ],
        }),
      },
    );

    expect(searchMock).toHaveBeenCalledWith(
      "Grupo Silva varejo Recife concorrentes",
      expect.objectContaining({ type: "auto" }),
    );
    expect(research.sections.find((s) => s.key === "concorrentes")!.query).toBe(
      "Grupo Silva varejo Recife concorrentes",
    );
    expect(research.sections.map((s) => s.key)).toEqual([
      "segmento",
      "faturamento",
      "porte",
      "concorrentes",
    ]);

    // A busca de identidade da F2 (category "company") não é seção nem aceita sugestão.
    const queriesChamadas = searchMock.mock.calls
      .filter(([, options]) => (options as { category?: string }).category !== "company")
      .map((c) => c[0] as string);
    expect(queriesChamadas).toHaveLength(4);
    expect(queriesChamadas.filter((q) => q.includes("Indústria"))).toHaveLength(1);
  });

  it("não cria seção nova quando a key sugerida não existe no payload", async () => {
    const research = await agent().run(
      makePayload({ empresa: { ...makePayload().empresa, nome: null } }),
      {
        feedback: makeFeedback({
          queries_sugeridas: [{ key: "concorrentes", query: "não deve ser chamada" }],
        }),
      },
    );

    expect(searchMock).toHaveBeenCalledTimes(3);
    expect(research.sections.map((s) => s.key)).toEqual(["segmento", "faturamento", "porte"]);
    expect(searchMock.mock.calls.map((c) => c[0])).not.toContain("não deve ser chamada");
  });

  it("remove dos resultados e de sources as fontes descartadas", async () => {
    searchMock.mockResolvedValue({
      results: [
        { title: "Errada", url: "https://errada.com", highlights: ["ruído"] },
        { title: "Certa", url: "https://certa.com", highlights: ["útil"] },
      ],
    });

    const research = await agent().run(makePayload(), {
      feedback: makeFeedback({ descartar_fontes: ["https://errada.com"] }),
    });

    for (const section of research.sections) {
      expect(section.results.map((r) => r.url)).not.toContain("https://errada.com");
    }
    expect(research.sources).toEqual(["https://certa.com"]);
  });
});
