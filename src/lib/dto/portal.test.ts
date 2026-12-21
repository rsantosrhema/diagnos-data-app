import { describe, it, expect } from "vitest";
import {
  portalDTOSchema,
  managerPortalDTOSchema,
  stripPii,
} from "./portal";

const STAGE = {
  rotulo: "Estruturado",
  cor: "#4A2C7D",
  range: { min: 2.6, max: 3.4 },
  descricaoExecutiva: "Base técnica existe.",
  caracteristicas: ["Data warehouse em operação."],
  sinaisRisco: ["Governança não pauta decisões."],
  comoSubir: ["Formalize políticas de dados."],
};

const FULL_DTO = {
  lead: { id: "lead-1", name: "João", company: "Corp" },
  score: { valor: 2.9, faixa: "Estruturado", descricao: "Base técnica existe." },
  dimensions: [
    {
      id: "dim_governanca",
      name: "Governança e Responsabilidade",
      nivel: 3,
      peso: 12,
      pesoPadrao: 12,
      areaDmbok: "Data Governance",
      score: 36,
      pergunta: "Como a área de negócio participa da definição de políticas de dados?",
      resposta: "Ritos formais aplicados nas decisões críticas.",
    },
  ],
  risk: { id: "dim_qualidade", name: "Qualidade de Dados", nivel: 2 },
  imbalance: false,
  stage: STAGE,
  analysisStatus: "analisado" as const,
  analysis: {
    resumo: "Resumo executivo.",
    dores: [
      {
        dimensao_id: "dim_qualidade",
        dimensao: "Qualidade de Dados",
        dor: "Dados críticos divergentes entre áreas.",
        evidencia_mercado: true,
        confianca: 0.88,
        nivel_atual: 2,
        impacto_negocio: "Decisões sobre números errados.",
        recomendacao_curta: "Definir dono e métrica de qualidade.",
      },
    ],
    contexto_concorrentes: [
      {
        nome: "Concorrente A",
        contexto: "Líder do setor em BI.",
        url: "https://concorrentea.com.br",
        diferencial: "Equipe dedicada de governança.",
      },
    ],
    posicionamento_setor: "Setor prioriza plataformas por área.",
    oportunidade_principal: "Unificar fontes em um warehouse.",
  },
  insights: {
    bullets: [
      {
        texto: "Formalize donos de dados críticos.",
        prioridade: "alta" as const,
        titulo: "Governança mínima viável",
        dimensao_ids: ["dim_qualidade"],
        proximo_passo: "Nomear donos e definir métricas em 30 dias.",
      },
    ],
  },
  sources: [
    { url: "https://exemplo.com/fonte" },
    { url: "https://exemplo.com/outra", titulo: "Relatório setorial" },
  ],
  commercialAnswer: "Prioridade alta para este semestre.",
};

