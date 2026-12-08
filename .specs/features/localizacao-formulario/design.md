# Localização no formulário inicial — Design

**Spec**: `.specs/features/localizacao-formulario/spec.md`
**Contrato**: `execution-plan.md` §1.1 (bloco 2), §1.3 (`estado_nome`), §1.4 (`stateName`), §1.9 (API).

## Visão geral

```
landing (client)
 ├─ CountrySelect (COUNTRIES de countries.ts ← countries-data.ts gerado; bandeira /flags/4x3/xx.svg)
 ├─ SearchableCombobox "Estado / província"  ← getSubdivisions(pais)       ┐
 └─ SearchableCombobox "Cidade" | input livre ← getCities(pais, estado)    │ src/lib/api/localidades-client.ts
                                                                            ▼
            /api/public-proxy/localidades (rate limit 60/min, já existe) → /api/localidades (interna)
                                                                            ▼
                         localidades-service (server-only, cache 24 h / 300 chaves)
                           BR: ESTADOS + IBGE (fallback: pacote)   outros: @countrystatecity/countries
 submit → /api/public-proxy/leads → /api/leads → leadService.createLead (valida contra as listas) → leads.state/state_name
 /diagnostico → screen-service → agent_payload.empresa.estado/estado_nome → identity.ts / researcher / analyst
```

## Componentes

### Dependências e build (lane C) — `LOC/T1`

- `package.json`: `"@countrystatecity/countries": "3.0.1"` (dependência, versão exata); `"countries-list": "3.4.1"` (devDependency, só para o script). Script `"geo:countries": "node scripts/generate-countries.mjs"`.
- `next.config.js`: em `experimental.outputFileTracingIncludes`, acrescentar `"/api/localidades": ["./node_modules/@countrystatecity/countries/dist/data/**/*", "./node_modules/@countrystatecity/countries/NOTICE*"]` (mantendo a entrada atual do worker). A task confere o layout real de `dist/data` antes de escrever o glob.

### Lista de países (lane C) — `LOC/T19`

- `scripts/generate-countries.mjs` (novo): lê `getCountries()` e `getCountryByCode(code).translations["pt-BR"]` do pacote e `countries` do `countries-list`; para cada `iso2` gera `{ code, nome, nomeEn, idioma }`:
  - `CONFIRMED` (os 76 países atuais de `countries.ts`, com `nome` e `idioma` atuais) tem precedência.
  - Demais: `nome = translations["pt-BR"] ?? name`; `nomeEn = name`; `idioma = countries-list[code].languages[0] ?? "en"`.
  - Escreve `src/lib/geo/countries-data.ts`: `export const GENERATED_COUNTRIES = [ ... ] as const;` ordenado por `code`, com cabeçalho "gerado por scripts/generate-countries.mjs; não editar".
- `src/lib/geo/countries.ts`: o array `RAW` atual vira `CONFIRMED` (exportado para o script) e `COUNTRIES`/`PAIS_CODES`/`PaisCode` passam a vir de `GENERATED_COUNTRIES` (Brasil primeiro, resto por `nome` pt-BR). API pública (`getCountry`, `isPaisCode`, `searchCountries`, `idiomaNome`, `PAIS_CODES`, `DEFAULT_PAIS`) não muda. `IDIOMA_NOMES` ganha nomes para os idiomas novos que aparecerem (fallback continua sendo o código).
- `leads.pais` já aceita qualquer `^[A-Z]{2}$`; `paisSchema` (`z.enum(PAIS_CODES)`) passa a aceitar os ~250 códigos automaticamente.

### Bandeiras (lane C) — `LOC/T2`

Copiar `flags/4x3/{code}.svg` do `flag-icons@7.6.0` para `public/flags/4x3/` para todo `code` de `GENERATED_COUNTRIES` (minúsculo), mais `public/flags/LICENSE` (MIT do flag-icons). Cópia única feita pela lane (via `npm pack flag-icons@7.6.0` em diretório temporário); `flag-icons` não vira dependência. Código sem SVG no pacote → a UI mostra um retângulo cinza (`onError`).

### `src/lib/service/localidades-service.ts` (lane C) — `LOC/T3`

```ts
export interface Subdivision { codigo: string; nome: string }
export function createLocalidadesService(deps?: {
  fetchImpl?: typeof fetch;
  now?: () => number;
  csc?: { getStatesOfCountry(code: string): Promise<{ iso2: string; name: string }[]>;
          getCitiesOfState(code: string, state: string): Promise<{ name: string }[]> };
}): {
  listMunicipios(uf: UF): Promise<string[]>;                       // inalterado
  listSubdivisions(pais: PaisCode): Promise<Subdivision[]>;
  listCities(pais: PaisCode, codigo: string): Promise<string[]>;
};
```

- `csc` default: `await import("@countrystatecity/countries")` dentro das funções (import dinâmico só no servidor).
- BR: `listSubdivisions` → `ESTADOS.map(({ sigla, nome }) => ({ codigo: sigla, nome }))`; `listCities` → `listMunicipios(uf)`; se lançar, `csc.getCitiesOfState("BR", uf)`.
- Outros: normalizar `iso2.toUpperCase()`, descartar os que não casam `^[A-Z0-9]{1,10}$`, deduplicar por código, ordenar por `nome` (`Intl.Collator("pt-BR")`). Cidades: `name` com `trim`, deduplicadas, ordenadas.
- Cache: um `Map` por processo com chaves `sub:XX` e `cid:XX:YY`, TTL 24 h, máximo 300 chaves (remove a mais antiga ao estourar).
- Erros do pacote → `LocalidadesServiceError("Serviço de localidades indisponível", 502)`.

