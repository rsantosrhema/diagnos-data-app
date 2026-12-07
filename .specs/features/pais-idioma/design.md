# País e Idioma da Empresa Design

**Spec**: `.specs/features/pais-idioma/spec.md`
**Status**: Approved (planejamento; decisões tomadas pelo agente e registradas abaixo, sujeitas a veto do dono)

---

## Architecture Overview

O país entra no cadastro da landing, é validado na borda (Zod `.strict()`), persistido em `leads.pais` e copiado para o `agent_payload` no submit do screener junto com o idioma derivado da lista. No worker, `resolveResearchLocale(payload)` transforma o payload num locale de pesquisa, que o pesquisador usa para montar as queries (templates por idioma) e para enviar `userLocation` ao Exa. O analista recebe uma regra de idioma de saída (pt-BR). Portal e PDF passam a formatar a localização por um helper único.

```mermaid
graph TD
    A[Landing page.tsx + CountrySelect] -->|pais, state?, city| B[/api/public-proxy/leads/]
    B --> C[/api/leads route: leadSchema .strict + superRefine/]
    C --> D[lead-service.createLead]
    D --> E[(leads.pais default 'BR')]
    F[screen-service.submitScreener] -->|lead.pais| G[buildAgentPayload: empresa.pais + empresa.idioma]
    G --> H[(assessment agent_payload)]
    H --> I[analysis worker / orchestrator]
    I --> J[researcher.run]
    J -->|resolveResearchLocale| K[research-locale.ts]
    K --> L[countries.ts]
    K --> M[research-query-templates.ts]
    J -->|query no idioma + userLocation| N[Exa]
    I --> O[analyst: regra pt-BR + concorrentes no país]
    E --> P[location-label.ts]
    P --> Q[DiagnosticPortal / PDF]
```

Fronteiras com as features paralelas (ver "Costuras com F2 e F3" abaixo): F1 cria `countries.ts`, `research-locale.ts` e `research-query-templates.ts`; altera `researcher.ts` só em `buildQueries`, nas opções do `exa.search` e no retorno (`locale`). F2 reescreve o interior do pesquisador consumindo esses helpers. F3 não é afetada além do campo opcional novo em `MarketResearch`.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Constante das UFs | `src/lib/localidades/estados.ts` | Padrão de lista tipada + tupla para `z.enum` (`UF_SIGLAS`); `countries.ts` segue o mesmo formato. |
| Schema do lead | `src/lib/schemas/lead.ts` | Estender com `pais`; `stateSchema` passa a ser opcional e condicionado ao país via `superRefine`. |
| Repositório do lead | `src/lib/repository/lead-repo.ts` | `create`, `findById`, `findByEmail`, `updateLocation` ganham `pais`. |
| Reuso de lead pendente | `src/lib/service/lead-service.ts` | Mesmo fluxo; `updateLocation` passa a gravar `pais` também. |
| Formulário com fallback de cidade | `src/app/page.tsx` | Mantém o fluxo UF → IBGE para BR; adiciona o `CountrySelect` acima de Estado/Cidade. |
| Sanitização de dados não confiáveis | `src/lib/agents/sanitize.ts` (`sanitizeUntrusted`) | Cidade e nome do país antes de query/prompt. |
| `sanitizeLocationPart` | `src/lib/agents/researcher.ts:12` | Reusar para cidade nas queries não-BR. |
| Regra de concorrentes por localização | `src/lib/agents/analyst.ts:234` | Mesmo padrão de `instrucoes.push(...)` para as regras novas. |
| Formatação "Cidade/UF" | `src/components/portal/DiagnosticPortal.tsx:35`, `src/lib/report/report-generator.ts:694`, `src/lib/service/analysis-service.ts:200`, `src/lib/service/admin-service.ts:197` | Quatro cópias da mesma regra; F1 centraliza em `src/lib/geo/location-label.ts`. |
| Opção `userLocation` do Exa | `node_modules/exa-js/dist/index.d.ts:4285` (`userLocation?: string`, "two-letter ISO country code") | Enviar `locale.pais` em toda busca. |

### Integration Points

