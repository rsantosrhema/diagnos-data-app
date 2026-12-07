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

**Result**: PASS
**Date**: 2026-12-07
**Diff range**: `origin/dev...HEAD` (T1–T26, 51 arquivos de produção/teste fora de `.specs/`)
**Verifier**: independente (autor ≠ verificador); nenhuma migration aplicada, nenhum serviço real chamado.

### Gate

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 (3 warnings `no-page-custom-font` em `src/app/layout.tsx`, fora do diff) |
| `npm run test` | exit 0: 72 arquivos passam, 1 pulado; 885 testes passam, 1 pulado (o skip já existia) |
| `npm run build` | exit 0 |
| `validate_spec.py pais-idioma` | 0 erros, 0 avisos |
| `validate_tasks.py pais-idioma` | 0 erros, 4 avisos (T2, T3, T10, T26 sem teste, esperado) |

Nenhum teste existente foi removido ou enfraquecido: as linhas removidas nos `*.test.*` só trocam o valor esperado para incluir `pais` (`git diff origin/dev...HEAD -- '*.test.*'`).

### Spec-anchored acceptance criteria

| Req | Resultado esperado do spec | `arquivo:linha` + assertion | Resultado |
| --- | --- | --- | --- |
| PAIS-01 | input mostra "Brasil" | `src/app/page.test.tsx:306` `expect(getPaisInput().value).toBe("Brasil")` | ✅ |
| PAIS-02 | "eua"/"canada"/acento | `src/app/components/CountrySelect.test.tsx:46` (`eua`), `src/lib/geo/countries.test.ts:113,134` | ✅ |
| PAIS-03 | BR primeiro, resto pt-BR | `src/lib/geo/countries.test.ts:46` `COUNTRIES[0].code).toBe("BR")`; `:45-50` ordem | ✅ |
| PAIS-04 | Estado + Cidade no BR | `src/app/page.test.tsx:100-116`, `:379` | ✅ |
| PAIS-05 | sem Estado, Cidade texto vazia | `src/app/page.test.tsx:312-327` | ✅ |
| PAIS-06 | volta ao BR limpa Cidade | `src/app/page.test.tsx:329-340` | ✅ |
| PAIS-07 | "Selecione o país" e sem chamada | só `src/app/components/CountrySelect.test.tsx:117` (prop `error`) e `src/lib/schemas/lead.test.ts:171`; nenhum teste de página | ⚠️ gap (ramo inalcançável pela UI, ver F-04) |
| PAIS-08 | `pais: "CA"`, `state` nulo | `src/app/page.test.tsx:366`, `src/app/api/leads/route.test.ts:143`, `src/lib/service/lead-service.test.ts:355`, `src/lib/repository/lead-repo.test.ts:233` | ✅ |
| PAIS-09 | 400 com `issues.pais` | `src/app/api/leads/route.test.ts:153` `toHaveProperty("pais")` | ✅ |
| PAIS-10 | BR sem state → `issues.state` | `src/lib/schemas/lead.test.ts:67`; `src/app/api/leads/route.test.ts` (mutante M6b morto) | ✅ |
| PAIS-11 | não-BR com state → `issues.state` | `src/app/api/leads/route.test.ts` e `src/lib/schemas/lead.test.ts` (mutante M6 morto) | ✅ |
| PAIS-12 | omitido = BR | `src/lib/schemas/lead.test.ts:156` `expect(data.pais).toBe("BR")` | ✅ |
| PAIS-13 | `updateLocation` com pais, 2 caminhos | `src/lib/service/lead-service.test.ts:355,401-440` | ✅ |
| PAIS-14 | coluna + 2 checks | `supabase/migrations/0019_lead_pais.sql:5-11` conferida por leitura; aplicação fica para o smoke | ✅ (leitura) |
| PAIS-15 | ≥60, 3 regiões, únicos | `src/lib/geo/countries.test.ts:34,37,54-56` | ✅ |
| PAIS-16 | CA en, CH de, BE nl | `src/lib/geo/countries.test.ts:76,80,81` | ✅ |
| PAIS-17 | idioma derivado, sem coluna | `src/lib/screener/agent-payload.test.ts:194`; migration sem `idioma` | ✅ |
| PAIS-18 | payload com pais/idioma | `src/lib/screener/agent-payload.test.ts:193-201`, `src/lib/service/screen-service.test.ts:377-394` | ✅ |
| PAIS-19 | ausente/inválido → BR/pt-BR | `src/lib/agents/research-locale.test.ts:33-35` | ✅ |
| PAIS-20 | queries BR idênticas | `src/lib/agents/researcher.test.ts` (mutante M5 morto por 9 testes); diff de `researcher.ts` não remove linha do ramo BR | ✅ |
| PAIS-21 | queries no idioma | `src/lib/agents/researcher.test.ts:419-427` | ✅ |
| PAIS-22 | fallback inglês | `src/lib/agents/research-locale.test.ts:53-55` (`Japan`) | ✅ |
| PAIS-23 | `userLocation` em toda busca | `src/lib/agents/researcher.test.ts:466,474` | ✅ |
| PAIS-24 | `locale` no MarketResearch | `src/lib/agents/researcher.test.ts:481`, `src/lib/agents/types.test.ts:142-160` | ✅ |
| PAIS-25 | instrução de idioma | `src/lib/agents/research-locale.test.ts:81-90` | ✅ |
| PAIS-26 | regra pt-BR no analista | `src/lib/agents/analyst.test.ts:391,413` | ✅ |
| PAIS-27 | regra cidade/país | `src/lib/agents/analyst.test.ts:400,406,423,430` | ✅ |
| PAIS-28 | sanitização | `src/lib/agents/researcher.test.ts:491` (mutante M18 morto); `src/lib/agents/analyst.test.ts:270-281` | ✅ |
| PAIS-29 | "São Paulo/SP" | `src/lib/geo/location-label.test.ts:6`, `src/components/portal/DiagnosticPortal.test.tsx:229`, `src/lib/report/report-generator.test.ts:429` | ✅ |
| PAIS-30 | "Toronto, Canadá" | `src/lib/geo/location-label.test.ts:21`, `src/components/portal/DiagnosticPortal.test.tsx:270`, `src/lib/report/report-generator.test.ts:475`, `src/lib/service/analysis-service.test.ts:271`, `src/lib/service/admin-service.test.ts:542` | ✅ |
| PAIS-31 | só `pais` novo | `src/lib/dto/portal.test.ts:147-154`, `src/lib/service/portal-service.test.ts:292,301` | ✅ |

