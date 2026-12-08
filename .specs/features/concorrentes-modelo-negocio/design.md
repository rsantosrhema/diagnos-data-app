# Concorrentes por modelo de negócio — Design

**Spec**: `.specs/features/concorrentes-modelo-negocio/spec.md`
**Contrato**: `execution-plan.md` §1.3 (`perfil_negocio`), §1.5 (seção `concorrentes_similares`, `referencias_mercado`), §1.8 (`siteHost`).

## Fluxo no pesquisador

```
payload.perfil_negocio (confirmada|provavel)?
 ├─ sim ─► query  = buildProfileCompetitorsQuery(payload, locale)          (lane F)
 │         search(query, { type:"auto", category:"company", numResults:8,
 │                         userLocation: locale.pais, excludeDomains:[host],
 │                         contents:{ highlights:true } })                 → seção "concorrentes"
 │         findSimilar(site, { numResults:8, excludeSourceDomain:true,
 │                             category:"company", contents:{ highlights:true } }) → seção "concorrentes_similares"
 │         filtro: host(result.url) !== host
 └─ não ─► query atual buildCompetitorsQuery(payload, locale, status)       → seção "concorrentes" (sem findSimilar)
```

As duas chamadas rodam em paralelo no mesmo ponto onde hoje roda `addCompetitors()`. Cada uma passa por `budget.takeSearch()` e `withDeadline`.

## Componentes

### `src/lib/agents/research-queries.ts` (lane F) — parte de concorrentes

```ts
export function buildProfileCompetitorsQuery(payload: AgentPayload, locale: ResearchLocale): string | null;
```

- `null` quando não há `payload.perfil_negocio` ou a identidade não é `confirmada`/`provavel`.
- Partes (todas por `sanitizeQueryPart`, ver `researcher.ts`; mover essa função para `research-queries.ts` e exportá-la — o `researcher.ts` passa a importá-la na lane J): `tipo = tipos_concorrente[0]`, `oferta = o_que_vende.slice(0, 2)`, `publico = clientes_alvo`, `regiao = estado_nome ?? estado` (sem cidade), `pais = locale.paisNomeBusca`.
- Template por idioma: `QUERY_TEMPLATES[locale.idiomaBusca].concorrentesPerfil({ tipo, oferta, publico, regiao, pais })`.
- PT: `${tipo} que vendem ${oferta.join(" e ")} para ${publico} em ${regiao ? `${regiao}, ` : ""}${pais}`. EN: `${tipo} selling ${oferta.join(" and ")} to ${publico} in ${regiao ? `${regiao}, ` : ""}${pais}`. Demais idiomas: mesma estrutura, traduzida no template.
- Resultado cortado em 200 caracteres na última palavra.

### `src/lib/agents/research-query-templates.ts` (lane F)

`QueryTemplate` ganha `concorrentesPerfil(input: { tipo: string; oferta: string[]; publico: string; regiao: string | null; pais: string }): string` para os 7 idiomas.

### `src/lib/agents/researcher.ts` (lane J) — `CONC/T3`

- `ResearcherDeps.exa`: `Pick<Exa, "search"> & Partial<Pick<Exa, "findSimilar">>`.
- `addCompetitors()` passa a escolher o caminho conforme o fluxo acima. `host = siteHost(perfil.site ?? payload.empresa.site ?? "")`.
- Nova função interna `similar(site)`: igual a `search()` (orçamento, deadline, `descartar`), chamando `deps.exa.findSimilar`. Sem `findSimilar` → `{ ok: false, error: "findSimilar indisponível" }` sem consumir orçamento.
- Filtro do próprio domínio aplicado nas duas seções antes de `seenUrls`.
- Sugestão do juiz para a chave `concorrentes` continua substituindo a query textual (regra atual com `carriesCompanyName`).

### `src/lib/agents/analyst.ts` (lane K) — `CONC/T4`

- `ANALYST_JSON_EXAMPLE` e `ANALYST_OUTPUT_SCHEMA_HINT` ganham `referencias_mercado` (mesma forma de `contexto_concorrentes`).
- Instruções novas: (1) `contexto_concorrentes` = concorrentes diretos: mesmo modelo de negócio e mesmo público do `<perfil_negocio>`; (2) `referencias_mercado` = empresas líderes ou similares de outro porte, região ou modelo adjacente; (3) copie URLs só das seções `concorrentes` e `concorrentes_similares`; (4) nunca inclua a própria empresa; (5) priorize diretos na mesma UF/estado e diga no `contexto` quando for de outra região.
- Pós-processamento puro exportado `postProcessCompetitors(analysis, { siteHost: string | null; nomes: string[] }): MarketAnalysis` aplicando CONC-10..12 (`nomes` = nome do lead, razão social e nome fantasia, comparados com `normalizeForMatch`).

### `src/lib/agents/writer.ts` e `src/lib/agents/commercial.ts` (lane K) — `CONC/T5`

Os blocos de concorrentes viram dois subtítulos: "### Concorrentes diretos" e "### Referências de mercado" (este omitido se vazio).

### `src/lib/report/report-generator.ts` (lane M) — `CONC/T6`

Depois dos diretos (até 2, layout atual), bloco "Referências de mercado" com até 2 linhas `nome — contexto` (fonte do corpo, `wrap: false`). Testar com 4 + 4 itens e textos no máximo (300 caracteres): contagem de páginas igual à do baseline com 4 diretos.

### `src/components/portal/CompetitorsGrid.tsx` e `DiagnosticPortal.tsx` (lane M) — `CONC/T7`

`CompetitorsGrid` recebe `{ diretos: PortalCompetitor[]; referencias: PortalCompetitor[] }` e renderiza dois grupos com os títulos do spec; `DiagnosticPortal` passa `analysis.contexto_concorrentes` e `analysis.referencias_mercado ?? []`.
