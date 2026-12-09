import { describe, it, expect } from "vitest";
import {
  SEGMENT_KEYWORDS,
  applyLlmVerdict,
  companyNameTokens,
  decideIdentity,
  normalizeForMatch,
  resolveDomainUse,
  scoreCandidate,
  statusCeiling,
  type IdentityCandidate,
  type IdentityContext,
} from "./identity";
import { identidadeEmpresaSchema } from "./types";

const ctxBase: IdentityContext = {
  nome: "Grupo Silva",
  segmento: "Varejo",
  cidade: "Ribeirão Preto",
  estado: "SP",
  dominioEmail: undefined,
  dominioUso: "ausente",
};

function candidate(overrides: Partial<IdentityCandidate> = {}): IdentityCandidate {
  return {
    url: "https://gruposilva.com.br",
    title: "",
    text: "",
    origem: "identidade",
    ...overrides,
  };
}

describe("normalizeForMatch", () => {
  it("remove acentos, caixa e pontuação", () => {
    expect(normalizeForMatch("  Ribeirão   Preto — Ltda. ")).toBe("ribeirao preto ltda");
    expect(normalizeForMatch("SÃO PAULO/SP")).toBe("sao paulo sp");
  });
});

describe("companyNameTokens", () => {
  it("descarta stopwords e tokens curtos", () => {
    expect(companyNameTokens("Grupo Silva LTDA")).toEqual(["grupo", "silva"]);
    expect(companyNameTokens("A E de S")).toEqual([]);
  });
});

describe("SEGMENT_KEYWORDS", () => {
  it("cobre os segmentos do perfil sem Outro", () => {
    expect(Object.keys(SEGMENT_KEYWORDS).sort()).toEqual(
      ["Agronegócio", "Educação", "Finanças/Fintech", "Governo", "Indústria", "Serviços", "Saúde", "Varejo"].sort(),
    );
    expect(SEGMENT_KEYWORDS).not.toHaveProperty("Outro");
  });
});