Placar: 30/31 com evidência; PAIS-07 sem teste de página porque o ramo não é alcançável.

Edge cases do spec: texto sem correspondência (`CountrySelect.test.tsx:98`), blur restaura (`:105`), `idioma` do payload prevalece (`research-locale.test.ts:65-75`), `sessionStorage` antigo vira BR (`lead-storage.test.ts:54,60`), falha do IBGE (`page.test.tsx:146,169` continuam verdes).

### Discrimination sensor

Cópia isolada (`git worktree add --detach`), suíte `src` inteira por mutante, worktree removido e `git status --porcelain` do real igual ao baseline (vazio). 25 mutantes, 25 mortos, 0 sobreviventes.

| Mutante | Arquivo | Descrição | Morto? |
| --- | --- | --- | --- |
| M1 | `src/lib/geo/countries.ts` | CA com idioma `fr` | ✅ |
| M2 | `src/lib/agents/research-locale.ts` | ignora `empresa.pais` | ✅ |
| M3 | `src/lib/agents/research-locale.ts` | sem fallback `en` | ✅ |
| M4 | `src/lib/agents/researcher.ts` | sem `userLocation` | ✅ |
| M5 | `src/lib/agents/researcher.ts` | BR usa o ramo de template | ✅ |
| M6 / M6b | `src/lib/schemas/lead.ts` | remove cada caso do `superRefine` | ✅ ✅ |
| M7 | `src/lib/schemas/lead.ts` | sem `.default("BR")` | ✅ |
| M8 | `src/lib/service/lead-service.ts` | `updateLocation` sem `pais` (2 caminhos) | ✅ |
| M9 | `src/lib/geo/location-label.ts` | rótulo exige state fora do BR | ✅ |
| M10 | `src/app/page.tsx` | troca de país não limpa a cidade | ✅ |
| M11 | `src/lib/agents/analyst.ts` | regra de idioma sempre presente | ✅ |
| M12 | `src/lib/screener/agent-payload.ts` | idioma fixo pt-BR | ✅ |
| M13 | `src/lib/service/portal-service.ts` | `pais: null` | ✅ |
| M14 | `src/lib/geo/countries.ts` | busca sem normalizar acento | ✅ |
| M15 | `src/app/api/leads/route.ts` | rota não repassa `pais` | ✅ |
| M16 | `src/lib/repository/lead-repo.ts` | `create` grava sempre BR | ✅ |
| M17 | `src/lib/agents/analyst.ts` | sem regra de cidade estrangeira | ✅ |
| M18 | `src/lib/agents/researcher.ts` | cidade sem sanitizar | ✅ |
| M19 | `src/app/page.tsx` | envia state fora do BR | ✅ |
| M20 | `src/lib/lead-storage.ts` | default do storage vazio | ✅ |
| M21 | `src/lib/service/screen-service.ts` | país fixo BR | ✅ |
| M22 | `src/lib/geo/countries.ts` | BR por último | ✅ |
| M23 | `src/lib/agents/research-locale.ts` | ignora idioma do payload | ✅ |
| M24 | `src/lib/agents/researcher.ts` | remove query de concorrentes | ✅ |

