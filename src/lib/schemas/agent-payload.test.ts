import { describe, it, expect } from "vitest";
import { agentPayloadSchema } from "./agent-payload";

const validPayload = {
  versao: "1.0",
  solicitante: { nome: "Ana", cargo: "CTO" },
  empresa: {
    nome: "Corp",
    porte: "Médio",
    segmento: "Indústria",
    funcionarios: "51 a 200",
    faturamento: "R$ 5 a 50 milhões",
  },
  contexto: { perfil_01: "Indústria" },
  perfil_empresa: { perfil_01: "Indústria" },
  respostas: [
    {
      dimensao_id: "d01",
      dimensao: "Governança",
      pergunta: "Pergunta",
      nivel: 2,
      peso: 10,
      resposta: "Ad hoc",
    },
  ],
  resposta_comercial: { pergunta: "Q?", resposta: "Até R$ 50 mil" },
  score: { valor: 2.1, faixa: "Emergente", descricao: "Início" },
  risco: { dimensao_id: "d01", nivel: 2 },
  desequilibrio: false,
  consentimento: { aceito: true, texto: "ok", aceito_em: "2026-08-23T12:00:00Z" },
};

function payloadComLocalizacao(localizacao: Record<string, unknown>) {
  return { ...validPayload, empresa: { ...validPayload.empresa, ...localizacao } };
}

function parseValido(input: unknown) {
  const result = agentPayloadSchema.safeParse(input);
  if (!result.success) throw new Error(`payload deveria ser válido: ${result.error.message}`);
  return result.data;
}

