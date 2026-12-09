import { describe, it, expect } from "vitest";
import { screenerSubmissionSchema, agentPayloadSchema } from "./screener";
import { buildAgentPayload } from "@/lib/screener/agent-payload";
import { SCREENER_CONTRACT } from "@/lib/screener/contract";
import { computeScores } from "@/lib/screener/scoring";

const DIMS = SCREENER_CONTRACT.dimensoes;

const VALID_DESCRIPTION =
  "Vendemos software de gestão de dados para indústrias do interior de SP.";
const VALID_SITE = "https://www.empresa.com.br";
const VALID_CNPJ = "11222333000181";

function validSubmission() {
  return {
    name: "João Silva",
    role: "CTO",
    email: "joao@corp.com",
    consent: true as const,
    consentText: "Autorizo o uso dos dados.",
    context: {},
    profile: {
      perfil_01: "Indústria",
      perfil_02: "51 a 200",
      perfil_03: "R$ 5 a 50 milhões",
    },
    answers: DIMS.map((d) => ({ dimensionId: d.id, nivel: 3 })),
    commercialAnswer: "Até R$ 50 mil",
    businessDescription: VALID_DESCRIPTION,
    companySite: VALID_SITE,
    cnpj: VALID_CNPJ,
  };
}

describe("screenerSubmissionSchema", () => {
  it("aceita payload válido", () => {
    const result = screenerSubmissionSchema.safeParse(validSubmission());
    expect(result.success).toBe(true);
  });

  it("aceita payload sem role (cargo vem do lead)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      role: undefined,
    });
    expect(result.success).toBe(true);
  });

  it("aceita leadId como uuid", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      leadId: "c0b1f2e3-4a5b-6c7d-8e9f-0a1b2c3d4e5f",
    });
    expect(result.success).toBe(true);
  });

  it("rejeita leadId que não é uuid", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      leadId: "nao-uuid",
    });
    expect(result.success).toBe(false);
  });

  it("rejeita nome muito curto", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      name: "A",
    });
    expect(result.success).toBe(false);
  });

  it("rejeita cargo muito curto quando fornecido", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      role: "A",
    });
    expect(result.success).toBe(false);
  });

  it("rejeita email inválido", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      email: "nao-e-email",
    });
    expect(result.success).toBe(false);
  });

  it("rejeita consent=false", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      consent: false,
    });
    expect(result.success).toBe(false);
  });

  it("rejeita menos de 10 respostas", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      answers: DIMS.slice(0, 9).map((d) => ({ dimensionId: d.id, nivel: 3 })),
    });
    expect(result.success).toBe(false);
  });

  it("rejeita nivel fora de 1–5", () => {
    const answers = DIMS.map((d) => ({ dimensionId: d.id, nivel: 3 }));
    answers[0] = { dimensionId: "d01", nivel: 0 };
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      answers,
    });
    expect(result.success).toBe(false);
  });

  it("aceita payload sem company", () => {
    const submission = validSubmission();
    const result = screenerSubmissionSchema.safeParse({
      name: submission.name,
      role: submission.role,
      email: submission.email,
      consent: submission.consent,
      consentText: submission.consentText,
      context: submission.context,
      profile: submission.profile,
      answers: submission.answers,
      commercialAnswer: submission.commercialAnswer,
      businessDescription: submission.businessDescription,
      companySite: submission.companySite,
      cnpj: submission.cnpj,
    });
    expect(result.success).toBe(true);
  });

  it("aceita payload com honeypot vazio", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      website: "",
    });
    expect(result.success).toBe(true);
  });

  it("normaliza email para lowercase via transformação no service (schema não transforma)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      email: "JOAO@CORP.COM",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("JOAO@CORP.COM");
    }
  });
});