| System | Integration Method |
| --- | --- |
| Supabase `leads` | Migration `0019_lead_pais.sql`: coluna `pais text not null default 'BR'` + checks. |
| `agent_payload` (jsonb em `assessment_responses`) | Campos novos opcionais `empresa.pais` e `empresa.idioma`; payloads antigos continuam válidos. |
| Exa | `exa.search(query, { ..., userLocation })`. |
| Proxy público | Nenhuma rota nova; `/api/public-proxy/leads` repassa o corpo, que ganha `pais`. Rate limit existente cobre. |

---

## Components

### `countries.ts` (novo)

- **Purpose**: Fonte única dos países aceitos, com nome pt-BR, nome em inglês e idioma predominante.
- **Location**: `src/lib/geo/countries.ts` (sem `server-only`; usado pela landing).
- **Interfaces**:
  - `interface Country { code: PaisCode; nome: string; nomeEn: string; idioma: string }`
  - `type PaisCode` - união literal derivada da lista (`typeof RAW[number]["code"]`).
  - `const DEFAULT_PAIS: PaisCode = "BR"`
  - `const COUNTRIES: readonly Country[]` - Brasil primeiro, depois os demais em ordem alfabética do `nome` (`localeCompare(b, "pt-BR")`).
  - `const PAIS_CODES: [PaisCode, ...PaisCode[]]` - tupla para `z.enum`.
  - `function getCountry(code: string | null | undefined): Country | undefined`
  - `function isPaisCode(value: unknown): value is PaisCode`
  - `const IDIOMA_NOMES: Readonly<Record<string, string>>` - nome pt-BR de cada idioma usado na lista.
  - `function idiomaNome(idioma: string): string` - nome pt-BR; código cru se desconhecido.
  - `function normalizeSearch(text: string): string` - `text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()`.
  - `function searchCountries(query: string): Country[]` - query vazia devolve `COUNTRIES`; senão filtra por `normalizeSearch(nome)`, `normalizeSearch(nomeEn)` ou `code.toLowerCase()` contendo `normalizeSearch(query)`, mais o apelido `"eua"` → `US` (lista `ALIASES: Record<string, PaisCode>` com `eua: "US"`, `usa: "US"`, `uk: "GB"`, `holanda: "NL"`, `inglaterra: "GB"`). Preserva a ordem de `COUNTRIES`.
- **Dependencies**: nenhuma.
- **Reuses**: formato de `src/lib/localidades/estados.ts`.

**Lista de países (76)** - copiar exatamente; `code | nome | nomeEn | idioma`:

