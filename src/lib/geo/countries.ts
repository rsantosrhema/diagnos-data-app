import { GENERATED_COUNTRIES } from "./countries-data";

// Países curados à mão: mantêm nome em português e idioma predominante
// confirmados (AD-013). Servem de precedência para scripts/generate-countries.mjs.
export const CONFIRMED = [
  { code: "BR", nome: "Brasil", nomeEn: "Brazil", idioma: "pt-BR" },
  { code: "AR", nome: "Argentina", nomeEn: "Argentina", idioma: "es" },
  { code: "BO", nome: "Bolívia", nomeEn: "Bolivia", idioma: "es" },
  { code: "CA", nome: "Canadá", nomeEn: "Canada", idioma: "en" },
  { code: "CL", nome: "Chile", nomeEn: "Chile", idioma: "es" },
  { code: "CO", nome: "Colômbia", nomeEn: "Colombia", idioma: "es" },
  { code: "CR", nome: "Costa Rica", nomeEn: "Costa Rica", idioma: "es" },
  { code: "CU", nome: "Cuba", nomeEn: "Cuba", idioma: "es" },
  { code: "DO", nome: "República Dominicana", nomeEn: "Dominican Republic", idioma: "es" },
  { code: "EC", nome: "Equador", nomeEn: "Ecuador", idioma: "es" },
  { code: "SV", nome: "El Salvador", nomeEn: "El Salvador", idioma: "es" },
  { code: "US", nome: "Estados Unidos", nomeEn: "United States", idioma: "en" },
  { code: "GT", nome: "Guatemala", nomeEn: "Guatemala", idioma: "es" },
  { code: "HN", nome: "Honduras", nomeEn: "Honduras", idioma: "es" },
  { code: "MX", nome: "México", nomeEn: "Mexico", idioma: "es" },
  { code: "NI", nome: "Nicarágua", nomeEn: "Nicaragua", idioma: "es" },
  { code: "PA", nome: "Panamá", nomeEn: "Panama", idioma: "es" },
  { code: "PY", nome: "Paraguai", nomeEn: "Paraguay", idioma: "es" },
  { code: "PE", nome: "Peru", nomeEn: "Peru", idioma: "es" },
  { code: "PR", nome: "Porto Rico", nomeEn: "Puerto Rico", idioma: "es" },
  { code: "UY", nome: "Uruguai", nomeEn: "Uruguay", idioma: "es" },
  { code: "VE", nome: "Venezuela", nomeEn: "Venezuela", idioma: "es" },
  { code: "DE", nome: "Alemanha", nomeEn: "Germany", idioma: "de" },
  { code: "AT", nome: "Áustria", nomeEn: "Austria", idioma: "de" },
  { code: "BE", nome: "Bélgica", nomeEn: "Belgium", idioma: "nl" },
  { code: "BG", nome: "Bulgária", nomeEn: "Bulgaria", idioma: "bg" },
  { code: "HR", nome: "Croácia", nomeEn: "Croatia", idioma: "hr" },
  { code: "DK", nome: "Dinamarca", nomeEn: "Denmark", idioma: "da" },
  { code: "SK", nome: "Eslováquia", nomeEn: "Slovakia", idioma: "sk" },
  { code: "ES", nome: "Espanha", nomeEn: "Spain", idioma: "es" },
  { code: "FI", nome: "Finlândia", nomeEn: "Finland", idioma: "fi" },
  { code: "FR", nome: "França", nomeEn: "France", idioma: "fr" },
  { code: "GR", nome: "Grécia", nomeEn: "Greece", idioma: "el" },
  { code: "HU", nome: "Hungria", nomeEn: "Hungary", idioma: "hu" },
  { code: "IE", nome: "Irlanda", nomeEn: "Ireland", idioma: "en" },
  { code: "IT", nome: "Itália", nomeEn: "Italy", idioma: "it" },
  { code: "LU", nome: "Luxemburgo", nomeEn: "Luxembourg", idioma: "fr" },
  { code: "NO", nome: "Noruega", nomeEn: "Norway", idioma: "nb" },
  { code: "NL", nome: "Países Baixos", nomeEn: "Netherlands", idioma: "nl" },
  { code: "PL", nome: "Polônia", nomeEn: "Poland", idioma: "pl" },
  { code: "PT", nome: "Portugal", nomeEn: "Portugal", idioma: "pt-PT" },
  { code: "GB", nome: "Reino Unido", nomeEn: "United Kingdom", idioma: "en" },
  { code: "CZ", nome: "República Tcheca", nomeEn: "Czech Republic", idioma: "cs" },
  { code: "RO", nome: "Romênia", nomeEn: "Romania", idioma: "ro" },
  { code: "RU", nome: "Rússia", nomeEn: "Russia", idioma: "ru" },
  { code: "SE", nome: "Suécia", nomeEn: "Sweden", idioma: "sv" },
  { code: "CH", nome: "Suíça", nomeEn: "Switzerland", idioma: "de" },
  { code: "TR", nome: "Turquia", nomeEn: "Turkey", idioma: "tr" },
  { code: "UA", nome: "Ucrânia", nomeEn: "Ukraine", idioma: "uk" },
  { code: "SA", nome: "Arábia Saudita", nomeEn: "Saudi Arabia", idioma: "ar" },
  { code: "BD", nome: "Bangladesh", nomeEn: "Bangladesh", idioma: "bn" },
  { code: "QA", nome: "Catar", nomeEn: "Qatar", idioma: "ar" },
  { code: "CN", nome: "China", nomeEn: "China", idioma: "zh" },
  { code: "KR", nome: "Coreia do Sul", nomeEn: "South Korea", idioma: "ko" },
  { code: "AE", nome: "Emirados Árabes Unidos", nomeEn: "United Arab Emirates", idioma: "ar" },
  { code: "PH", nome: "Filipinas", nomeEn: "Philippines", idioma: "en" },
  { code: "HK", nome: "Hong Kong", nomeEn: "Hong Kong", idioma: "zh-HK" },
  { code: "IN", nome: "Índia", nomeEn: "India", idioma: "en" },
  { code: "ID", nome: "Indonésia", nomeEn: "Indonesia", idioma: "id" },
  { code: "IL", nome: "Israel", nomeEn: "Israel", idioma: "he" },
  { code: "JP", nome: "Japão", nomeEn: "Japan", idioma: "ja" },
  { code: "MY", nome: "Malásia", nomeEn: "Malaysia", idioma: "ms" },
  { code: "PK", nome: "Paquistão", nomeEn: "Pakistan", idioma: "ur" },
  { code: "SG", nome: "Singapura", nomeEn: "Singapore", idioma: "en" },
  { code: "TH", nome: "Tailândia", nomeEn: "Thailand", idioma: "th" },
  { code: "TW", nome: "Taiwan", nomeEn: "Taiwan", idioma: "zh-TW" },
  { code: "VN", nome: "Vietnã", nomeEn: "Vietnam", idioma: "vi" },
  { code: "ZA", nome: "África do Sul", nomeEn: "South Africa", idioma: "en" },
  { code: "AO", nome: "Angola", nomeEn: "Angola", idioma: "pt-PT" },
  { code: "EG", nome: "Egito", nomeEn: "Egypt", idioma: "ar" },
  { code: "MA", nome: "Marrocos", nomeEn: "Morocco", idioma: "ar" },
  { code: "MZ", nome: "Moçambique", nomeEn: "Mozambique", idioma: "pt-PT" },
  { code: "NG", nome: "Nigéria", nomeEn: "Nigeria", idioma: "en" },
  { code: "KE", nome: "Quênia", nomeEn: "Kenya", idioma: "en" },
  { code: "AU", nome: "Austrália", nomeEn: "Australia", idioma: "en" },
  { code: "NZ", nome: "Nova Zelândia", nomeEn: "New Zealand", idioma: "en" },
] as const;