describe("scoreCandidate", () => {
  it('não confirma "Grupo Silva" quando apenas o nome coincide', () => {
    const cand = candidate({
      title: "Grupo Silva Tecnologia | Software e Data Analytics",
      text: "Consultoria de software e BI em Curitiba, PR",
      url: "https://silvatech.com.br",
    });

    const score = scoreCandidate(cand, ctxBase);
    expect(score.pontuacao).toBe(0.4);
    expect(score.nomeCompleto).toBe(true);
    expect(statusCeiling(score)).toBe("nao_encontrada");

    const id = decideIdentity([cand], ctxBase);
    expect(id.status).toBe("nao_encontrada");
    expect(id.site).toBeUndefined();
    expect(identidadeEmpresaSchema.parse(id)).toEqual(id);
  });

  it("confirma quando nome, segmento e cidade coincidem", () => {
    const cand = candidate({
      title: "Grupo Silva Supermercados — lojas em Ribeirão Preto",
      text: "Rede de supermercados no interior de SP",
    });

    const score = scoreCandidate(cand, ctxBase);
    expect(score.pontuacao).toBe(0.85);
    expect(score.sinais).toEqual(["nome", "segmento", "cidade"]);
    expect(statusCeiling(score)).toBe("confirmada");

    const id = decideIdentity([cand], ctxBase);
    expect(id.status).toBe("confirmada");
    expect(id.site).toBe("https://gruposilva.com.br");
    expect(id.descricao).toContain("Grupo Silva");
    expect(identidadeEmpresaSchema.parse(id)).toEqual(id);
  });

  it("classifica como provável nome + segmento sem localização", () => {
    const ctx: IdentityContext = { ...ctxBase, cidade: null, estado: null };
    const cand = candidate({ title: "Grupo Silva", text: "Empresa forte no varejo" });

    const score = scoreCandidate(cand, ctx);
    expect(score.pontuacao).toBe(0.65);
    expect(statusCeiling(score)).toBe("provavel");
  });

  it("pontua nome parcial sem elevar para provável", () => {
    const score = scoreCandidate(candidate({ title: "Silva Supermercados" }), ctxBase);

    expect(score.sinais).toContain("nome_parcial");
    expect(score.pontuacao).toBe(0.2);
    expect(score.nomeCompleto).toBe(false);
    expect(statusCeiling(score)).toBe("nao_encontrada");
  });

  it("detecta estado pela sigla isolada em maiúsculas", () => {
    const ctx: IdentityContext = { ...ctxBase, cidade: null, segmento: null };

    const comSp = scoreCandidate(candidate({ title: "Grupo Silva — filial SP" }), ctx);
    expect(comSp.sinais).toContain("estado");
    expect(comSp.pontuacao).toBe(0.5);

    const semSp = scoreCandidate(candidate({ title: "Grupo Silva Spa" }), ctx);
    expect(semSp.sinais).not.toContain("estado");
    expect(semSp.pontuacao).toBe(0.4);
  });

  it("só soma o peso de domínio com nome completo e uso confirmado", () => {
    const ctxConfirmado: IdentityContext = {
      ...ctxBase,
      segmento: null,
      cidade: null,
      estado: null,
      dominioEmail: "gruposilva.com.br",
      dominioUso: "confirmou",
    };
    const ctxDivergente: IdentityContext = { ...ctxConfirmado, dominioUso: "ignorado_divergente" };

    const completo = candidate({ title: "Grupo Silva", url: "https://www.gruposilva.com.br" });
    const confirmado = scoreCandidate(completo, ctxConfirmado);
    const divergente = scoreCandidate(completo, ctxDivergente);
    expect(confirmado.sinais).toContain("dominio_email");
    expect(confirmado.pontuacao - divergente.pontuacao).toBeCloseTo(0.15, 10);

    const parcial = candidate({ title: "Silva", url: "https://www.gruposilva.com.br" });
    const parcialConfirmado = scoreCandidate(parcial, ctxConfirmado);
    const parcialDivergente = scoreCandidate(parcial, ctxDivergente);
    expect(parcialConfirmado.sinais).not.toContain("dominio_email");
    expect(parcialConfirmado.pontuacao).toBe(parcialDivergente.pontuacao);
  });

  it("ignora segmento Outro ou nulo", () => {
    const cand = candidate({ title: "Empresa de varejo" });
    const outro = scoreCandidate(cand, {
      ...ctxBase,
      nome: null,
      segmento: "Outro",
      cidade: null,
      estado: null,
    });
    const nulo = scoreCandidate(cand, {
      ...ctxBase,
      nome: null,
      segmento: null,
      cidade: null,
      estado: null,
    });

    expect(outro.sinais).not.toContain("segmento");
    expect(outro.pontuacao).toBe(0);
    expect(nulo.sinais).not.toContain("segmento");
    expect(nulo.pontuacao).toBe(0);
  });
});

describe("estado fora do Brasil (LOC-25)", () => {
  const ctxAR: IdentityContext = {
    ...ctxBase,
    cidade: null,
    segmento: null,
    estado: "B",
    estadoNome: "Buenos Aires",
    pais: "AR",
  };

  const ctxUS: IdentityContext = {
    ...ctxBase,
    cidade: null,
    segmento: null,
    estado: "CA",
    estadoNome: null,
    pais: "US",
  };

  it("marca o sinal estado pelo nome da subdivisão", () => {
    const score = scoreCandidate(
      candidate({ title: "Distribuidora del Plata", text: "empresa en buenos aires" }),
      ctxAR,
    );

    expect(score.sinais).toContain("estado");
  });

  it("marca o sinal estado pelo código como palavra isolada em maiúsculas", () => {
    const com = scoreCandidate(
      candidate({ title: "Acme", text: "Offices in San Diego, CA" }),
      ctxUS,
    );
    expect(com.sinais).toContain("estado");

    const sem = scoreCandidate(candidate({ title: "Acme", text: "ca. 1990" }), ctxUS);
    expect(sem.sinais).not.toContain("estado");
  });

  it("mantém o findEstado para leads do Brasil", () => {
    const ctxBR: IdentityContext = {
      ...ctxBase,
      cidade: null,
      segmento: null,
      estadoNome: "São Paulo",
      pais: "BR",
    };

    expect(scoreCandidate(candidate({ title: "Grupo Silva — filial SP" }), ctxBR).sinais).toContain(
      "estado",
    );
    expect(scoreCandidate(candidate({ title: "Grupo Silva — filial SP" }), ctxBase).sinais).toContain(
      "estado",
    );
  });
});