describe("portalDTOSchema", () => {
  it("valida o DTO completo com campos enriquecidos (PORTAL-10)", () => {
    const result = portalDTOSchema.safeParse(FULL_DTO);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.score.faixa).toBe("Estruturado");
      expect(result.data.analysis?.dores[0]?.nivel_atual).toBe(2);
      expect(result.data.insights?.bullets[0]?.dimensao_ids).toEqual([
        "dim_qualidade",
      ]);
      expect(result.data.sources[1]?.titulo).toBe("Relatório setorial");
    }
  });

  it("valida análise antiga sem os campos enriquecidos (PORTAL-12)", () => {
    const legacyDto = {
      ...FULL_DTO,
      analysis: {
        resumo: "Resumo executivo.",
        dores: [
          {
            dimensao_id: "dim_qualidade",
            dimensao: "Qualidade de Dados",
            dor: "Dados críticos divergentes.",
            evidencia_mercado: false,
            confianca: 0.5,
          },
        ],
        contexto_concorrentes: [{ nome: "Concorrente A", contexto: "BI simples." }],
      },
      insights: { bullets: [{ texto: "Bullet antigo sem título.", prioridade: "baixa" }] },
    };
    const result = portalDTOSchema.safeParse(legacyDto);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.analysis?.dores[0]?.nivel_atual).toBeUndefined();
      expect(result.data.insights?.bullets[0]?.titulo).toBeUndefined();
    }
  });

  it("valida analysis/insights ausentes quando status não é analisado (PORTAL-02)", () => {
    const pending = {
      ...FULL_DTO,
      analysisStatus: "processando" as const,
      analysis: undefined,
      insights: undefined,
      sources: [],
    };
    const result = portalDTOSchema.safeParse(pending);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.analysis).toBeUndefined();
      expect(result.data.insights).toBeUndefined();
    }
  });

  it("rejeita chaves desconhecidas (strict)", () => {
    const bad = { ...FULL_DTO, extra: true };
    expect(portalDTOSchema.safeParse(bad).success).toBe(false);
  });

  it("rejeita analysisStatus fora da união (PORTAL-02)", () => {
    const bad = { ...FULL_DTO, analysisStatus: "cancelado" };
    expect(portalDTOSchema.safeParse(bad).success).toBe(false);
  });

  it("aceita lead com pais e sem pais (PAIS-31)", () => {
    const comPais = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, city: "Toronto", state: null, pais: "CA" },
    };
    const parsed = portalDTOSchema.safeParse(comPais);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.lead.pais).toBe("CA");

    expect(portalDTOSchema.safeParse(FULL_DTO).success).toBe(true);
  });

  it("rejeita chave nova não prevista no lead", () => {
    const comEmail = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, email: "ana@corp.com" },
    };
    expect(portalDTOSchema.safeParse(comEmail).success).toBe(false);
  });

  it("preserva city e state do lead quando presentes (LOC-15)", () => {
    const located = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, city: "São Paulo", state: "SP" },
    };
    const result = portalDTOSchema.safeParse(located);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.lead.city).toBe("São Paulo");
      expect(result.data.lead.state).toBe("SP");
    }
  });

  it("valida DTO antigo sem city/state e deixa ambos undefined (LOC-15)", () => {
    const result = portalDTOSchema.safeParse(FULL_DTO);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.lead.city).toBeUndefined();
      expect(result.data.lead.state).toBeUndefined();
    }
  });

  it("valida city e state nulos (LOC-15)", () => {
    const located = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, city: null, state: null },
    };
    const result = portalDTOSchema.safeParse(located);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.lead.city).toBeNull();
      expect(result.data.lead.state).toBeNull();
    }
  });

  it("rejeita chave desconhecida dentro do lead (strict, LOC-18)", () => {
    const bad = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, email: "joao@corp.com" },
    };
    expect(portalDTOSchema.safeParse(bad).success).toBe(false);
  });

  it("rejeita city que não é string (LOC-18)", () => {
    const bad = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, city: 123 },
    };
    expect(portalDTOSchema.safeParse(bad).success).toBe(false);
  });

  it("expõe pesoPadrao e areaDmbok por dimensão (MET-27)", () => {
    const result = portalDTOSchema.safeParse(FULL_DTO);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.dimensions[0]?.pesoPadrao).toBe(12);
      expect(result.data.dimensions[0]?.areaDmbok).toBe("Data Governance");
    }
  });

  it("rejeita dimensão sem pesoPadrao ou sem areaDmbok (MET-27)", () => {
    const withoutPesoPadrao: Record<string, unknown> = { ...FULL_DTO.dimensions[0] };
    delete withoutPesoPadrao.pesoPadrao;
    const withoutArea: Record<string, unknown> = { ...FULL_DTO.dimensions[0] };
    delete withoutArea.areaDmbok;

    expect(
      portalDTOSchema.safeParse({ ...FULL_DTO, dimensions: [withoutPesoPadrao] }).success,
    ).toBe(false);
    expect(
      portalDTOSchema.safeParse({ ...FULL_DTO, dimensions: [withoutArea] }).success,
    ).toBe(false);
  });
});