| Região | code | nome | nomeEn | idioma |
| --- | --- | --- | --- | --- |
| Américas | BR | Brasil | Brazil | pt-BR |
| Américas | AR | Argentina | Argentina | es |
| Américas | BO | Bolívia | Bolivia | es |
| Américas | CA | Canadá | Canada | en |
| Américas | CL | Chile | Chile | es |
| Américas | CO | Colômbia | Colombia | es |
| Américas | CR | Costa Rica | Costa Rica | es |
| Américas | CU | Cuba | Cuba | es |
| Américas | DO | República Dominicana | Dominican Republic | es |
| Américas | EC | Equador | Ecuador | es |
| Américas | SV | El Salvador | El Salvador | es |
| Américas | US | Estados Unidos | United States | en |
| Américas | GT | Guatemala | Guatemala | es |
| Américas | HN | Honduras | Honduras | es |
| Américas | MX | México | Mexico | es |
| Américas | NI | Nicarágua | Nicaragua | es |
| Américas | PA | Panamá | Panama | es |
| Américas | PY | Paraguai | Paraguay | es |
| Américas | PE | Peru | Peru | es |
| Américas | PR | Porto Rico | Puerto Rico | es |
| Américas | UY | Uruguai | Uruguay | es |
| Américas | VE | Venezuela | Venezuela | es |
| Europa | DE | Alemanha | Germany | de |
| Europa | AT | Áustria | Austria | de |
| Europa | BE | Bélgica | Belgium | nl |
| Europa | BG | Bulgária | Bulgaria | bg |
| Europa | HR | Croácia | Croatia | hr |
| Europa | DK | Dinamarca | Denmark | da |
| Europa | SK | Eslováquia | Slovakia | sk |
| Europa | ES | Espanha | Spain | es |
| Europa | FI | Finlândia | Finland | fi |
| Europa | FR | França | France | fr |
| Europa | GR | Grécia | Greece | el |
| Europa | HU | Hungria | Hungary | hu |
| Europa | IE | Irlanda | Ireland | en |
| Europa | IT | Itália | Italy | it |
| Europa | LU | Luxemburgo | Luxembourg | fr |
| Europa | NO | Noruega | Norway | nb |
| Europa | NL | Países Baixos | Netherlands | nl |
| Europa | PL | Polônia | Poland | pl |
| Europa | PT | Portugal | Portugal | pt-PT |
| Europa | GB | Reino Unido | United Kingdom | en |
| Europa | CZ | República Tcheca | Czech Republic | cs |
| Europa | RO | Romênia | Romania | ro |
| Europa | RU | Rússia | Russia | ru |
| Europa | SE | Suécia | Sweden | sv |
| Europa | CH | Suíça | Switzerland | de |
| Europa | TR | Turquia | Turkey | tr |
| Europa | UA | Ucrânia | Ukraine | uk |
| Ásia | SA | Arábia Saudita | Saudi Arabia | ar |
| Ásia | BD | Bangladesh | Bangladesh | bn |
| Ásia | QA | Catar | Qatar | ar |
| Ásia | CN | China | China | zh |
| Ásia | KR | Coreia do Sul | South Korea | ko |
| Ásia | AE | Emirados Árabes Unidos | United Arab Emirates | ar |
| Ásia | PH | Filipinas | Philippines | en |
| Ásia | HK | Hong Kong | Hong Kong | zh-HK |
| Ásia | IN | Índia | India | en |
| Ásia | ID | Indonésia | Indonesia | id |
| Ásia | IL | Israel | Israel | he |
| Ásia | JP | Japão | Japan | ja |
| Ásia | MY | Malásia | Malaysia | ms |
| Ásia | PK | Paquistão | Pakistan | ur |
| Ásia | SG | Singapura | Singapore | en |
| Ásia | TH | Tailândia | Thailand | th |
| Ásia | TW | Taiwan | Taiwan | zh-TW |
| Ásia | VN | Vietnã | Vietnam | vi |
| África | ZA | África do Sul | South Africa | en |
| África | AO | Angola | Angola | pt-PT |
| África | EG | Egito | Egypt | ar |
| África | MA | Marrocos | Morocco | ar |
| África | MZ | Moçambique | Mozambique | pt-PT |
| África | NG | Nigéria | Nigeria | en |
| África | KE | Quênia | Kenya | en |
| Oceania | AU | Austrália | Australia | en |
| Oceania | NZ | Nova Zelândia | New Zealand | en |

**`IDIOMA_NOMES`** (exato): `pt-BR: "português do Brasil"`, `pt-PT: "português"`, `en: "inglês"`, `es: "espanhol"`, `fr: "francês"`, `de: "alemão"`, `it: "italiano"`, `nl: "neerlandês"`, `da: "dinamarquês"`, `fi: "finlandês"`, `el: "grego"`, `hu: "húngaro"`, `nb: "norueguês"`, `pl: "polonês"`, `cs: "tcheco"`, `ro: "romeno"`, `ru: "russo"`, `sv: "sueco"`, `tr: "turco"`, `uk: "ucraniano"`, `hr: "croata"`, `bg: "búlgaro"`, `sk: "eslovaco"`, `ar: "árabe"`, `bn: "bengali"`, `zh: "chinês"`, `zh-HK: "chinês (Hong Kong)"`, `zh-TW: "chinês (Taiwan)"`, `ko: "coreano"`, `id: "indonésio"`, `he: "hebraico"`, `ja: "japonês"`, `ms: "malaio"`, `ur: "urdu"`, `th: "tailandês"`, `vi: "vietnamita"`. Todo `idioma` da lista de países tem entrada aqui (teste obrigatório).

### `research-query-templates.ts` (novo)

- **Purpose**: Frases de busca por idioma para as quatro seções da pesquisa, usadas fora do Brasil.
- **Location**: `src/lib/agents/research-query-templates.ts`
- **Interfaces**:
  - `type QueryLanguage = "pt" | "en" | "es" | "fr" | "de" | "it" | "nl"`
  - `const QUERY_LANGUAGES: readonly QueryLanguage[]`
  - `function isQueryLanguage(value: string): value is QueryLanguage`
  - `interface QueryTemplate { segmento(segmento: string | null, pais: string): string; faturamento(faturamento: string | null, pais: string): string; porte(funcionarios: string | null, pais: string): string; concorrentes(input: { nome: string; cidade: string | null; pais: string }): string }`
  - `const QUERY_TEMPLATES: Readonly<Record<QueryLanguage, QueryTemplate>>`