describe("resolveDomainUse", () => {
  it("resolve ausente, genérico, sem resultado, divergente e confirmado", () => {
    const comNome = candidate({ title: "Grupo Silva", url: "https://gruposilva.com.br" });
    const semNome = candidate({ title: "Outra Empresa", url: "https://outra.com" });

    expect(resolveDomainUse(undefined, [], "Grupo Silva")).toBe("ausente");
    expect(resolveDomainUse(null, [], "Grupo Silva")).toBe("ignorado_generico");
    expect(resolveDomainUse("gmail.com", [comNome], "Grupo Silva")).toBe("ignorado_generico");
    expect(resolveDomainUse("gruposilva.com.br", [], "Grupo Silva")).toBe("sem_resultado");
    expect(resolveDomainUse("gruposilva.com.br", [semNome], "Grupo Silva")).toBe("ignorado_divergente");
    expect(resolveDomainUse("gruposilva.com.br", [comNome], "Grupo Silva")).toBe("confirmou");
    expect(resolveDomainUse("gruposilva.com.br", [comNome], null)).toBe("ignorado_divergente");
  });
});

describe("decideIdentity", () => {
  it("trata nome ausente como não encontrada", () => {
    const id = decideIdentity([candidate({ title: "Qualquer Varejo" })], { ...ctxBase, nome: null });

    expect(id.status).toBe("nao_encontrada");
    expect(id.nome_pesquisado).toBe("");
    expect(identidadeEmpresaSchema.parse(id)).toEqual(id);
  });

  it("desempata por origem domínio e deduplica fontes", () => {
    const identidade = candidate({ url: "https://x.com", title: "Grupo Silva Varejo" });
    const dominio = candidate({ url: "https://x.com", title: "Grupo Silva Varejo", origem: "dominio" });
    const parcial = candidate({ url: "https://y.com", title: "Silva Varejo" });

    const id = decideIdentity([identidade, dominio, parcial], ctxBase);
    expect(id.status).toBe("provavel");
    expect(id.site).toBe("https://x.com");
    expect(id.fontes).toEqual(["https://x.com"]);
    expect(identidadeEmpresaSchema.parse(id)).toEqual(id);
  });

  it("devolve não encontrada sem candidatos", () => {
    const id = decideIdentity([], ctxBase);

    expect(id.status).toBe("nao_encontrada");
    expect(id.pontuacao).toBe(0);
    expect(id.sinais).toEqual([]);
    expect(id.fontes).toEqual([]);
    expect(identidadeEmpresaSchema.parse(id)).toEqual(id);
  });
});

describe("applyLlmVerdict", () => {
  it("aplica o veredito da LLM sem promover", () => {
    const confirmed = decideIdentity(
      [
        candidate({
          title: "Grupo Silva Supermercados — lojas em Ribeirão Preto",
          text: "Rede de supermercados no interior de SP",
        }),
      ],
      ctxBase,
    );
    expect(confirmed.status).toBe("confirmada");

    const nao = applyLlmVerdict(confirmed, "nao");
    expect(nao.status).toBe("nao_encontrada");
    expect(nao.site).toBeUndefined();
    expect(nao.descricao).toBeUndefined();
    expect(nao.verificacao_llm).toBe("nao");
    expect(identidadeEmpresaSchema.parse(nao)).toEqual(nao);

    const incerto = applyLlmVerdict(confirmed, "incerto");
    expect(incerto.status).toBe("provavel");
    expect(incerto.verificacao_llm).toBe("incerto");

    const missing = decideIdentity([candidate({ title: "Outra Empresa", url: "https://outra.com" })], ctxBase);
    expect(missing.status).toBe("nao_encontrada");

    const sim = applyLlmVerdict(missing, "sim");
    expect(sim.status).toBe("nao_encontrada");
    expect(sim.verificacao_llm).toBe("sim");

    const provavel = decideIdentity(
      [candidate({ title: "Grupo Silva Varejo", url: "https://gruposilva.com.br" })],
      ctxBase,
    );
    expect(provavel.status).toBe("provavel");

    const simProvavel = applyLlmVerdict(provavel, "sim");
    expect(simProvavel.status).toBe("provavel");
    expect(simProvavel.verificacao_llm).toBe("sim");

    expect(confirmed.status).toBe("confirmada");
  });
});