describe("managerPortalDTOSchema", () => {
  it("valida o DTO gerencial com email e estado de link", () => {
    const manager = {
      ...FULL_DTO,
      email: "joao@corp.com",
      phone: "11999999999",
      share: { active: true, url: "/r/tok123", expiresAt: "2027-01-01T00:00:00Z" },
      analytics: { leadId: "lead-1", dashboardUrl: null },
    };
    const result = managerPortalDTOSchema.safeParse(manager);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("joao@corp.com");
      expect(result.data.share.active).toBe(true);
      expect(result.data.share.url).toBe("/r/tok123");
      expect(result.data.analytics).toEqual({ leadId: "lead-1", dashboardUrl: null });
    }
  });

  it("exige phone no DTO gerencial (F-06)", () => {
    const manager = {
      ...FULL_DTO,
      email: "joao@corp.com",
      share: { active: false, url: null, expiresAt: null },
      analytics: { leadId: "lead-1", dashboardUrl: null },
    };

    const result = managerPortalDTOSchema.safeParse(manager);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "phone")).toBe(true);
    }
  });

  it("valida share sem link ativo (url/expiresAt nulos)", () => {
    const manager = {
      ...FULL_DTO,
      email: "joao@corp.com",
      phone: "11999999999",
      share: { active: false, url: null, expiresAt: null },
      analytics: { leadId: "lead-1", dashboardUrl: null },
    };
    const result = managerPortalDTOSchema.safeParse(manager);
    expect(result.success).toBe(true);
  });

  it("herda city e state do lead no DTO gerencial (LOC-15)", () => {
    const manager = {
      ...FULL_DTO,
      lead: { ...FULL_DTO.lead, city: "São Paulo", state: "SP" },
      email: "joao@corp.com",
      phone: "11999999999",
      share: { active: true, url: "/r/tok123", expiresAt: null },
      analytics: { leadId: "lead-1", dashboardUrl: null },
    };
    const result = managerPortalDTOSchema.safeParse(manager);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.lead.city).toBe("São Paulo");
      expect(result.data.lead.state).toBe("SP");
      expect(result.data.email).toBe("joao@corp.com");
    }
  });

  it("valida analytics com leadId e dashboardUrl configurada", () => {
    const manager = {
      ...FULL_DTO,
      email: "joao@corp.com",
      phone: "11999999999",
      share: { active: false, url: null, expiresAt: null },
      analytics: {
        leadId: "lead-1",
        dashboardUrl: "https://analytics.rhemadata.com/dashboard",
      },
    };
    const result = managerPortalDTOSchema.safeParse(manager);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.analytics).toEqual({
        leadId: "lead-1",
        dashboardUrl: "https://analytics.rhemadata.com/dashboard",
      });
    }
  });

  it("exige analytics no DTO gerencial", () => {
    const manager = {
      ...FULL_DTO,
      email: "joao@corp.com",
      phone: "11999999999",
      share: { active: false, url: null, expiresAt: null },
    };
    const result = managerPortalDTOSchema.safeParse(manager);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "analytics")).toBe(true);
    }
  });

  it("rejeita chave fora da allowlist em analytics", () => {
    const manager = {
      ...FULL_DTO,
      email: "joao@corp.com",
      phone: "11999999999",
      share: { active: false, url: null, expiresAt: null },
      analytics: {
        leadId: "lead-1",
        dashboardUrl: null,
        email: "joao@corp.com",
      },
    };
    const result = managerPortalDTOSchema.safeParse(manager);
    expect(result.success).toBe(false);
  });
});

describe("stripPii", () => {
  it("remove email e phone do payload", () => {
    const input = {
      ...FULL_DTO,
      email: "joao@corp.com",
      phone: "11999999999",
    };
    const stripped = stripPii(input);
    expect("email" in stripped).toBe(false);
    expect("phone" in stripped).toBe(false);
    expect(stripped.lead.name).toBe("João");
  });

  it("mantém objetos sem email/phone intactos", () => {
    const stripped = stripPii(FULL_DTO);
    expect(stripped).toEqual(FULL_DTO);
  });
});
