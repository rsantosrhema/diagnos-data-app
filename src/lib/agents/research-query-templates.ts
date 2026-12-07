export type QueryLanguage = "pt" | "en" | "es" | "fr" | "de" | "it" | "nl";

export const QUERY_LANGUAGES: readonly QueryLanguage[] = [
  "pt",
  "en",
  "es",
  "fr",
  "de",
  "it",
  "nl",
];

export function isQueryLanguage(value: string): value is QueryLanguage {
  return (QUERY_LANGUAGES as readonly string[]).includes(value);
}

export interface QueryTemplate {
  segmento(segmento: string | null, pais: string): string;
  faturamento(faturamento: string | null, pais: string): string;
  porte(funcionarios: string | null, pais: string): string;
  concorrentes(input: { nome: string; cidade: string | null; pais: string }): string;
  empresasLideres(input: { segmento: string | null; cidade: string | null; pais: string }): string;
}

function withPais(phrase: string, pais: string): string {
  return `${phrase} — ${pais}`;
}

function local(cidade: string | null, pais: string): string {
  return `${cidade ? `${cidade}, ` : ""}${pais}`;
}

// Sem termo de "análise de dados": ele puxa consultorias de dados homônimas (F2, DR-05).
function competitors(
  nome: string,
  cidade: string | null,
  pais: string,
  termoConcorrentes: string,
): string {
  return `${nome} ${termoConcorrentes} ${local(cidade, pais)}`;
}

export const QUERY_TEMPLATES: Readonly<Record<QueryLanguage, QueryTemplate>> = {
  pt: {
    segmento: (segmento, pais) =>
      withPais(
        `Problemas de maturidade de dados no segmento ${segmento ?? "de mercado"}`,
        pais,
      ),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Desafios de gestão de dados para empresas com faturamento ${faturamento}`
          : "Desafios de gestão de dados para empresas por faixa de faturamento",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Problemas de dados em empresas de ${funcionarios} funcionários`
          : "Problemas de dados em empresas por porte de funcionários",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "concorrentes"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `principais empresas de ${segmento ?? "mercado"} ${local(cidade, pais)}`,
  },
  en: {
    segmento: (segmento, pais) =>
      withPais(`Data maturity challenges in the ${segmento ?? "market"} segment`, pais),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Data management challenges for companies with revenue ${faturamento}`
          : "Data management challenges for companies by revenue range",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Data problems in companies with ${funcionarios} employees`
          : "Data problems in companies by employee headcount",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "competitors"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `leading ${segmento ?? "market"} companies ${local(cidade, pais)}`,
  },
  es: {
    segmento: (segmento, pais) =>
      withPais(`Desafíos de madurez de datos en el segmento ${segmento ?? "de mercado"}`, pais),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Desafíos de gestión de datos para empresas con facturación ${faturamento}`
          : "Desafíos de gestión de datos para empresas por rango de facturación",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Problemas de datos en empresas de ${funcionarios} empleados`
          : "Problemas de datos en empresas por número de empleados",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "competidores"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `principales empresas de ${segmento ?? "mercado"} ${local(cidade, pais)}`,
  },
  fr: {
    segmento: (segmento, pais) =>
      withPais(`Défis de maturité des données dans le secteur ${segmento ?? "du marché"}`, pais),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Défis de gestion des données pour les entreprises avec un chiffre d'affaires de ${faturamento}`
          : "Défis de gestion des données pour les entreprises par tranche de chiffre d'affaires",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Problèmes de données dans les entreprises de ${funcionarios} employés`
          : "Problèmes de données dans les entreprises par nombre d'employés",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "concurrents"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `principales entreprises ${segmento ? `du secteur ${segmento}` : "du marché"} ${local(cidade, pais)}`,
  },
  de: {
    segmento: (segmento, pais) =>
      withPais(`Herausforderungen der Datenreife in der Branche ${segmento ?? "des Marktes"}`, pais),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Herausforderungen im Datenmanagement für Unternehmen mit Umsatz ${faturamento}`
          : "Herausforderungen im Datenmanagement für Unternehmen nach Umsatzklasse",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Datenprobleme in Unternehmen mit ${funcionarios} Mitarbeitern`
          : "Datenprobleme in Unternehmen nach Mitarbeiterzahl",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "Wettbewerber"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `führende Unternehmen ${segmento ? `der Branche ${segmento}` : "des Marktes"} ${local(cidade, pais)}`,
  },
  it: {
    segmento: (segmento, pais) =>
      withPais(`Sfide di maturità dei dati nel settore ${segmento ?? "di mercato"}`, pais),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Sfide di gestione dei dati per aziende con fatturato ${faturamento}`
          : "Sfide di gestione dei dati per aziende per fascia di fatturato",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Problemi di dati in aziende con ${funcionarios} dipendenti`
          : "Problemi di dati in aziende per numero di dipendenti",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "concorrenti"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `principali aziende ${segmento ? `del settore ${segmento}` : "di mercato"} ${local(cidade, pais)}`,
  },
  nl: {
    segmento: (segmento, pais) =>
      withPais(`Uitdagingen in datavolwassenheid in de sector ${segmento ?? "van de markt"}`, pais),
    faturamento: (faturamento, pais) =>
      withPais(
        faturamento
          ? `Uitdagingen in databeheer voor bedrijven met een omzet van ${faturamento}`
          : "Uitdagingen in databeheer voor bedrijven per omzetklasse",
        pais,
      ),
    porte: (funcionarios, pais) =>
      withPais(
        funcionarios
          ? `Dataproblemen bij bedrijven met ${funcionarios} medewerkers`
          : "Dataproblemen bij bedrijven naar aantal medewerkers",
        pais,
      ),
    concorrentes: ({ nome, cidade, pais }) =>
      competitors(nome, cidade, pais, "concurrenten"),
    empresasLideres: ({ segmento, cidade, pais }) =>
      `toonaangevende bedrijven ${segmento ? `in de sector ${segmento}` : "in de markt"} ${local(cidade, pais)}`,
  },
};
