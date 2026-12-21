export function buildLandingJsonLd(origin: string): object {
  const organizationId = `${origin}/#organization`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: "Rhema Data",
        url: "https://rhemadata.com",
        logo: `${origin}/rhemadata-logo.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: "Diagnos",
        url: origin,
        publisher: { "@id": organizationId },
      },
      {
        "@type": "Service",
        "@id": `${origin}/#service`,
        name: "Diagnóstico de maturidade de dados",
        provider: { "@id": organizationId },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "BRL",
        },
      },
    ],
  };
}

export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
