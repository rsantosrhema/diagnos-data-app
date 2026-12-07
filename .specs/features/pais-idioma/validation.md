# Validation Plan — `pais-idioma`

**Spec**: `.specs/features/pais-idioma/spec.md` · **Design**: `.specs/features/pais-idioma/design.md` · **Tasks**: `.specs/features/pais-idioma/tasks.md`

Este arquivo é o plano de validação escrito no planejamento. Depois do Execute, o Verifier (autor ≠ verificador) preenche a seção "Validation" no fim, com veredito, evidência `arquivo:linha` e resultado do sensor de discriminação. Até lá o veredito fica pendente.

---

## 1. Matriz de testes por requisito

Cada linha diz qual teste prova o AC, em que arquivo, e qual valor o teste precisa afirmar (valor do spec, não da implementação).

| Req | O que provar | Teste (arquivo) | Valor esperado | Task |
| --- | --- | --- | --- | --- |
| PAIS-01 | País abre com Brasil | `src/app/components/CountrySelect.test.tsx`, `src/app/page.test.tsx` | input mostra "Brasil" | T15, T25 |
| PAIS-02 | Filtro por nome/código sem acento e caixa | `src/lib/geo/countries.test.ts`, `CountrySelect.test.tsx` | "canada"→CA; "eua"/"us"/"Estados"→US | T1, T15 |
| PAIS-03 | Ordem: Brasil + alfabética pt-BR | `countries.test.ts` | `COUNTRIES[0].code === "BR"`; resto ordenado por `localeCompare(…, "pt-BR")` | T1 |
| PAIS-04 | BR mostra Estado + Cidade (IBGE) | `src/app/page.test.tsx` | select `#state` e `#city` presentes; testes atuais de UF verdes | T25 |
| PAIS-05 | Não-BR oculta Estado e Cidade vira texto | `page.test.tsx` | sem `#state`; `#city` é `input`; valor vazio | T25 |
| PAIS-06 | Voltar para BR limpa Cidade | `page.test.tsx` | `#state` volta, `#city` vazio | T25 |
| PAIS-07 | Sem país não envia | `page.test.tsx` | "Selecione o país"; `submitLead` não chamado | T25 |
| PAIS-08 | `pais` enviado e persistido; `state` nulo fora do BR | `page.test.tsx`, `route.test.ts`, `lead-service.test.ts`, `lead-repo.test.ts` | corpo com `pais: "CA"` sem `state`; serviço com `state: null`; insert com `pais: "CA", state: null` | T25, T17, T12, T6 |
| PAIS-09 | `pais` fora da lista → 400 | `src/lib/schemas/lead.test.ts`, `src/app/api/leads/route.test.ts` | 400, `issues.pais` presente | T17 |
| PAIS-10 | BR sem `state` → 400 | `lead.test.ts`, `route.test.ts` | `issues.state` presente | T17 |
| PAIS-11 | Não-BR com `state` → 400 | `lead.test.ts`, `route.test.ts` | `issues.state` presente | T17 |
| PAIS-12 | Sem `pais` = BR | `lead.test.ts` | `data.pais === "BR"` | T17 |
| PAIS-13 | Reuso de lead pendente grava país | `lead-service.test.ts` | `updateLocation(id, { city, state: null, pais: "CA" })` nos dois caminhos | T12 |
| PAIS-14 | Coluna e checks no banco | smoke manual (§4, passo 1) | `pais = 'BR'` em linhas antigas; insert `pais='CA', state='SP'` falha | T2 |
| PAIS-15 | ≥60 países, 3 regiões, campos completos | `countries.test.ts` | `length >= 60`; ≥15 Américas, ≥15 Europa, ≥10 Ásia; códigos únicos | T1 |
| PAIS-16 | Predominância em países bilíngues | `countries.test.ts` | CA→`en`, CH→`de`, BE→`nl` | T1 |
| PAIS-17 | Idioma derivado, sem coluna | `agent-payload.test.ts` (builder) + review | `idioma` vem de `getCountry`; migration sem coluna `idioma` | T14, T2 |
| PAIS-18 | Payload com `pais`/`idioma` | `src/lib/screener/agent-payload.test.ts`, `screen-service.test.ts` | CA→`pais: "CA", idioma: "en"`; antigo→`BR`/`pt-BR` | T14, T18 |
| PAIS-19 | Payload antigo/inválido → BR | `src/lib/agents/research-locale.test.ts` | `pais: "BR", idioma: "pt-BR"` para ausente e `"ZZ"` | T13 |
| PAIS-20 | Queries BR idênticas | `src/lib/agents/researcher.test.ts` | strings literais atuais (com e sem cidade/UF) | T19 |
| PAIS-21 | Queries no idioma com template | `research-query-templates.test.ts`, `researcher.test.ts` | CA: `"Data maturity challenges in the X segment — Canada"`; MX em espanhol | T4, T19 |
| PAIS-22 | Fallback inglês | `research-locale.test.ts`, `researcher.test.ts` | JP→`idiomaBusca: "en"`, queries com "Japan" | T13, T19 |
| PAIS-23 | `userLocation` em toda busca | `researcher.test.ts` | `objectContaining({ userLocation: "CA" })` nas 4 chamadas; `"BR"` no antigo | T19 |
| PAIS-24 | `locale` no `MarketResearch` | `types.test.ts`, `researcher.test.ts` | `{ pais, idioma, idiomaBusca }`, schema `.strict()` | T7, T19 |
| PAIS-25 | Instrução de idioma para prompt | `research-locale.test.ts` | texto BR exato; CA contém "inglês (en)", "Canadá", "português do Brasil" | T13 |
| PAIS-26 | Analista escreve em pt-BR | `src/lib/agents/analyst.test.ts` | CA: contém "podem estar em inglês" e "português do Brasil"; BR: não contém | T20 |
| PAIS-27 | Concorrentes na cidade/país | `analyst.test.ts` | CA com cidade: regra "mesma cidade e país"; sem cidade: ausente | T20 |
| PAIS-28 | Sanitização de cidade/país | `researcher.test.ts`, review do `analyst.ts` | cidade com `\n`/controle sai numa linha; regras do analista não interpolam dado do lead | T19, T20 |
| PAIS-29 | BR continua "Cidade/UF" | `location-label.test.ts`, `report-generator.test.ts`, `DiagnosticPortal.test.tsx` | "São Paulo/SP" | T11, T21, T24 |
| PAIS-30 | Não-BR "Cidade, País" | `location-label.test.ts`, `report-generator.test.ts`, `DiagnosticPortal.test.tsx`, `analysis-service.test.ts`, `admin-service.test.ts` | "Toronto, Canadá"; `location: { city: "Toronto", state: null, pais: "CA" }` | T11, T21–T24 |
| PAIS-31 | DTO expõe só `pais` | `portal.test.ts`, `portal-service.test.ts` | `lead.pais` aceito; chave extra rejeitada | T9, T16 |