### `src/app/api/localidades/route.ts` (lane C) — `LOC/T4`

Query: `uf` (legado) | `pais` | `pais` + `estado`. Zod: `pais` via `isPaisCode`; `estado` `^[A-Z0-9]{1,10}$` após `toUpperCase`. Resposta com `cache-control: public, max-age=86400`. Mantém `verifyInternalApiKey`.

### `src/lib/api/localidades-client.ts` (lane G) — `LOC/T10`

```ts
export function getSubdivisions(pais: string): Promise<Subdivision[]>;
export function getCities(pais: string, estado: string): Promise<string[]>; // BR usa ?uf=
```

Valida a forma da resposta (como `getMunicipios` faz hoje) e lança `ApiError` 502 se vier errada.

### `src/app/components/SearchableCombobox.tsx` (lane G) — `LOC/T11`

```ts
export interface ComboOption { value: string; label: string; hint?: string; icon?: string }
export default function SearchableCombobox(props: {
  id: string; label: string; options: ComboOption[]; value: string;
  onChange(value: string): void; placeholder?: string; disabled?: boolean; loading?: boolean;
  error?: string; emptyText?: string; maxVisible?: number; // default 50
  match?: (option: ComboOption, normalizedQuery: string) => number; // rank; 0 = não casa
}): JSX.Element;
```

- Base no `CountrySelect` atual (mesmas classes `rd-input`, teclado, `scrollIntoView`).
- Ranking default: código/`hint` começa com a busca → 2; label contém (via `normalizeSearch`) → 1. Ordena por rank e depois pela ordem original; corta em `maxVisible`.
- Exibição do valor selecionado: `hint ? `${hint} — ${label}` : label`.

### `src/app/components/CountrySelect.tsx` (lane G) — `LOC/T12`

Acrescentar `<img src={`/flags/4x3/${code.toLowerCase()}.svg`} alt="" aria-hidden="true" width={20} height={15} loading="lazy">` em cada opção e no input (adorno à esquerda). Sem outra mudança de comportamento.

### `src/app/page.tsx` (lane G) — `LOC/T13`

- Grid: `<div className="grid grid-cols-1 gap-4 md:grid-cols-2">` com País e Estado; Cidade abaixo, fora do grid.
- Estado: `SearchableCombobox` com `options = subdivisoes.map(s => ({ value: s.codigo, label: s.nome, hint: s.codigo }))`; lista vazia → campo escondido e cidade em texto livre.
- Cidade: `SearchableCombobox` com cidades; `cityFallback` (lista falhou/vazia) ou `cityManual` → `<input>` texto; link "Minha cidade não está na lista" só fora do BR.
- Requisições com o padrão `latestRequest` atual (descarta respostas velhas), para estados e cidades.
- `submitLead({ ..., state: codigo || undefined, stateName: nome || undefined, cityManual: cityManual || undefined })`; `StoredLead` grava `state` e `stateName`.

### `src/app/components/PageShell.tsx` (lane G) — `LOC/T14`

No `SiteFooter`, linha pequena: "Localidades: IBGE e Countries States Cities Database (dr5hn), ODbL 1.0" com link `https://github.com/dr5hn/countries-states-cities-database` (`rel="noopener noreferrer"`, `target="_blank"`).

### `src/app/creditos/page.tsx` (lane G) — `LOC/T20`

Server Component estático com `PageShell`: título "Créditos e licenças" e três itens (IBGE; Countries States Cities Database — dr5hn — ODbL 1.0, com link para o repositório e para o texto da licença `https://opendatacommons.org/licenses/odbl/1-0/`; flag-icons — MIT). O rodapé ganha o link "Créditos".

### `src/lib/schemas/lead.ts` e `src/lib/service/lead-service.ts` e `src/app/api/leads/route.ts` (lane G) — `LOC/T8`, `LOC/T9`

- Schema conforme LOC-19 (remove a regra "Estado só se aplica a empresas no Brasil").
- `createLeadService({ leadRepo, localidades })` com `localidades: Pick<LocalidadesService, "listSubdivisions" | "listCities">`; algoritmo:
  1. `subs = await safe(() => localidades.listSubdivisions(pais))` (`null` em erro).
  2. `subs` não vazio → exigir `state ∈ subs` (400 conforme LOC-20); `stateName = subs.find(...).nome`.
  3. `subs` vazio → `state = null`, `stateName = null`.
  4. `subs === null` → `state` do cliente (já validado pelo schema), `stateName` do cliente sanitizado ou `null`.
  5. Cidade: se `state` e não `cityManual` → `cidades = await safe(() => localidades.listCities(pais, state))`; não vazio → exigir casamento normalizado e usar o nome canônico; vazio/null → cidade sanitizada.
  6. BR com `cityManual` → 400 "Selecione a cidade da lista" (o IBGE é completo).
- A rota `/api/leads` injeta `createLocalidadesService()`.

### Agentes — `LOC/T16` (lane F), `LOC/T17` (lane J), `LOC/T18` (lane K)

- `identity.ts`: `IdentityContext` ganha `estadoNome?: string | null` e `pais?: string | null`. Para `pais` ≠ `BR`: sinal `estado` quando `normalizeForMatch(texto)` contém `normalizeForMatch(estadoNome)` ou o código aparece como palavra isolada em maiúsculas (`hasIsolatedUppercaseWord`, já existe). BR: comportamento atual (`findEstado`).
- `researcher.ts`: `locationLabel` e `buildIdentityQuery` usam `estado_nome ?? estado` fora do BR; `ctx` recebe `estadoNome` e `pais`.
- `analyst.ts`: fora do BR, com cidade e (`estado_nome` ou `estado`) → instrução LOC-27.
