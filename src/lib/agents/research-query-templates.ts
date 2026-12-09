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
