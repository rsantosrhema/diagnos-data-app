import { describe, expect, it } from "vitest";
import { LANDING_FAQ, type FaqLink, type FaqPart } from "./faq";

function answerText(parts: readonly FaqPart[]): string {
  return parts
    .map((part) => (typeof part === "string" ? part : part.label))
    .join("");
}

function linksOf(parts: readonly FaqPart[]): FaqLink[] {
  return parts.filter((part): part is FaqLink => typeof part !== "string");
}

describe("FAQ da landing", () => {
  it("lista as seis perguntas na ordem da spec (CONT-03)", () => {
    expect(LANDING_FAQ.map((item) => item.id)).toEqual([
      "oq-e-maturidade",
      "tempo",
      "gratuito",
      "dama-dmbok",
      "o-que-recebo",
      "dados",
    ]);
    expect(LANDING_FAQ.map((item) => item.question)).toEqual([
      "O que é maturidade de dados?",
      "Quanto tempo leva?",
      "O diagnóstico é gratuito?",
      "O que é o DAMA-DMBOK?",
      "O que eu recebo?",
      "Como meus dados são usados?",
    ]);
    for (const item of LANDING_FAQ) {
      expect(answerText(item.answer).trim().length).toBeGreaterThan(0);
    }
  });

  it("responde que questionário e relatório são gratuitos e sem compromisso (CONT-04)", () => {
    const gratuito = LANDING_FAQ.find((item) => item.id === "gratuito");
    expect(gratuito).toBeDefined();
    expect(answerText(gratuito!.answer)).toBe(
      "Sim. O questionário e o relatório são gratuitos e sem compromisso.",
    );
  });

  it("linka /metodologia e /privacidade (CONT-05)", () => {
    const links = LANDING_FAQ.flatMap((item) => linksOf(item.answer));
    expect(links).toEqual([
      { href: "/metodologia", label: "Veja a metodologia" },
      { href: "/privacidade", label: "Política de privacidade" },
    ]);
  });
});