- **Formato fixo**: as três primeiras seções são `` `${frase} — ${pais}` ``; concorrentes é `` `${nome} ${termoConcorrentes} ${cidade ? `${cidade}, ` : ""}${pais} ${termoAnalise}` ``. O separador " — " evita preposições de país que variam por idioma ("au Canada", "in den USA").
- **Frases exatas** (`S` = segmento, `F` = faturamento, `N` = funcionários; a variante "sem valor" vale quando o argumento é `null`):

| Idioma | segmento | faturamento (com / sem) | porte (com / sem) | termoConcorrentes / termoAnalise |
| --- | --- | --- | --- | --- |
| pt | `Problemas de maturidade de dados no segmento ${S ?? "de mercado"}` | `Desafios de gestão de dados para empresas com faturamento ${F}` / `Desafios de gestão de dados para empresas por faixa de faturamento` | `Problemas de dados em empresas de ${N} funcionários` / `Problemas de dados em empresas por porte de funcionários` | `concorrentes` / `análise de dados` |
| en | `Data maturity challenges in the ${S ?? "market"} segment` | `Data management challenges for companies with revenue ${F}` / `Data management challenges for companies by revenue range` | `Data problems in companies with ${N} employees` / `Data problems in companies by employee headcount` | `competitors` / `data analytics` |
| es | `Desafíos de madurez de datos en el segmento ${S ?? "de mercado"}` | `Desafíos de gestión de datos para empresas con facturación ${F}` / `Desafíos de gestión de datos para empresas por rango de facturación` | `Problemas de datos en empresas de ${N} empleados` / `Problemas de datos en empresas por número de empleados` | `competidores` / `análisis de datos` |
| fr | `Défis de maturité des données dans le secteur ${S ?? "du marché"}` | `Défis de gestion des données pour les entreprises avec un chiffre d'affaires de ${F}` / `Défis de gestion des données pour les entreprises par tranche de chiffre d'affaires` | `Problèmes de données dans les entreprises de ${N} employés` / `Problèmes de données dans les entreprises par nombre d'employés` | `concurrents` / `analyse de données` |
| de | `Herausforderungen der Datenreife in der Branche ${S ?? "des Marktes"}` | `Herausforderungen im Datenmanagement für Unternehmen mit Umsatz ${F}` / `Herausforderungen im Datenmanagement für Unternehmen nach Umsatzklasse` | `Datenprobleme in Unternehmen mit ${N} Mitarbeitern` / `Datenprobleme in Unternehmen nach Mitarbeiterzahl` | `Wettbewerber` / `Datenanalyse` |
| it | `Sfide di maturità dei dati nel settore ${S ?? "di mercato"}` | `Sfide di gestione dei dati per aziende con fatturato ${F}` / `Sfide di gestione dei dati per aziende per fascia di fatturato` | `Problemi di dati in aziende con ${N} dipendenti` / `Problemi di dati in aziende per numero di dipendenti` | `concorrenti` / `analisi dei dati` |
| nl | `Uitdagingen in datavolwassenheid in de sector ${S ?? "van de markt"}` | `Uitdagingen in databeheer voor bedrijven met een omzet van ${F}` / `Uitdagingen in databeheer voor bedrijven per omzetklasse` | `Dataproblemen bij bedrijven met ${N} medewerkers` / `Dataproblemen bij bedrijven naar aantal medewerkers` | `concurrenten` / `data-analyse` |

- **Dependencies**: nenhuma (funções puras).

### `research-locale.ts` (novo; contrato consumido pela F2)