describe("screenerSubmissionSchema — campos do negócio", () => {
  function errorsOf(input: Record<string, unknown>): Record<string, string[]> {
    const result = screenerSubmissionSchema.safeParse(input);
    if (result.success) return {};
    return result.error.flatten().fieldErrors as Record<string, string[]>;
  }

  it("bloqueia frase com 29 caracteres e aceita 30 (FORM-02)", () => {
    const short = errorsOf({
      ...validSubmission(),
      businessDescription: "a".repeat(29),
    });
    expect(short.businessDescription).toEqual(["Descreva em pelo menos 30 caracteres"]);

    const exact = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      businessDescription: "a".repeat(30),
    });
    expect(exact.success).toBe(true);
  });

  it("aceita 1500 caracteres e rejeita 1501 (FORM-03)", () => {
    const exact = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      businessDescription: "a".repeat(1500),
    });
    expect(exact.success).toBe(true);

    const over = errorsOf({
      ...validSubmission(),
      businessDescription: "a".repeat(1501),
    });
    expect(over.businessDescription).toEqual(["Use no máximo 1500 caracteres"]);
  });

  it("exige businessDescription", () => {
    const submission = validSubmission();
    const errors = errorsOf({ ...submission, businessDescription: undefined });
    expect(errors.businessDescription?.length).toBeGreaterThan(0);
  });

  it("rejeita frase de 30 caracteres que são todos <>, porque a sanitização a esvazia", () => {
    const errors = errorsOf({
      ...validSubmission(),
      businessDescription: "<".repeat(30),
    });
    expect(errors.businessDescription).toEqual(["Descreva em pelo menos 30 caracteres"]);
  });

  it("rejeita 29 caracteres válidos + 1 <> (limite após sanitizar)", () => {
    const errors = errorsOf({
      ...validSubmission(),
      businessDescription: `${"a".repeat(29)}>`,
    });
    expect(errors.businessDescription).toEqual(["Descreva em pelo menos 30 caracteres"]);
  });

  it("aceita exatamente 30 caracteres válidos", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      businessDescription: "a".repeat(30),
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.businessDescription).toBe("a".repeat(30));
  });

  it("valida o teto de 1500 depois de sanitizar", () => {
    const ok = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      businessDescription: `${"a".repeat(1500)}<>`,
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.businessDescription).toHaveLength(1500);

    const over = errorsOf({
      ...validSubmission(),
      businessDescription: "a".repeat(1501),
    });
    expect(over.businessDescription).toEqual(["Use no máximo 1500 caracteres"]);
  });

  it("sanitiza <> da frase antes de devolver (FORM-17)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      businessDescription: "<b>Vendemos</b> software de gestão de dados para indústrias.",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.businessDescription).not.toMatch(/[<>]/);
    expect(result.data.businessDescription).toBe(
      "bVendemos/b software de gestão de dados para indústrias.",
    );
  });

  it("normaliza companySite sem esquema para https (FORM-04, FORM-17)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      companySite: "empresa.com.br",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.companySite).toBe("https://empresa.com.br");
  });

  it("normaliza companySite com esquema, maiúsculas e barra final (FORM-17)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      companySite: "  HTTPS://WWW.Empresa.com.br/  ",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.companySite).toBe("https://www.empresa.com.br");
  });

  it("rejeita site inválido com a mensagem do formulário (FORM-04)", () => {
    for (const companySite of ["localhost", "http://192.168.0.1", "intranet", ""]) {
      const errors = errorsOf({ ...validSubmission(), companySite });
      expect(errors.companySite?.length).toBeGreaterThan(0);
    }
    const errors = errorsOf({ ...validSubmission(), companySite: "localhost" });
    expect(errors.companySite).toContain(
      "Informe um site válido (ex.: www.suaempresa.com.br)",
    );
  });

  it("exige companySite", () => {
    expect(
      errorsOf({ ...validSubmission(), companySite: undefined }).companySite?.length,
    ).toBeGreaterThan(0);
  });

  it("normaliza CNPJ com máscara para 14 caracteres (FORM-17)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      cnpj: "11.222.333/0001-81",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.cnpj).toBe("11222333000181");
  });

  it("aceita CNPJ alfanumérico", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      cnpj: "12.ABC.345/01DE-35",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.cnpj).toBe("12ABC34501DE35");
  });

  it("rejeita CNPJ com DV errado em issues.cnpj (FORM-10)", () => {
    const errors = errorsOf({ ...validSubmission(), cnpj: "11222333000182" });
    expect(errors.cnpj).toEqual(["Informe um CNPJ válido"]);
  });

  it("deixa cnpj undefined quando ausente ou vazio (FORM-06)", () => {
    const absent = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      cnpj: undefined,
    });
    expect(absent.success).toBe(true);
    if (absent.success) expect(absent.data.cnpj).toBeUndefined();

    const empty = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      cnpj: "",
    });
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.cnpj).toBeUndefined();
  });

  it("rejeita chave desconhecida (strict)", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      site: "https://x.com.br",
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    const unknown = result.error.issues.filter(
      (issue) => issue.code === "unrecognized_keys",
    );
    expect(unknown).toHaveLength(1);
  });

  it("mantém website como honeypot aceito", () => {
    const result = screenerSubmissionSchema.safeParse({
      ...validSubmission(),
      website: "",
    });
    expect(result.success).toBe(true);
  });
});

describe("agentPayloadSchema", () => {
  it("valida payload gerado pelo buildAgentPayload", () => {
    const dimensionAnswers = DIMS.map((d) => ({ dimensionId: d.id, nivel: 3 }));
    const result = computeScores(SCREENER_CONTRACT, dimensionAnswers, {}, "CTO");
    const payload = buildAgentPayload({
      contract: SCREENER_CONTRACT,
      respondent: { name: "João", role: "CTO" },
      company: { name: "Corp", size: "51 a 200" },
      profileAnswers: {
        perfil_01: "Indústria",
        perfil_02: "51 a 200",
        perfil_03: "R$ 5 a 50 milhões",
      },
      contextAnswers: {},
      dimensionAnswers,
      commercialAnswer: "Até R$ 50 mil",
      result,
      consent: { accepted: true, text: "ok", acceptedAt: "2026-08-23T12:00:00Z" },
    });

    const validated = agentPayloadSchema.safeParse(payload);
    expect(validated.success).toBe(true);
  });
});
