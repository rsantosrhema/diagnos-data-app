import { describe, expect, it } from "vitest";
import { buildLandingJsonLd, serializeJsonLd } from "./structured-data";

type JsonLdNode = Record<string, unknown>;

type LandingJsonLd = {
  "@context": string;
  "@graph": JsonLdNode[];
};

const ORIGIN = "https://diagnosdata.rhemadata.com";

function landingGraph(origin = ORIGIN): LandingJsonLd {
  return buildLandingJsonLd(origin) as LandingJsonLd;
}

function nodeOfType(graph: JsonLdNode[], type: string): JsonLdNode {
  const node = graph.find((item) => item["@type"] === type);
  if (!node) throw new Error(`nó ${type} ausente`);
  return node;
}

describe("dados estruturados da landing", () => {
  it("monta Organization, WebSite e Service com os valores exatos (CONT-16)", () => {
    const data = landingGraph();

    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@graph"]).toHaveLength(3);

    const organization = nodeOfType(data["@graph"], "Organization");
    expect(organization).toEqual({
      "@type": "Organization",
      "@id": `${ORIGIN}/#organization`,
      name: "Rhema Data",
      url: "https://rhemadata.com",
      logo: `${ORIGIN}/rhemadata-logo.png`,
    });

    const website = nodeOfType(data["@graph"], "WebSite");
    expect(website).toEqual({
      "@type": "WebSite",
      "@id": `${ORIGIN}/#website`,
      name: "Diagnos",
      url: ORIGIN,
      publisher: { "@id": organization["@id"] },
    });

    const service = nodeOfType(data["@graph"], "Service");
    expect(service).toEqual({
      "@type": "Service",
      "@id": `${ORIGIN}/#service`,
      name: "Diagnóstico de maturidade de dados",
      provider: { "@id": organization["@id"] },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "BRL",
      },
    });
  });

  it("usa a origem recebida nas URLs da organização e do site", () => {
    const origin = "https://staging.exemplo.com";
    const data = landingGraph(origin);

    expect(nodeOfType(data["@graph"], "Organization").logo).toBe(
      `${origin}/rhemadata-logo.png`,
    );
    expect(nodeOfType(data["@graph"], "WebSite").url).toBe(origin);
  });

  it("escapa < como \\u003c para não fechar a tag script (CONT-17)", () => {
    const data = { nome: "</script><script>alert(1)</script>" };

    const serialized = serializeJsonLd(data);

    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>\\u003cscript>");
    expect(JSON.parse(serialized)).toEqual(data);
  });
});
