import { describe, it, expect } from "vitest";
import { SCREENER_CONTRACT } from "./contract";
import { computeScores } from "./scoring";
import type { ScreenerResult } from "./scoring";
import { buildAgentPayload } from "./agent-payload";
import type { AgentPayloadInput } from "./agent-payload";
import { agentPayloadSchema } from "../schemas/agent-payload";

const DIMS = SCREENER_CONTRACT.dimensoes;

function makeInput(overrides: Partial<AgentPayloadInput> = {}): AgentPayloadInput {
  const dimensionAnswers = DIMS.map((d) => ({ dimensionId: d.id, nivel: 3 }));
  const result = computeScores(SCREENER_CONTRACT, dimensionAnswers, {});
  return {
    contract: SCREENER_CONTRACT,
    respondent: { name: "João Silva", role: "CTO" },
    company: { name: "Corp LTDA", size: "51 a 200" },
    profileAnswers: {
      perfil_01: "Indústria",
      perfil_02: "51 a 200",
      perfil_03: "R$ 5 a 50 milhões",
    },
    contextAnswers: {},
    dimensionAnswers,
    commercialAnswer: "Entre R$ 50 mil e R$ 250 mil",
    result,
    consent: {
      accepted: true,
      text: "Autorizo o uso dos dados para fins de diagnóstico.",
      acceptedAt: "2026-08-23T12:00:00Z",
    },
    ...overrides,
  };
}