Edge cases do spec:

| Edge case | Teste | Task |
| --- | --- | --- |
| Texto sem correspondência mostra "Nenhum país encontrado" | `CountrySelect.test.tsx` | T15 |
| Blur sem seleção restaura o país | `CountrySelect.test.tsx` | T15 |
| IBGE falha com BR mantém fallback | `page.test.tsx` (teste atual continua verde) | T25 |
| `idioma` do payload prevalece se válido | `research-locale.test.ts` | T13 |
| Lead antigo no `sessionStorage` vira BR | `lead-storage.test.ts` | T8 |

---

## 2. Gates automáticos

| Momento | Comando | Critério |
| --- | --- | --- |
| Antes do primeiro gate | `npm ci` | `node_modules/.bin/vitest` existe |
| Baseline (antes de T1) | `npm run test` | registrar N testes passando; contagem final ≥ N + testes novos |
| Fim de cada task | `npx vitest run <Test file>` | verde |
| Fim de cada fase | `npm run typecheck && npm run lint && npm run test && npm run build` | 0 erro de tipo, 0 erro de lint, todos os testes verdes, build ok |
| Estrutura | `python3 .claude/skills/tlc-spec-driven/scripts/validate_spec.py pais-idioma` e `validate_tasks.py pais-idioma` | 0 erros |
| Fechamento | `python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py pais-idioma` | PASS depois que o Verifier preencher a seção final |

---

## 3. Checklist de code review

Segurança e borda (AGENTS §8, §9):

- [ ] `leadSchema` continua `.strict()`; `pais` validado contra a lista (`z.enum(PAIS_CODES)`), não só por regex.
- [ ] Rota `/api/leads` continua verificando `INTERNAL_API_KEY` antes de ler o corpo; resposta 400 usa `flatten().fieldErrors`, sem `ZodError` cru.
- [ ] Nenhum dado do lead (cidade, nome da empresa) é interpolado no texto das linhas `REGRA:` do analista; regras citam campos de `<dados_empresa>` (achado A-3 da `localizacao-concorrentes`).
- [ ] Cidade passa por `sanitizeLocationPart`/`sanitizeUntrusted` antes de entrar na query.
- [ ] Nenhuma chamada de rede nova no browser; `countries.ts` é estático.
- [ ] Migration roda em banco vazio e não tem dado sensível.

Arquitetura e contratos (AGENTS §7, §10; costuras):

- [ ] `countries.ts` sem `server-only` (usado na landing) e sem `process.env`.
- [ ] `research-locale.ts` e `research-query-templates.ts` são puros (sem I/O), com named exports.
- [ ] `researcher.ts`: diff restrito a `buildQueries(payload, locale)`, `userLocation` e `locale` no retorno; assinatura de `run` inalterada.
- [ ] `MarketResearch`: nenhum campo existente renomeado/removido; só `locale?` novo.
- [ ] `AgentPayload`: `pais`/`idioma` opcionais e nulos aceitos (payload antigo valida).
- [ ] Ramo BR das queries: diff de strings zero (comparar com `git show origin/dev:src/lib/agents/researcher.ts`).
- [ ] Uma única regra de rótulo de localização (`location-label.ts`); nenhuma cópia "Cidade/UF" sobrando: `grep -rn '\${city}/\${state}' src` só em `location-label.ts`.
- [ ] Tipos inferidos de schemas onde existe schema; sem `any`; `import type` para tipos.