- **Purpose**: Resolver o locale de pesquisa a partir do payload e gerar a instrução de idioma para prompts.
- **Location**: `src/lib/agents/research-locale.ts`
- **Interfaces**:
  - `interface ResearchLocale { pais: PaisCode; paisNome: string; paisNomeBusca: string; idioma: string; idiomaNome: string; idiomaBusca: QueryLanguage; isBrasil: boolean }`
  - `function resolveResearchLocale(payload: Pick<AgentPayload, "empresa">): ResearchLocale` - importar `AgentPayload` de `@/lib/schemas/agent-payload` (tipo inferido do Zod, que já tem `pais`/`idioma` após T5). Assim T13 compila sem esperar T14, que roda em paralelo; o `AgentPayload` do builder é estruturalmente compatível.
    - `pais` = `empresa.pais` se `isPaisCode`, senão `"BR"`.
    - `idioma` = `empresa.idioma` se for string que casa `/^[a-z]{2,3}(-[A-Z]{2})?$/`, senão `getCountry(pais).idioma`.
    - `idiomaBusca` = prefixo antes do `-` de `idioma` se `isQueryLanguage`, senão `"en"`.
    - `paisNome` = `country.nome`; `paisNomeBusca` = `idiomaBusca === "pt" ? country.nome : country.nomeEn`.
    - `idiomaNome` = `idiomaNome(idioma)`; `isBrasil` = `pais === "BR"`.
  - `function buildResearchLanguageInstruction(locale: ResearchLocale): string` - texto exato:
    - `isBrasil`: `"Pesquise em português do Brasil (pt-BR), priorizando fontes do Brasil. O relatório final é escrito em português do Brasil."`
    - senão: `` `Pesquise em ${idiomaNome} (${idioma}), o idioma predominante do país da empresa (${paisNome}), priorizando fontes locais desse país. Escreva as consultas de busca em ${idiomaNome}. O relatório final é escrito em português do Brasil.` ``
- **Dependencies**: `countries.ts`, `research-query-templates.ts`, tipo `AgentPayload`.
- **Reuses**: -

### Pesquisador (alteração mínima)

- **Purpose**: Montar queries no idioma do país e enviar `userLocation`.
- **Location**: `src/lib/agents/researcher.ts`
- **Mudanças**:
  1. `run(payload)` chama `const locale = resolveResearchLocale(payload)` uma vez.
  2. `buildQueries(payload)` vira `buildQueries(payload, locale)`: se `locale.isBrasil`, executa o corpo atual sem alteração (strings idênticas). Senão, usa `QUERY_TEMPLATES[locale.idiomaBusca]` com `pais = sanitizeLocationPart(locale.paisNomeBusca) ?? locale.paisNomeBusca`, `cidade = sanitizeLocationPart(empresa.cidade)`; a seção `concorrentes` continua só quando `empresa.nome` existe.
  3. `exa.search(query, { type: "auto", numResults: 5, contents: { highlights: true }, userLocation: locale.pais })`.
  4. Retorno ganha `locale: { pais: locale.pais, idioma: locale.idioma, idiomaBusca: locale.idiomaBusca }`.
- **Não muda**: assinatura de `run`, `mapResult`, `buildSection`, chaves de seção. F3 adiciona `options?: { feedback }` depois; F2 reescreve o interior.

### Analista (regras novas)

- **Location**: `src/lib/agents/analyst.ts` (`buildAnalystPrompt`)
- **Mudanças**: `const locale = resolveResearchLocale(payload)`; depois da regra de localização existente:
  - se `locale.idioma !== "pt-BR"`: `` `REGRA: as evidências de mercado podem estar em ${locale.idiomaNome}; escreva todos os campos de saída em português do Brasil, mantendo nomes próprios de empresas como aparecem na fonte.` ``
  - se `!locale.isBrasil` e `empresa.cidade` sanitizada não vazia: `"REGRA: priorize concorrentes que atuam na mesma cidade e país da empresa (campos `cidade` e `pais` em <dados_empresa>); quando o concorrente for de outra cidade ou país, diga isso em `contexto`."`
  - A regra BR atual (`hasLocalizacao`) continua só quando `locale.isBrasil`.
- O texto das regras não interpola dado do usuário além de `idiomaNome` (constante da lista), então não há injection pelo prompt.

### `location-label.ts` (novo)