describe("agentPayloadSchema", () => {
  it("aceita payload válido", () => {
    const result = agentPayloadSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
  });

  it("rejeita payload com score.faixa ausente", () => {
    const { faixa, ...rest } = validPayload.score;
    const result = agentPayloadSchema.safeParse({ ...validPayload, score: rest });
    expect(result.success).toBe(false);
  });

  it("rejeita nivel fora de 1..5", () => {
    const result = agentPayloadSchema.safeParse({
      ...validPayload,
      respostas: [{ ...validPayload.respostas[0], nivel: 9 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejeita respostas vazias (pipeline sem dados)", () => {
    const result = agentPayloadSchema.safeParse({ ...validPayload, respostas: [] });
    expect(result.success).toBe(false);
  });

  it("rejeita campos extras (strict)", () => {
    const result = agentPayloadSchema.safeParse({ ...validPayload, hacker: true });
    expect(result.success).toBe(false);
  });

  it("aceita payload legado sem empresa.cidade e empresa.estado", () => {
    const parsed = parseValido(validPayload);
    expect(parsed.empresa.cidade).toBeUndefined();
    expect(parsed.empresa.estado).toBeUndefined();
  });

  it("preserva empresa.cidade e empresa.estado quando presentes", () => {
    const parsed = parseValido(payloadComLocalizacao({ cidade: "São Paulo", estado: "SP" }));
    expect(parsed.empresa.cidade).toBe("São Paulo");
    expect(parsed.empresa.estado).toBe("SP");
  });

  it("aceita empresa.cidade e empresa.estado nulos", () => {
    const parsed = parseValido(payloadComLocalizacao({ cidade: null, estado: null }));
    expect(parsed.empresa.cidade).toBeNull();
    expect(parsed.empresa.estado).toBeNull();
  });

  it("aceita localização parcial (cidade nula e estado preenchido)", () => {
    const parsed = parseValido(payloadComLocalizacao({ cidade: null, estado: "SP" }));
    expect(parsed.empresa.cidade).toBeNull();
    expect(parsed.empresa.estado).toBe("SP");
  });

  it("rejeita empresa.cidade não string", () => {
    const result = agentPayloadSchema.safeParse(payloadComLocalizacao({ cidade: 123 }));
    expect(result.success).toBe(false);
  });

  it("rejeita empresa.estado não string", () => {
    const result = agentPayloadSchema.safeParse(payloadComLocalizacao({ estado: 123 }));
    expect(result.success).toBe(false);
  });

  it("rejeita chave extra no root mesmo com localização (strict)", () => {
    const result = agentPayloadSchema.safeParse({
      ...payloadComLocalizacao({ cidade: "São Paulo", estado: "SP" }),
      hacker: true,
    });
    expect(result.success).toBe(false);
  });

  it("aceita e preserva empresa.pais e empresa.idioma", () => {
    const parsed = parseValido(payloadComLocalizacao({ pais: "CA", idioma: "en" }));
    expect(parsed.empresa.pais).toBe("CA");
    expect(parsed.empresa.idioma).toBe("en");
  });

  it("aceita payload antigo sem empresa.pais e empresa.idioma", () => {
    const parsed = parseValido(payloadComLocalizacao({ cidade: "São Paulo", estado: "SP" }));
    expect(parsed.empresa.pais).toBeUndefined();
    expect(parsed.empresa.idioma).toBeUndefined();
  });

  it("aceita empresa.pais e empresa.idioma nulos", () => {
    const parsed = parseValido(payloadComLocalizacao({ pais: null, idioma: null }));
    expect(parsed.empresa.pais).toBeNull();
    expect(parsed.empresa.idioma).toBeNull();
  });

  it("rejeita empresa.pais não string", () => {
    const result = agentPayloadSchema.safeParse(payloadComLocalizacao({ pais: 42 }));
    expect(result.success).toBe(false);
  });

  describe("empresa.dominio_email", () => {
    it("mantém o domínio corporativo no round-trip do payload", () => {
      const parsed = parseValido(payloadComLocalizacao({ dominio_email: "x.com.br" }));
      expect(parsed.empresa.dominio_email).toBe("x.com.br");
    });

    it("aceita dominio_email nulo (provedor genérico)", () => {
      const parsed = parseValido(payloadComLocalizacao({ dominio_email: null }));
      expect(parsed.empresa.dominio_email).toBeNull();
    });

    it("aceita lead antigo sem o campo", () => {
      const parsed = parseValido(validPayload);
      expect(parsed.empresa.dominio_email).toBeUndefined();
    });

    it("rejeita domínio acima de 253 caracteres", () => {
      const result = agentPayloadSchema.safeParse(
        payloadComLocalizacao({ dominio_email: `${"a".repeat(254)}.com` }),
      );
      expect(result.success).toBe(false);
    });

    it("rejeita dominio_email não string", () => {
      const result = agentPayloadSchema.safeParse(
        payloadComLocalizacao({ dominio_email: 123 }),
      );
      expect(result.success).toBe(false);
    });
  });

  describe("empresa.estado_nome (LOC-24)", () => {
    it("aceita e preserva o nome do estado ao lado do código", () => {
      const parsed = parseValido(
        payloadComLocalizacao({ estado: "B", estado_nome: "Buenos Aires", pais: "AR" }),
      );
      expect(parsed.empresa.estado).toBe("B");
      expect(parsed.empresa.estado_nome).toBe("Buenos Aires");
    });

    it("aceita lead antigo sem estado_nome", () => {
      const parsed = parseValido(payloadComLocalizacao({ estado: "SP" }));
      expect(parsed.empresa.estado_nome).toBeUndefined();
    });

    it("aceita estado_nome nulo e recusa acima de 120 caracteres", () => {
      expect(
        agentPayloadSchema.safeParse(payloadComLocalizacao({ estado_nome: null })).success,
      ).toBe(true);
      expect(
        agentPayloadSchema.safeParse(
          payloadComLocalizacao({ estado_nome: "a".repeat(121) }),
        ).success,
      ).toBe(false);
    });
  });

  describe("campos do negócio (FORM-14)", () => {
    it("aceita o payload atual sem os campos do negócio", () => {
      const result = agentPayloadSchema.safeParse(validPayload);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.empresa.descricao_negocio).toBeUndefined();
        expect(result.data.empresa.site).toBeUndefined();
        expect(result.data.empresa.cnpj).toBeUndefined();
      }
    });

    it("aceita e preserva descricao_negocio, site e cnpj", () => {
      const parsed = parseValido(
        payloadComLocalizacao({
          descricao_negocio: "Vendemos alimentos para supermercados",
          site: "https://empresa.com.br",
          cnpj: "12ABC34501DE35",
        }),
      );
      expect(parsed.empresa.descricao_negocio).toBe("Vendemos alimentos para supermercados");
      expect(parsed.empresa.site).toBe("https://empresa.com.br");
      expect(parsed.empresa.cnpj).toBe("12ABC34501DE35");
    });

    it("aceita descricao_negocio com 1500 caracteres e recusa 1501", () => {
      expect(
        agentPayloadSchema.safeParse(
          payloadComLocalizacao({ descricao_negocio: "a".repeat(1500) }),
        ).success,
      ).toBe(true);
      expect(
        agentPayloadSchema.safeParse(
          payloadComLocalizacao({ descricao_negocio: "a".repeat(1501) }),
        ).success,
      ).toBe(false);
    });

    it("aceita site com 300 caracteres e recusa 301", () => {
      expect(
        agentPayloadSchema.safeParse(payloadComLocalizacao({ site: "a".repeat(300) })).success,
      ).toBe(true);
      expect(
        agentPayloadSchema.safeParse(payloadComLocalizacao({ site: "a".repeat(301) })).success,
      ).toBe(false);
    });

    it("recusa cnpj fora do formato de 14 caracteres", () => {
      expect(
        agentPayloadSchema.safeParse(payloadComLocalizacao({ cnpj: "123" })).success,
      ).toBe(false);
      expect(
        agentPayloadSchema.safeParse(payloadComLocalizacao({ cnpj: "12abc34501de35" })).success,
      ).toBe(false);
    });

    it("aceita os três campos nulos", () => {
      const parsed = parseValido(
        payloadComLocalizacao({ descricao_negocio: null, site: null, cnpj: null }),
      );
      expect(parsed.empresa.descricao_negocio).toBeNull();
      expect(parsed.empresa.site).toBeNull();
      expect(parsed.empresa.cnpj).toBeNull();
    });
  });

  describe("perfil_negocio (PERF/T4)", () => {
    const PERFIL = {
      descricao_curta: "Distribuidora atacadista de alimentos e bebidas para o varejo.",
      modelo_negocio: "distribuicao_atacado",
      modelo_negocio_detalhe: "distribuição atacadista de alimentos",
      o_que_vende: ["alimentos", "bebidas"],
      publico: "B2B",
      clientes_alvo: "supermercados e mercearias",
      canais: ["venda direta"],
      palavras_chave_mercado: ["atacado alimentar"],
      tipos_concorrente: ["distribuidoras atacadistas"],
    };

    const PERFIL_NEGOCIO = {
      perfil: PERFIL,
      identidade: {
        status: "confirmada",
        confianca: 0.85,
        justificativa: "Site e CNPJ descrevem o mesmo negócio.",
        fontes_coerentes: ["site", "cnpj"],
        alertas: [],
      },
      cnpj: null,
      site: "https://empresa.com.br",
      editado_pelo_gerente: false,
      confirmado_em: "2026-12-08T12:00:00Z",
    };

    it("aceita payload atual sem perfil_negocio", () => {
      const result = agentPayloadSchema.safeParse(validPayload);
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.perfil_negocio).toBeUndefined();
    });

    it("aceita payload com perfil_negocio válido", () => {
      const result = agentPayloadSchema.safeParse({
        ...validPayload,
        perfil_negocio: PERFIL_NEGOCIO,
      });
      expect(result.success).toBe(true);
    });

    it("rejeita perfil_negocio com modelo_negocio inválido", () => {
      const result = agentPayloadSchema.safeParse({
        ...validPayload,
        perfil_negocio: {
          ...PERFIL_NEGOCIO,
          perfil: { ...PERFIL, modelo_negocio: "tecnologia" },
        },
      });
      expect(result.success).toBe(false);
    });
  });
});
