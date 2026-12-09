// Gera src/lib/geo/countries-data.ts a partir do dataset de localidades.
//
// Fonte dos códigos e do nome em inglês: @countrystatecity/countries (o mesmo
// pacote que serve subdivisões e cidades, para não haver dois universos de
// países). Nome em português: translations["pt-BR"] do pacote. Idioma
// principal: countries-list, usado pelo pesquisador para escolher o idioma da
// busca. A lista CONFIRMED (os 76 países já curados) tem precedência.
//
// O array CONFIRMED é lido do texto de src/lib/geo/countries.ts porque este
// script roda em Node puro e aquele módulo importa o arquivo gerado (que ainda
// não existe na primeira execução).
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getCountries, getCountryByCode } from "@countrystatecity/countries";
import { countries as COUNTRIES_LIST } from "countries-list";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COUNTRIES_TS = resolve(ROOT, "src/lib/geo/countries.ts");
const OUTPUT_TS = resolve(ROOT, "src/lib/geo/countries-data.ts");

const HEADER = `// Arquivo gerado por scripts/generate-countries.mjs; não editar.
// Rodar \`npm run geo:countries\` para regenerar.
`;

function readConfirmed(source) {
  const match = source.match(/export const CONFIRMED = (\[[\s\S]*?\]) as const;/);
  if (!match) {
    throw new Error(
      "CONFIRMED não encontrado em src/lib/geo/countries.ts (esperado `export const CONFIRMED = [...] as const;`).",
    );
  }
  const confirmed = new Function(`return ${match[1]};`)();
  if (!Array.isArray(confirmed) || confirmed.length < 70) {
    throw new Error(`CONFIRMED inválido: ${confirmed?.length ?? 0} itens.`);
  }
  return confirmed;
}

function assertion(entry) {
  if (!/^[A-Z]{2}$/.test(entry.code)) throw new Error(`código inválido: ${entry.code}`);
  for (const field of ["nome", "nomeEn", "idioma"]) {
    if (typeof entry[field] !== "string" || entry[field].length === 0) {
      throw new Error(`${entry.code} sem ${field}`);
    }
  }
}

const source = await readFile(COUNTRIES_TS, "utf8");
const confirmed = readConfirmed(source);
const confirmedByCode = new Map(confirmed.map((entry) => [entry.code, entry]));
for (const entry of confirmed) assertion(entry);

const dataset = await getCountries();
const rows = [];

for (const { iso2, name } of dataset) {
  const code = iso2.toUpperCase();
  const curated = confirmedByCode.get(code);
  if (curated) {
    rows.push({ ...curated });
    continue;
  }

  const meta = await getCountryByCode(code);
  const nome = meta?.translations?.["pt-BR"] ?? name;
  const idioma = COUNTRIES_LIST[code]?.languages?.[0] ?? "en";
  rows.push({ code, nome, nomeEn: name, idioma });
}

rows.sort((a, b) => a.code.localeCompare(b.code));
for (const entry of rows) assertion(entry);

const missing = confirmed.filter((entry) => !rows.some((row) => row.code === entry.code));
if (missing.length > 0) {
  throw new Error(`CONFIRMED fora do dataset: ${missing.map((entry) => entry.code).join(", ")}`);
}

const body = rows
  .map(
    ({ code, nome, nomeEn, idioma }) =>
      `  { code: ${JSON.stringify(code)}, nome: ${JSON.stringify(nome)}, nomeEn: ${JSON.stringify(nomeEn)}, idioma: ${JSON.stringify(idioma)} },`,
  )
  .join("\n");

const output = `${HEADER}\nexport const GENERATED_COUNTRIES = [\n${body}\n] as const;\n`;

await writeFile(OUTPUT_TS, output, "utf8");
console.log(`src/lib/geo/countries-data.ts: ${rows.length} países (${confirmed.length} confirmados).`);