### Pontos abertos do desenvolvedor

1. `marketResearchSchema` (`src/lib/agents/types.ts:37`): **não é bug**. `grep -rn marketResearchSchema src` mostra uso só em `*.test.ts` e na inferência do tipo `MarketResearch`; o pipeline real (`orchestrator.ts`, `analysis-service.ts`, `market-insights-repo.ts`) passa o objeto sem `parse` e persiste `research` como `unknown`. O relatório de leads fora do BR não quebra. O `empresa` do schema já divergia do retorno antes da feature (`cidade`/`estado` entravam via spread). Melhoria F-05.
2. `managerPortalDTOSchema` sem `phone` (`src/lib/dto/portal.ts:61`): **não é bug**. Em `origin/dev` o schema também não declara `phone`; `phone` entra em `portal-service.ts:203` e `stripPii` o remove. O schema só é usado em testes. Melhoria F-06.
3. `lead-repo.create` com `state?: string | null` (`src/lib/repository/lead-repo.ts:66`): **não é bug**. `?? null` mantém o comportamento, a rota exige `state` por BR no Zod, e o check `leads_state_only_br_check` do banco garante o invariante.
4. PAIS-07 com combobox que nunca emite vazio: **não é bug de runtime, é requisito vazio**. O guard `!form.pais` em `src/app/page.tsx:88` é inalcançável e não tem teste. Melhoria F-04.

### Achados

Bloqueantes: nenhum.

Melhorias (ordem de severidade):

