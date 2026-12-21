import { describe, expect, it } from "vitest";
import { DIMENSION_IDS } from "../screener/contract";
import {
  ANALYTICS_EVENTS,
  sanitizeEventData,
  type AnalyticsEventName,
} from "./events";

const EVENT_NAMES: AnalyticsEventName[] = [
  "landing_cta_click",
  "lead_form_started",
  "lead_form_error",
  "wizard_step_viewed",
  "wizard_step_completed",
  "wizard_draft_resumed",
  "wizard_submit_error",
  "lead_created",
  "screener_submitted",
  "report_generated",
  "report_email_sent",
  "report_opened",
];

const VALID_DATA: Record<AnalyticsEventName, Record<string, string | number>> = {
  landing_cta_click: {},
  lead_form_started: {},
  lead_form_error: { status: 400 },
  wizard_step_viewed: { step: "d01", index: 0 },
  wizard_step_completed: { step: "commercial", index: 11, durationMs: 1500 },
  wizard_draft_resumed: { index: 3 },
  wizard_submit_error: { status: 500 },
  lead_created: { pais: "BR" },
  screener_submitted: { faixa: "Emergente" },
  report_generated: {},
  report_email_sent: {},
  report_opened: {},
};

const PII_FIELDS = {
  name: "Ana Souza",
  email: "ana@empresa.com",
  phone: "+55 11 99999-0000",
  company: "Empresa SA",
  site: "https://empresa.com",
  cnpj: "12.345.678/0001-99",
  businessDescription: "Vendemos software para industrias",
  answers: ["d01=4", "d02=3"],
};

describe("ANALYTICS_EVENTS", () => {
  it("contém exatamente os 12 eventos do design", () => {
    expect(Object.keys(ANALYTICS_EVENTS).sort()).toEqual([...EVENT_NAMES].sort());
  });

  it("todo schema aceita os dados permitidos e é strict rejeitando chave extra", () => {
    for (const name of EVENT_NAMES) {
      const schema = ANALYTICS_EVENTS[name];
      expect(schema.safeParse(VALID_DATA[name]).success).toBe(true);
      expect(
        schema.safeParse({ ...VALID_DATA[name], campoExtra: "x" }).success,
      ).toBe(false);
    }
  });

  it("todo schema rejeita campo obrigatório ausente", () => {
    for (const name of EVENT_NAMES) {
      const keys = Object.keys(VALID_DATA[name]);
      if (keys.length === 0) continue;
      const incomplete: Record<string, string | number> = { ...VALID_DATA[name] };
      delete incomplete[keys[0]];
      expect(ANALYTICS_EVENTS[name].safeParse(incomplete).success).toBe(false);
    }
  });
});

describe("sanitizeEventData", () => {
  it("descarta dados pessoais em todos os eventos", () => {
    for (const name of EVENT_NAMES) {
      const result = sanitizeEventData(name, {
        ...VALID_DATA[name],
        ...PII_FIELDS,
      });
      expect(result).toEqual(VALID_DATA[name]);
    }
  });

  it("devolve undefined para evento desconhecido", () => {
    expect(
      sanitizeEventData("evento_desconhecido", { pais: "BR", email: "a@b.com" }),
    ).toBeUndefined();
  });

  it("aceita step info, commercial, consent e todos os DIMENSION_IDS", () => {
    for (const step of ["info", "commercial", "consent", ...DIMENSION_IDS]) {
      expect(
        sanitizeEventData("wizard_step_viewed", { step, index: 0 }),
      ).toEqual({ step, index: 0 });
    }
  });

  it("descarta step fora da allowlist", () => {
    for (const step of ["perfil", "d11", "comercial", "info ", ""]) {
      expect(
        sanitizeEventData("wizard_step_viewed", { step, index: 0 }),
      ).toBeUndefined();
    }
  });

  it("descarta index fora de 0..12", () => {
    expect(
      sanitizeEventData("wizard_step_viewed", { step: "info", index: -1 }),
    ).toBeUndefined();
    expect(
      sanitizeEventData("wizard_step_viewed", { step: "info", index: 13 }),
    ).toBeUndefined();
    expect(
      sanitizeEventData("wizard_draft_resumed", { index: 12 }),
    ).toEqual({ index: 12 });
  });

  it("lead_form_error aceita apenas status 400 ou 409", () => {
    expect(sanitizeEventData("lead_form_error", { status: 400 })).toEqual({
      status: 400,
    });
    expect(sanitizeEventData("lead_form_error", { status: 409 })).toEqual({
      status: 409,
    });
    expect(sanitizeEventData("lead_form_error", { status: 500 })).toBeUndefined();
  });

  it("wizard_step_completed exige durationMs inteiro e não negativo", () => {
    expect(
      sanitizeEventData("wizard_step_completed", {
        step: "d10",
        index: 12,
        durationMs: 0,
      }),
    ).toEqual({ step: "d10", index: 12, durationMs: 0 });
    expect(
      sanitizeEventData("wizard_step_completed", {
        step: "d10",
        index: 12,
        durationMs: -1,
      }),
    ).toBeUndefined();
    expect(
      sanitizeEventData("wizard_step_completed", {
        step: "d10",
        index: 12,
        durationMs: 10.5,
      }),
    ).toBeUndefined();
  });

  it("rejeita status não numérico em wizard_submit_error", () => {
    expect(
      sanitizeEventData("wizard_submit_error", { status: "500" }),
    ).toBeUndefined();
    expect(sanitizeEventData("wizard_submit_error", { status: 503 })).toEqual({
      status: 503,
    });
  });

  it("rejeita pais e faixa vazios", () => {
    expect(sanitizeEventData("lead_created", { pais: "" })).toBeUndefined();
    expect(sanitizeEventData("screener_submitted", { faixa: "" })).toBeUndefined();
  });

  it("descarta chaves extras em evento sem dados e devolve objeto vazio", () => {
    expect(
      sanitizeEventData("landing_cta_click", { email: "ana@empresa.com", name: "Ana" }),
    ).toEqual({});
  });

  it("devolve undefined quando dados não são objeto para evento com campos", () => {
    expect(sanitizeEventData("wizard_step_viewed", null)).toBeUndefined();
    expect(sanitizeEventData("wizard_step_viewed", "d01")).toBeUndefined();
    expect(sanitizeEventData("lead_created", [])).toBeUndefined();
  });

  it("não muta o objeto original", () => {
    const original = { pais: "BR", email: "ana@empresa.com" };
    const result = sanitizeEventData("lead_created", original);
    expect(result).toEqual({ pais: "BR" });
    expect(original).toEqual({ pais: "BR", email: "ana@empresa.com" });
  });
});
