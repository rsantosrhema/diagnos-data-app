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
  /** @deprecated Só lê pesquisas antigas; o pesquisador usa `mercado` desde MERC/T5. */
  segmento(segmento: string | null, pais: string): string;
  /** @deprecated Só lê pesquisas antigas; o pesquisador não busca faixas de faturamento desde MERC/T5. */
  faturamento(faturamento: string | null, pais: string): string;
  /** @deprecated Só lê pesquisas antigas; o pesquisador não busca faixas de porte desde MERC/T5. */
  porte(funcionarios: string | null, pais: string): string;
  concorrentes(input: { nome: string; cidade: string | null; pais: string }): string;
  empresasLideres(input: { segmento: string | null; cidade: string | null; pais: string }): string;
  concorrentesPerfil(input: {
    tipo: string;
    oferta: string[];
    publico: string;
    regiao: string | null;
    pais: string;
  }): string;
  mercado(assunto: string, pais: string, ano: number): string;
  usoDados(assunto: string, termos: string | null): string;
  indicadores(assunto: string, publico: string | null): string;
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo} que vendem ${oferta.join(" e ")} para ${publico} em ${local(regiao, pais)}`,
    mercado: (assunto, pais, ano) =>
      `mercado de ${assunto} no ${pais}: tamanho, crescimento e tendências ${ano}`,
    usoDados: (assunto, termos) =>
      `como empresas de ${assunto} usam dados, BI e analytics${termos ? ` (${termos})` : ""}: casos e desafios`,
    indicadores: (assunto, publico) =>
      `principais indicadores (KPIs) de desempenho em ${assunto}${publico ? ` para ${publico}` : ""}`,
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo} selling ${oferta.join(" and ")} to ${publico} in ${local(regiao, pais)}`,
    mercado: (assunto, pais, ano) =>
      `market for ${assunto} in ${pais}: size, growth and trends ${ano}`,
    usoDados: (assunto, termos) =>
      `how ${assunto} companies use data, BI and analytics${termos ? ` (${termos})` : ""}: cases and challenges`,
    indicadores: (assunto, publico) =>
      `key performance indicators (KPIs) for ${assunto}${publico ? ` serving ${publico}` : ""}`,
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo} que venden ${oferta.join(" y ")} a ${publico} en ${local(regiao, pais)}`,
    mercado: (assunto, pais, ano) =>
      `mercado de ${assunto} en ${pais}: tamaño, crecimiento y tendencias ${ano}`,
    usoDados: (assunto, termos) =>
      `cómo las empresas de ${assunto} usan datos, BI y analítica${termos ? ` (${termos})` : ""}: casos y desafíos`,
    indicadores: (assunto, publico) =>
      `principales indicadores (KPIs) de desempeño en ${assunto}${publico ? ` para ${publico}` : ""}`,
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo} qui vendent ${oferta.join(" et ")} à ${publico} à ${local(regiao, pais)}`,
    mercado: (assunto, pais, ano) =>
      `marché de ${assunto} en ${pais} : taille, croissance et tendances ${ano}`,
    usoDados: (assunto, termos) =>
      `comment les entreprises de ${assunto} utilisent les données, le BI et l'analytique${termos ? ` (${termos})` : ""} : cas et défis`,
    indicadores: (assunto, publico) =>
      `principaux indicateurs (KPI) de performance en ${assunto}${publico ? ` pour ${publico}` : ""}`,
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo}, die ${oferta.join(" und ")} an ${publico} in ${local(regiao, pais)} verkaufen`,
    mercado: (assunto, pais, ano) =>
      `Markt für ${assunto} in ${pais}: Größe, Wachstum und Trends ${ano}`,
    usoDados: (assunto, termos) =>
      `wie Unternehmen aus dem Bereich ${assunto} Daten, BI und Analytics nutzen${termos ? ` (${termos})` : ""}: Fälle und Herausforderungen`,
    indicadores: (assunto, publico) =>
      `wichtigste Leistungsindikatoren (KPIs) in ${assunto}${publico ? ` für ${publico}` : ""}`,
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo} che vendono ${oferta.join(" e ")} a ${publico} in ${local(regiao, pais)}`,
    mercado: (assunto, pais, ano) =>
      `mercato di ${assunto} in ${pais}: dimensioni, crescita e tendenze ${ano}`,
    usoDados: (assunto, termos) =>
      `come le aziende di ${assunto} usano dati, BI e analytics${termos ? ` (${termos})` : ""}: casi e sfide`,
    indicadores: (assunto, publico) =>
      `principali indicatori (KPI) di performance in ${assunto}${publico ? ` per ${publico}` : ""}`,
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
    concorrentesPerfil: ({ tipo, oferta, publico, regiao, pais }) =>
      `${tipo} die ${oferta.join(" en ")} verkopen aan ${publico} in ${local(regiao, pais)}`,
    mercado: (assunto, pais, ano) =>
      `markt voor ${assunto} in ${pais}: omvang, groei en trends ${ano}`,
    usoDados: (assunto, termos) =>
      `hoe bedrijven in ${assunto} data, BI en analytics gebruiken${termos ? ` (${termos})` : ""}: cases en uitdagingen`,
    indicadores: (assunto, publico) =>
      `belangrijkste prestatie-indicatoren (KPI's) in ${assunto}${publico ? ` voor ${publico}` : ""}`,
  },
};