Qualidade de testes:

- [ ] Nenhum teste existente removido, `.skip` ou com assert enfraquecido; asserts atualizados só acrescentam `pais`/`idioma`.
- [ ] Testes afirmam valores do spec (strings exatas de query, "Toronto, Canadá", "Selecione o país"), não valores lidos da implementação.
- [ ] Dados de teste da lista: CA, CH, BE, JP, MX, PT cobertos.

Sensor de discriminação (Verifier, em cópia isolada, nunca `git stash`): mutantes mínimos que os testes devem matar:

| Mutante | Teste que deve falhar |
| --- | --- |
| `CA` com `idioma: "fr"` na lista | `countries.test.ts` (PAIS-16) |
| `resolveResearchLocale` ignora `empresa.pais` (sempre BR) | `research-locale.test.ts`, `researcher.test.ts` |
| `idiomaBusca` sem fallback (devolve `"ja"`) | `research-locale.test.ts` (PAIS-22) |
| remover `userLocation` do `exa.search` | `researcher.test.ts` (PAIS-23) |
| ramo BR usa o template `pt` | `researcher.test.ts` (PAIS-20) |
| `superRefine` sem o caso não-BR com `state` | `lead.test.ts`, `route.test.ts` (PAIS-11) |
| `pais` sem `.default("BR")` | `lead.test.ts` (PAIS-12) |
| `updateLocation` sem `pais` | `lead-service.test.ts` (PAIS-13) |
| `formatLocationLabel` exige `state` para não-BR | `location-label.test.ts` (PAIS-30) |
| `handleCountryChange` não limpa a cidade | `page.test.tsx` (PAIS-05) |
| analista sempre adiciona a regra de idioma | `analyst.test.ts` (PAIS-26) |

---

## 4. Roteiro de teste manual / smoke local

Pré-requisitos: Supabase local (Docker) com migrations aplicadas até `0019`, `.env.local` apontando para o Supabase local, `EXA_API_KEY` e LLM configurados para o passo 5, `npm run dev`.

1. **Banco** (PAIS-14): `select pais, state from leads limit 5;` → linhas antigas com `BR`. `insert into leads (name, email, role, pais, state) values ('t','t@x.com','CEO','CA','SP');` → falha em `leads_state_only_br_check`. `... pais = 'ca' ...` → falha em `leads_pais_format_check`.
2. **Landing BR** (PAIS-01, 03, 04): abrir `http://localhost:3000/`. País mostra "Brasil". Estado e Cidade como antes. Escolher SP → municípios carregam. Cadastrar e conferir `leads.pais = 'BR'`, `state = 'SP'`.
3. **Landing exterior** (PAIS-02, 05, 06, 07, 08): novo e-mail. Digitar "cana" no País → "Canadá"; escolher. Estado some, Cidade vira texto. Enviar sem cidade → "Informe a cidade". Digitar "Toronto", enviar. Conferir `leads.pais = 'CA'`, `state is null`, `city = 'Toronto'`. Testar teclado (setas, Enter, Esc) e "zzz" → "Nenhum país encontrado". Voltar para Brasil → Estado volta, Cidade vazia.
4. **API direta** (PAIS-09, 10, 11, 12): com `curl` em `/api/public-proxy/leads`: `pais: "XX"` → 400 `issues.pais`; `pais: "CA", state: "SP"` → 400 `issues.state`; corpo sem `pais` com `state: "SP"` → 201 e `pais = 'BR'`.
5. **Screener e relatório** (PAIS-18 a 27): completar `/diagnostico` com o lead CA. Conferir no banco `agent_payload->'empresa'` com `"pais": "CA", "idioma": "en"`. No `/admin`, "Gerar relatório" para o lead CA. Em `analysis_job_logs`/logs do worker, conferir as quatro queries em inglês com "Canada" (concorrentes com "Toronto, Canada"). Abrir o PDF e o portal: textos em pt-BR e localização "Toronto, Canadá".
6. **Regressão BR** (PAIS-20, 29): gerar relatório de um lead BR antigo (sem `pais` no payload). Queries iguais às de antes (comparar com um log anterior ou com o teste de regressão) e "Cidade/UF" no PDF/portal.
7. **Idioma sem template** (PAIS-22): lead com País "Japão" → queries em inglês com "Japan" e `userLocation: "JP"` (via log ou teste unitário se a Exa não for usada).

Critério de aceite do smoke: passos 1–6 OK; o passo 7 pode ser coberto só pelo teste unitário.

---

## 5. Riscos de mescla a verificar depois de F2 e F3

- Depois da F2: os testes da F1 em `researcher.test.ts` (PAIS-20, 21, 22, 23, 24) continuam verdes, e o prompt do pesquisador da F2 contém `buildResearchLanguageInstruction(locale)`.
- Depois da F3: `MarketResearch.locale` continua no schema; o retry do pesquisador mantém o mesmo locale.

---

## Validation

**Result**: PENDING — plano de validação; o Verifier preenche veredito, evidência `arquivo:linha` e resultado do sensor após o Execute.