- **Purpose**: Uma regra única de exibição da localização (portal e PDF) e de montagem do `PdfLocation`.
- **Location**: `src/lib/geo/location-label.ts`
- **Interfaces**:
  - `interface LeadLocationLike { city?: string | null; state?: string | null; pais?: string | null }`
  - `function formatLocationLabel(loc: LeadLocationLike | null | undefined): string | null` - `pais` ausente/nulo = `"BR"`. BR: `"Cidade/UF"` se ambos não vazios após `trim`, senão `null`. Não-BR: `` `${city}, ${getCountry(pais)?.nome ?? pais}` `` se `city` não vazia, senão `null`.
  - `function toPdfLocation(loc: LeadLocationLike | null | undefined): { city: string; state: string | null; pais: string } | undefined` - `undefined` quando `formatLocationLabel` devolve `null`.
- **Dependencies**: `countries.ts`.

### `CountrySelect` (novo)

- **Purpose**: Combobox pesquisável de país, sem dependência nova.
- **Location**: `src/app/components/CountrySelect.tsx` (`"use client"`, default export).
- **Props**: `{ id: string; value: PaisCode | ""; onChange(code: PaisCode): void; error?: string }`.
- **Comportamento**:
  - `<input role="combobox" aria-expanded aria-controls aria-autocomplete="list">` com classe `rd-input` (e `error` quando houver erro), exibindo `getCountry(value)?.nome` quando fechado.
  - Focar/digitar abre `<ul role="listbox">` com `<li role="option" aria-selected>` de `searchCountries(texto)`; lista vazia mostra `<li>` "Nenhum país encontrado".
  - Teclado: `ArrowDown`/`ArrowUp` movem o item ativo (`aria-activedescendant`), `Enter` seleciona, `Escape` fecha e restaura o texto.
  - Clique numa opção chama `onChange(code)` e fecha. `blur` sem seleção restaura o nome do país atual.
  - Erro exibido como `<p className="mt-1 text-xs text-[#b23a34]">`, igual aos outros campos.
- **Reuses**: classes `rd-input`/`rd-label` de `src/app/globals.css`.

### Landing (`page.tsx`) e cliente

- `LeadInput` em `src/lib/api/client.ts` ganha `pais: string` e `state` passa a `string | undefined` (`state?: string`).
- `INITIAL_FORM` ganha `pais: "BR"`. O `CountrySelect` fica antes de Estado/Cidade.
- `handleCountryChange(code)`: grava `pais`, limpa `state` e `city`, zera `municipios`, `cityFallback` e erros de `state`/`city`. Se `code !== "BR"`, `cityFallback` é irrelevante: a Cidade é `<input type="text" id="city">`.
- Render: `pais === "BR"` → blocos atuais de Estado e Cidade; senão → só Cidade em texto livre (placeholder "Cidade da empresa").
- `validate()`: `if (!form.pais) e.pais = "Selecione o país"`; Estado exigido só se `pais === "BR"`; Cidade sempre exigida.
- Submit: `submitLead({ ...form, pais: form.pais, state: form.pais === "BR" ? form.state : undefined, city: form.city.trim() })`. `StoredLead` recebe `pais`.

### Lead (borda, serviço, repositório)

- `src/lib/schemas/lead.ts`: `paisSchema = z.enum(PAIS_CODES, { errorMap: () => ({ message: "Selecione o país" }) })`; `leadSchema` = objeto `.strict()` com `pais: paisSchema.default("BR")`, `state: stateSchema.optional()`, demais campos iguais, seguido de `.superRefine`: BR sem `state` → issue `path: ["state"]`, mensagem `"Informe um estado válido"`; não-BR com `state` → issue `path: ["state"]`, mensagem `"Estado só se aplica a empresas no Brasil"`.
- `src/app/api/leads/route.ts`: passa `pais: parsed.data.pais` e `state: parsed.data.state ?? null` ao serviço.
- `src/lib/service/lead-service.ts`: params `pais?: string` (default `"BR"`) e `state: string | null`; `updateLocation(id, { city, state, pais })` nos dois caminhos de reuso; `create({ ..., pais })`.
- `src/lib/repository/lead-repo.ts`: `LeadRow.pais?: string | null`; `findById`/`findByEmail` selecionam `pais`; `create` aceita `pais?: string` e grava `pais ?? "BR"`; `updateLocation(id, { city: string; state: string | null; pais?: string })` grava `pais ?? "BR"`.

### Payload