export interface Country {
  code: PaisCode;
  nome: string;
  nomeEn: string;
  idioma: string;
}

export type PaisCode = (typeof GENERATED_COUNTRIES)[number]["code"];

export const DEFAULT_PAIS: PaisCode = "BR";

const OTHERS = GENERATED_COUNTRIES.filter(
  (country) => country.code !== DEFAULT_PAIS,
)
  .map((country) => ({ ...country }))
  .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

export const COUNTRIES: readonly Country[] = [
  { ...GENERATED_COUNTRIES.find((country) => country.code === DEFAULT_PAIS)! },
  ...OTHERS,
];

export const PAIS_CODES: [PaisCode, ...PaisCode[]] = [
  DEFAULT_PAIS,
  ...COUNTRIES.slice(1).map((country) => country.code),
];

const BY_CODE = new Map<string, Country>(
  COUNTRIES.map((country) => [country.code, country]),
);

export function getCountry(code: string | null | undefined): Country | undefined {
  if (typeof code !== "string") return undefined;
  return BY_CODE.get(code);
}

export function isPaisCode(value: unknown): value is PaisCode {
  return typeof value === "string" && BY_CODE.has(value);
}

export const IDIOMA_NOMES: Readonly<Record<string, string>> = {
  "pt-BR": "português do Brasil",
  "pt-PT": "português",
  en: "inglês",
  es: "espanhol",
  fr: "francês",
  de: "alemão",
  it: "italiano",
  nl: "neerlandês",
  da: "dinamarquês",
  fi: "finlandês",
  el: "grego",
  hu: "húngaro",
  nb: "norueguês",
  pl: "polonês",
  cs: "tcheco",
  ro: "romeno",
  ru: "russo",
  sv: "sueco",
  tr: "turco",
  uk: "ucraniano",
  hr: "croata",
  bg: "búlgaro",
  sk: "eslovaco",
  ar: "árabe",
  bn: "bengali",
  zh: "chinês",
  "zh-HK": "chinês (Hong Kong)",
  "zh-TW": "chinês (Taiwan)",
  ko: "coreano",
  id: "indonésio",
  he: "hebraico",
  ja: "japonês",
  ms: "malaio",
  ur: "urdu",
  th: "tailandês",
  vi: "vietnamita",
  af: "africânder",
  am: "amárico",
  az: "azerbaijano",
  be: "bielorrusso",
  bi: "bislamá",
  bs: "bósnio",
  ca: "catalão",
  dv: "divehi",
  dz: "dzongkha",
  et: "estoniano",
  fa: "persa",
  fo: "feroês",
  ga: "irlandês",
  hi: "hindi",
  hy: "armênio",
  is: "islandês",
  ka: "georgiano",
  kk: "cazaque",
  kl: "groenlandês",
  km: "cambojano",
  ky: "quirguiz",
  lo: "laosiano",
  lt: "lituano",
  lv: "letão",
  mk: "macedônio",
  mn: "mongol",
  mt: "maltês",
  my: "birmanês",
  ne: "nepalês",
  no: "norueguês",
  ps: "pachto",
  pt: "português",
  rw: "quiniaruanda",
  si: "cingalês",
  sl: "esloveno",
  sm: "samoano",
  so: "somali",
  sq: "albanês",
  sr: "sérvio",
  sw: "suaíli",
  tg: "tadjique",
  ti: "tigrínia",
  tk: "turcomeno",
  uz: "usbeque",
};

export function idiomaNome(idioma: string): string {
  return IDIOMA_NOMES[idioma] ?? idioma;
}

export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const ALIASES: Record<string, PaisCode> = {
  eua: "US",
  usa: "US",
  uk: "GB",
  holanda: "NL",
  inglaterra: "GB",
};

export function searchCountries(query: string): Country[] {
  const normalized = normalizeSearch(query);
  if (normalized === "") return [...COUNTRIES];

  const alias = ALIASES[normalized];
  return COUNTRIES.filter(
    (country) =>
      country.code === alias ||
      normalizeSearch(country.nome).includes(normalized) ||
      normalizeSearch(country.nomeEn).includes(normalized) ||
      country.code.toLowerCase().includes(normalized),
  );
}