describe("buildAgentPayload", () => {
  it("gera payload com versão 1.0", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.versao).toBe("1.0");
  });

  it("contém solicitante com nome e cargo", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.solicitante.nome).toBe("João Silva");
    expect(payload.solicitante.cargo).toBe("CTO");
  });

  it("contém empresa com nome, porte, segmento, funcionarios e faturamento", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.empresa.nome).toBe("Corp LTDA");
    expect(payload.empresa.porte).toBe("51 a 200");
    expect(payload.empresa.segmento).toBe("Indústria");
    expect(payload.empresa.funcionarios).toBe("51 a 200");
    expect(payload.empresa.faturamento).toBe("R$ 5 a 50 milhões");
  });

  it("empresa nula quando não fornecida", () => {
    const payload = buildAgentPayload(makeInput({ company: undefined, profileAnswers: undefined }));
    expect(payload.empresa.nome).toBeNull();
    expect(payload.empresa.porte).toBeNull();
    expect(payload.empresa.segmento).toBeNull();
    expect(payload.empresa.funcionarios).toBeNull();
    expect(payload.empresa.faturamento).toBeNull();
  });

  it("contém perfil da empresa nas respostas de perfil", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.perfil_empresa.perfil_01).toBe("Indústria");
    expect(payload.perfil_empresa.perfil_02).toBe("51 a 200");
    expect(payload.perfil_empresa.perfil_03).toBe("R$ 5 a 50 milhões");
  });

  it("contém 10 respostas pontuadas", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.respostas).toHaveLength(10);
  });

  it("cada resposta tem dimensao_id, dimensao, pergunta, nivel, peso, resposta", () => {
    const payload = buildAgentPayload(makeInput());
    for (const r of payload.respostas) {
      expect(r.dimensao_id.length).toBeGreaterThan(0);
      expect(r.dimensao.length).toBeGreaterThan(0);
      expect(r.pergunta.length).toBeGreaterThan(0);
      expect(r.nivel).toBeGreaterThanOrEqual(1);
      expect(r.nivel).toBeLessThanOrEqual(5);
      expect(r.peso).toBeGreaterThan(0);
      expect(r.resposta.length).toBeGreaterThan(0);
    }
  });

  describe("peso ajustado ao setor (MET-35)", () => {
    it("grava o peso de result.dimensionScores, não o peso base do contrato", () => {
      const base = makeInput();
      const adjusted: ScreenerResult = {
        ...base.result,
        dimensionScores: base.result.dimensionScores.map((d) =>
          d.id === "d07" ? { ...d, peso: 13 } : d,
        ),
      };

      const payload = buildAgentPayload({ ...base, result: adjusted });
      const d07 = payload.respostas.find((r) => r.dimensao_id === "d07");

      expect(SCREENER_CONTRACT.dimensoes.find((d) => d.id === "d07")?.peso).toBe(10);
      expect(d07?.peso).toBe(13);
    });

    it("cai para o peso do contrato quando a dimensão não está no resultado", () => {
      const base = makeInput();
      const withoutD07: ScreenerResult = {
        ...base.result,
        dimensionScores: base.result.dimensionScores.filter((d) => d.id !== "d07"),
      };

      const payload = buildAgentPayload({ ...base, result: withoutD07 });

      expect(payload.respostas.find((r) => r.dimensao_id === "d07")?.peso).toBe(10);
    });
  });

  it("contém resposta_comercial", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.resposta_comercial.pergunta.length).toBeGreaterThan(0);
    expect(payload.resposta_comercial.resposta).toBe("Entre R$ 50 mil e R$ 250 mil");
  });

  it("contém score com valor, faixa e descricao", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.score.valor).toBe(3.0);
    expect(payload.score.faixa).toBe("Estruturado");
    expect(payload.score.descricao.length).toBeGreaterThan(0);
  });

  it("contém risco com dimensao_id e nivel", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.risco.dimensao_id.length).toBeGreaterThan(0);
    expect(payload.risco.nivel).toBeGreaterThanOrEqual(1);
  });

  it("contém desequilibrio booleano", () => {
    const payload = buildAgentPayload(makeInput());
    expect(typeof payload.desequilibrio).toBe("boolean");
  });

  it("contém consentimento", () => {
    const payload = buildAgentPayload(makeInput());
    expect(payload.consentimento.aceito).toBe(true);
    expect(payload.consentimento.texto.length).toBeGreaterThan(0);
    expect(payload.consentimento.aceito_em).toBe("2026-08-23T12:00:00Z");
  });

  describe("localização da empresa", () => {
    it("preserva cidade e estado com acentos", () => {
      const payload = buildAgentPayload(
        makeInput({ location: { cidade: "São Paulo", estado: "SP" } }),
      );
      expect(payload.empresa.cidade).toBe("São Paulo");
      expect(payload.empresa.estado).toBe("SP");
    });

    it("emite cidade e estado nulos sem localização", () => {
      const payload = buildAgentPayload(makeInput());
      expect(payload.empresa).toHaveProperty("cidade");
      expect(payload.empresa).toHaveProperty("estado");
      expect(payload.empresa.cidade).toBeNull();
      expect(payload.empresa.estado).toBeNull();
    });

    it("emite cidade e estado nulos quando a localização tem valores nulos", () => {
      const payload = buildAgentPayload(makeInput({ location: { cidade: null, estado: null } }));
      expect(payload.empresa.cidade).toBeNull();
      expect(payload.empresa.estado).toBeNull();
    });

    it("preserva cidade e estado independentemente quando parciais", () => {
      const withCity = buildAgentPayload(
        makeInput({ location: { cidade: "Campinas", estado: null } }),
      );
      expect(withCity.empresa.cidade).toBe("Campinas");
      expect(withCity.empresa.estado).toBeNull();

      const withState = buildAgentPayload(
        makeInput({ location: { cidade: null, estado: "RJ" } }),
      );
      expect(withState.empresa.cidade).toBeNull();
      expect(withState.empresa.estado).toBe("RJ");
    });

    it("grava pais e idioma derivado da localização", () => {
      const payload = buildAgentPayload(
        makeInput({ location: { cidade: "Toronto", estado: null, pais: "CA" } }),
      );
      expect(payload.empresa.pais).toBe("CA");
      expect(payload.empresa.idioma).toBe("en");
      expect(agentPayloadSchema.safeParse(payload).success).toBe(true);
    });

    it("usa BR e pt-BR quando não há localização", () => {
      const payload = buildAgentPayload(makeInput());
      expect(payload.empresa.pais).toBe("BR");
      expect(payload.empresa.idioma).toBe("pt-BR");
      expect(agentPayloadSchema.safeParse(payload).success).toBe(true);
    });

    it("valida no agentPayloadSchema com e sem localização", () => {
      const withLocation = buildAgentPayload(
        makeInput({ location: { cidade: "São José do Rio Preto", estado: "SP" } }),
      );
      const withoutLocation = buildAgentPayload(makeInput());

      expect(agentPayloadSchema.safeParse(withLocation).success).toBe(true);
      expect(agentPayloadSchema.safeParse(withoutLocation).success).toBe(true);
    });

    it("grava o nome do estado (estado_nome) e o código separadamente", () => {
      const payload = buildAgentPayload(
        makeInput({
          location: {
            cidade: "La Plata",
            estado: "B",
            estadoNome: "Buenos Aires",
            pais: "AR",
          },
        }),
      );
      expect(payload.empresa.estado).toBe("B");
      expect(payload.empresa.estado_nome).toBe("Buenos Aires");
      expect(agentPayloadSchema.safeParse(payload).success).toBe(true);
    });

    it("grava estado_nome nulo sem estadoNome", () => {
      const payload = buildAgentPayload(makeInput());
      expect(payload.empresa).toHaveProperty("estado_nome");
      expect(payload.empresa.estado_nome).toBeNull();

      const comEstado = buildAgentPayload(
        makeInput({ location: { cidade: "Campinas", estado: "SP" } }),
      );
      expect(comEstado.empresa.estado_nome).toBeNull();
    });
  });

  describe("dominio_email", () => {
    it("grava o domínio corporativo informado", () => {
      const payload = buildAgentPayload(
        makeInput({ emailDomain: "gruposilva.com.br" }),
      );
      expect(payload.empresa.dominio_email).toBe("gruposilva.com.br");
    });

    it("grava null quando o domínio não é informado ou é genérico", () => {
      expect(buildAgentPayload(makeInput()).empresa.dominio_email).toBeNull();
      expect(
        buildAgentPayload(makeInput({ emailDomain: null })).empresa.dominio_email,
      ).toBeNull();
    });
  });

  describe("campos do negócio (FORM-14)", () => {
    it("grava descricao_negocio, site e cnpj recebidos em business", () => {
      const payload = buildAgentPayload(
        makeInput({
          business: {
            descricao: "Vendemos alimentos para supermercados",
            site: "https://empresa.com.br",
            cnpj: "11222333000181",
          },
        }),
      );
      expect(payload.empresa.descricao_negocio).toBe("Vendemos alimentos para supermercados");
      expect(payload.empresa.site).toBe("https://empresa.com.br");
      expect(payload.empresa.cnpj).toBe("11222333000181");
    });

    it("grava os três campos como null sem business", () => {
      const payload = buildAgentPayload(makeInput());
      expect(payload.empresa.descricao_negocio).toBeNull();
      expect(payload.empresa.site).toBeNull();
      expect(payload.empresa.cnpj).toBeNull();
    });

    it("valida o payload com os campos do negócio", () => {
      const payload = buildAgentPayload(
        makeInput({
          business: {
            descricao: "Vendemos alimentos para supermercados",
            site: "https://empresa.com.br",
            cnpj: "11222333000181",
          },
        }),
      );
      expect(agentPayloadSchema.safeParse(payload).success).toBe(true);
    });
  });
});