- `src/lib/schemas/agent-payload.ts`: `empresa.pais: z.string().nullable().optional()`, `empresa.idioma: z.string().nullable().optional()`.
- `src/lib/screener/agent-payload.ts`: `AgentPayloadInput.location` ganha `pais?: string | null`; interface `AgentPayload.empresa` ganha `pais?: string | null; idioma?: string | null`; o builder grava `pais = location?.pais ?? "BR"` e `idioma = getCountry(pais)?.idioma ?? "pt-BR"`.
- `src/lib/service/screen-service.ts`: as três atribuições de `location` incluem `pais: lead.pais ?? "BR"` (fallback de criação: `"BR"`). `GeneratePdfInput.location` passa a `{ city: string; state: string | null; pais?: string }`.

### Portal e PDF

- `src/lib/dto/portal.ts`: `lead.pais: z.string().nullable().optional()`.
- `src/lib/service/portal-service.ts`: `pais: lead.pais ?? null`.
- `src/components/portal/DiagnosticPortal.tsx`: `formatLocation` local substituída por `formatLocationLabel(lead)`.
- `src/lib/report/report-generator.ts`: `locationLabel` passa a chamar `formatLocationLabel(location)`.
- `src/lib/service/analysis-service.ts` (`resolveLocation`) e `src/lib/service/admin-service.ts` (linha ~197): usam `toPdfLocation(lead)`.

---

## Data Models

### `leads` (migration `supabase/migrations/0019_lead_pais.sql`)

```sql
-- 0019_lead_pais.sql
-- País da empresa (ISO 3166-1 alfa-2). Leads existentes vieram de um
-- formulário só brasileiro: o default 'BR' os cobre sem backfill.
alter table public.leads
  add column pais text not null default 'BR';

alter table public.leads
  add constraint leads_pais_format_check check (pais ~ '^[A-Z]{2}$');

alter table public.leads
  add constraint leads_state_only_br_check check (pais = 'BR' or state is null);
```

A lista de países não vai para o banco: a validação de pertencimento é do Zod na borda, e a lista evolui sem migration.

### `agent_payload.empresa` (jsonb)

```typescript
empresa: {
  nome: string | null;
  porte: string | null;
  segmento: string | null;
  funcionarios: string | null;
  faturamento: string | null;
  cidade?: string | null;
  estado?: string | null;
  pais?: string | null;   // novo: ISO alfa-2
  idioma?: string | null; // novo: BCP-47, snapshot no momento do submit
}
```

### `MarketResearch` (campo opcional novo)

```typescript
locale?: { pais: string; idioma: string; idiomaBusca: string }
```

`marketResearchSchema` (`src/lib/agents/types.ts`) ganha `locale: z.object({ pais: z.string(), idioma: z.string(), idiomaBusca: z.string() }).strict().optional()`. Nenhum campo existente muda (contrato 4).

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| `pais` fora da lista | Zod 400 `{ error: "Dados inválidos", issues: { pais: [...] } }` | Formulário nunca envia isso; cliente adulterado recebe 400. |
| BR sem estado / não-BR com estado | `superRefine` → 400 com `issues.state` | Idem. |
| Corpo sem `pais` (JS antigo em cache) | `default("BR")` | Cadastro funciona como antes. |
| Payload antigo sem `pais`/`idioma` | `resolveResearchLocale` → BR/pt-BR | Pesquisa idêntica à atual. |
| Idioma sem template de query | `idiomaBusca = "en"` | Pesquisa em inglês com o nome do país. |
| Banco recebe `state` com `pais ≠ BR` | Check `leads_state_only_br_check` falha; `lead-service` mapeia para 500 "Erro ao salvar cadastro" | Não deve acontecer (Zod barra antes); defesa em profundidade. |
| Exa ignora `userLocation` | Sem tratamento: é viés, não filtro | Resultados podem incluir outros países; o analista recebe a regra de priorizar o país. |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Valores de segmento/faturamento/porte em pt-BR dentro de queries em outro idioma | `src/lib/agents/researcher.ts:20` | Query mista ("Data maturity challenges in the Saúde segment") perde precisão. | Exa é multilíngue (busca neural); a F2 pode traduzir via LLM usando `buildResearchLanguageInstruction`. Registrado como fora de escopo. |
| F2 reescreve `researcher.ts` e pode perder `userLocation`, o ramo BR legado ou o campo `locale` | `src/lib/agents/researcher.ts` | Regressão silenciosa da F1 depois da mescla. | Testes da F1 em `researcher.test.ts` cobrem os três pontos (PAIS-20, 21, 23, 24); a F2 precisa mantê-los verdes. Listado nas costuras. |
| Regra "Cidade/UF" duplicada em quatro arquivos | `DiagnosticPortal.tsx:35`, `report-generator.ts:694`, `analysis-service.ts:200`, `admin-service.ts:197` | Mudar a regra para países exigiria quatro edições divergentes. | `location-label.ts` centraliza; tasks T21–T24 trocam cada cópia. |
| `screen-service.test.ts`/`smoke-e2e-flow.test.ts` podem comparar o payload com `toEqual` | `src/lib/service/screen-service.test.ts` | Campos novos `pais`/`idioma` quebram asserts antigos. | T14 atualiza esses asserts no mesmo commit (`pais: "BR"`, `idioma: "pt-BR"`). |
| `leadSchema` vira `ZodEffects` por causa do `superRefine` | `src/lib/schemas/lead.ts:18` | Código que usa `leadSchema.shape`/`.extend` quebra. | Grep atual: só `src/app/api/leads/route.ts` usa `leadSchema.safeParse`; T17 confirma com `npm run typecheck`. |
| Critério de predominância contestável (IN, ZA, PH, LU) | `src/lib/geo/countries.ts` | Dono pode discordar. | Decisões listadas no spec com `Confirmed? n`; trocar é editar uma linha da lista. |
| Combobox próprio sem biblioteca | `src/app/components/CountrySelect.tsx` | Acessibilidade e teclado precisam ser testados. | Testes de componente cobrem filtro, teclado, blur e vazio; padrão ARIA 1.2 combobox. |
| Número da migration `0019` pode colidir com outra feature | `supabase/migrations/` | Duas migrations com o mesmo prefixo. | F2/F3 não planejam migration hoje; se planejarem, F1 mescla primeiro e mantém `0019`. |