- **F-01 (média)** `src/app/page.tsx:73`, `src/app/components/CountrySelect.tsx:41`: escolher o país que já está selecionado limpa Estado e Cidade. Cenário: BR, SP, Campinas preenchidos; o lead abre País e clica "Brasil" de novo; `handleCountryChange` zera `state`, `city` e `municipios`. Correção: no início de `handleCountryChange` em `src/app/page.tsx`, adicionar `if (code === form.pais) return;`. Teste novo em `src/app/page.test.tsx`: preencher estado e cidade BR, reescolher "Brasil", esperar Estado e Cidade mantidos.
- **F-02 (média)** `src/app/components/CountrySelect.tsx:36,63`: Enter num campo recém-focado seleciona a primeira opção, e `onFocus` abre a lista com `activeIndex = 0`. Cenário: lead escolheu Canadá, digitou "Toronto", volta com Shift+Tab ao País e aperta Enter para enviar; seleciona Brasil e (sem F-01) limpa a cidade. Correção: em `openList`, iniciar `activeIndex` no índice do país selecionado (`Math.max(0, options.findIndex(c => c.code === value))` quando `text === ""`) e, no `Enter`, só chamar `select` se o usuário tiver movido o cursor ou digitado (`query !== ""` ou flag `touched`); caso contrário não chamar `preventDefault`.
- **F-03 (baixa, acessibilidade)** `src/app/components/CountrySelect.tsx:95-125`: (a) `aria-controls` aponta para `#pais-listbox` que não existe com a lista fechada: usar `aria-controls={open ? listId : undefined}`; (b) `<ul role="listbox">` sem nome: adicionar `aria-labelledby` ligando ao `<label>` (dar `id={`${id}-label`}` ao label); (c) "Nenhum país encontrado" é `<li>` sem `role="option"`, filho inválido de listbox: usar `role="option" aria-disabled="true"`; (d) `aria-selected` marca a opção ativa e não a selecionada: usar `aria-selected={country.code === value}` e deixar a ativa só em `aria-activedescendant`; (e) seta para baixo além da área visível (`max-h-60`) não rola: no `useEffect` sobre `activeIndex`, chamar `document.getElementById(...)?.scrollIntoView({ block: "nearest" })`.
- **F-04 (baixa)** `src/app/page.tsx:88` e spec PAIS-07: o guard não é alcançável pela UI e a matriz do `validation.md` §1 aponta um teste de página que não existe. Correção: ou remover a linha 88 e reescrever PAIS-07 no spec como "o servidor rejeita `pais` ausente de lista com 400 `issues.pais`" (já testado em `route.test.ts:147`), ou manter o guard como defesa e marcar PAIS-07 como "defensivo, sem teste de UI".
- **F-05 (baixa)** `src/lib/agents/types.ts:37-48`: `marketResearchSchema.empresa` não declara `cidade`, `estado`, `pais`, `idioma`, que o `researcher` devolve; hoje inócuo (schema só em testes). Se algum dia o schema for usado em runtime (F2/F3) o `.strict()` rejeita o retorno do próprio researcher para qualquer lead. Correção: acrescentar `cidade`, `estado`, `pais`, `idioma` como `z.string().nullable().optional()` em `empresa`, e um teste em `src/lib/agents/types.test.ts` que parseia a saída de `createResearcherAgent().run` com payload CA. Avisar a F2/F3 na integração.
- **F-06 (baixa)** `src/lib/dto/portal.ts:61`: `managerPortalDTOSchema` omite `phone` que `getForManager` devolve (pré-existente, inócuo). Correção: acrescentar `phone: z.string()` ao `.extend` e ajustar `src/lib/dto/portal.test.ts:242-275`.
- **F-07 (baixa)** `src/lib/agents/researcher.ts:35-41`: `nome` da empresa entra na query de concorrentes sem `sanitizeLocationPart` (igual ao ramo BR, que a feature não pode mudar). Fora do ramo BR dá para sanitizar sem quebrar PAIS-20: passar `nome: sanitizeLocationPart(nome) ?? nome` ao `template.concorrentes`.
- **F-08 (baixa)** `src/lib/agents/research-locale.ts:30-33`: se o payload tem `pais: "BR"` e `idioma` divergente (ex.: `"en"`), o analista recebe a regra "evidências em inglês" enquanto as queries saem em português. Caso só ocorre com payload adulterado; opcional: aplicar o `idioma` do payload só quando `pais !== "BR"`.

### Revisão de arquitetura e segurança (AGENTS.md §7–§12)

Sem achados. `leadSchema` segue `.strict()` com `pais` por `z.enum(PAIS_CODES)`; rota `/api/leads` não mudou a verificação de chave; erros 400 usam `issues` achatados; nenhuma env nova; `countries.ts`, `location-label.ts`, `research-locale.ts` e `research-query-templates.ts` são puros, com named exports; nenhum dado do lead entra nas linhas `REGRA:` do analista; `idioma` do payload só passa por regex BCP-47 antes de entrar em prompt; ramo BR do `researcher.ts` sem diff de string; só `location-label.ts` formata `Cidade/UF` (`grep` em `src` confirma); migration sem dado sensível e igual em estilo à 0018 (não idempotente, como ela).

Checklist de DoD (§12): lint/build/test verdes; nada em `main`; migration `0019` criada e **não aplicada** (checkbox da T2 aberto de propósito); verificação na URL dev e smoke real ficam para a integração.