---

## Costuras com F2 (`deep-research`) e F3 (`agente-juiz`)

| Costura | F1 entrega | F2 deve | F3 deve |
| --- | --- | --- | --- |
| `pais`/`idioma` no payload | `empresa.pais`, `empresa.idioma` (opcionais) | Ler via `resolveResearchLocale`, nunca direto do payload | Pode citar o país nos critérios de relevância do juiz (opcional) |
| `research-locale.ts` | `resolveResearchLocale`, `buildResearchLanguageInstruction`, `ResearchLocale` | Injetar `buildResearchLanguageInstruction(locale)` no prompt do pesquisador; manter `userLocation: locale.pais` e `locale` no retorno | - |
| `research-query-templates.ts` | Templates por idioma | Pode substituir por queries geradas por LLM, desde que o ramo BR legado e os testes da F1 continuem verdes | - |
| `researcher.ts` | Alteração mínima (`buildQueries(payload, locale)`, `userLocation`, `locale`) | Dono da estrutura; rebase sobre F1 | Adiciona `options?: { feedback }` sem mexer no locale |
| `MarketResearch` | Campo opcional `locale` | Não remover | Não remover; `ResearchFeedback` entra no mesmo arquivo (`types.ts`), conflito só textual |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Idioma persistido | Só `pais` em `leads`; `idioma` derivado e gravado no `agent_payload` | Uma fonte de verdade; snapshot por análise. |
| Validação da lista | Zod na borda (lista em TS); banco só valida formato | Lista evolui sem migration. |
| Queries não-BR | Templates estáticos em 7 idiomas; fallback inglês | Determinístico e testável; F2 pode evoluir para LLM. |
| Ramo BR | Código atual intocado | Zero regressão para o público principal. |
| Nome do país na query | pt-BR quando `idiomaBusca = "pt"`, senão nome em inglês | Só temos dois nomes por país; inglês é reconhecido pelo Exa em qualquer idioma. |
| Select pesquisável | Combobox próprio (ARIA 1.2) | Sem dependência nova; segue o estilo `rd-input` do formulário. |
| Formatação de localização | `location-label.ts` único | Remove quatro cópias da regra. |

**Project-level decision:** registrada como `AD-013` em `.specs/STATE.md` (país ISO alfa-2 + idioma BCP-47 derivado de `src/lib/geo/countries.ts`; helpers de locale de pesquisa em `src/lib/agents/research-locale.ts`).
