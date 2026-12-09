# Localização no formulário inicial — Verification Report

**Verdict**: **FAIL (defeito de integração real)** — 29/29 requisitos têm teste automatizado verde, mas o **smoke real mostra que estado/cidade de países fora do Brasil não funcionam**: `GET /api/localidades?pais=US|AR` devolve `{"subdivisoes":[]}` (esperado: 60 e 24). O Brasil (IBGE) funciona. Causa isolada e correção validada numa cópia (ver §5 B1).
**Verifier**: independente · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

Gate: typecheck 0 · lint 0 · test 1874 passed / 5 skipped / 0 failed · build 0 (ver `formulario-perfil-negocio/verification.md` §1). Os testes passam porque o pacote `@countrystatecity/countries` é sempre mockado (`deps.csc`).

## 1. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 bandeira SVG + nome PT | LOC-01 | `app/components/CountrySelect.test.tsx:183,194` | PASS |
| 2 `COUNTRIES`, Brasil primeiro, busca PT/EN/código/aliases | LOC-02 | `lib/geo/countries.test.ts:34,80,100,163`; `CountrySelect.test.tsx:31,43` | PASS |
| 3 escolher país busca `?pais=` e mostra Estado | LOC-03 | `app/page.test.tsx:511`, `:393`; `lib/api/localidades-client.test.ts:85,99` | PASS (mock) · **FAIL no real** (B1) |
| 4 opção `"{código} — {nome}"`, busca por código/nome | LOC-04 | `SearchableCombobox.test.tsx:108,118`; `page.test.tsx:511` | PASS |
| 5 cidades ao escolher estado, ≤ 50 visíveis | LOC-05 | `SearchableCombobox.test.tsx:129`; `page.test.tsx:511` | PASS (mock) · **FAIL no real** (B1) |
| 6 país/estado limpam dependentes | LOC-06 | `page.test.tsx:546,171` | PASS |
| 7 lista de estados vazia → esconde estado, cidade livre | LOC-07 | `page.test.tsx:401` | PASS |
| 8 cidades falham/vazias → texto livre | LOC-08 | `page.test.tsx:219,246` | PASS |
| 9 link "Minha cidade não está na lista" + `cityManual` | LOC-09 | `page.test.tsx:560,590` | PASS |
| 10 País+Estado lado a lado ≥ 768 px | LOC-10 | `page.test.tsx:600` (classes `md:grid-cols-2`; jsdom não mede largura) | PASS (estrutural) |
| 11 ARIA combobox/listbox, teclado | LOC-11 | `SearchableCombobox.test.tsx:29,49,69,81`; `CountrySelect.test.tsx:98,146` | PASS |
| 12 rodapé com atribuição ODbL + `/creditos` | LOC-12 | `app/components/PageShell.test.tsx:13`; `app/creditos/page.test.tsx:40` | PASS |
| 12a `/creditos` lista IBGE, dr5hn (ODbL), flag-icons (MIT) | LOC-29 | `app/creditos/page.test.tsx:14` | PASS |
| 13 rota `?pais=XX` → subdivisões ordenadas, BR = `ESTADOS` | LOC-13 | `service/localidades-service.test.ts:183,198`; `api/localidades/route.test.ts:132` | PASS (mock) · **FAIL no real** (B1) |
| 14 `?pais&estado` → cidades; BR IBGE com fallback no pacote | LOC-14 | `localidades-service.test.ts:224,268,280` | PASS (mock) · **FAIL no real** (B1) |
| 15 `?uf=SP` → `{municipios}` | LOC-15 | `api/localidades/route.test.ts:99` | PASS |
| 16 400 inválido, 502 fonte indisponível | LOC-16 | `route.test.ts:151-225`; `localidades-service.test.ts:242,255,293` | PASS (mock) — ver B1: o pacote real **não lança**, devolve `[]` |
| 17 cache 24 h, 300 chaves | LOC-17 | `localidades-service.test.ts:311,323,336,356` | PASS |
| 18 cliente não importa o pacote | LOC-18 | `api/localidades/route.test.ts:300` (varre imports de `src/app/**`, `src/components/**`) | PASS |
| 19 `leadSchema`: `state`, `stateName`, `cityManual` | LOC-19 | `schemas/lead.test.ts:78,185`; `api/leads/route.test.ts:158` | PASS |
| 20 estado da lista, `state_name` canônico | LOC-20 | `service/lead-service.test.ts:502` | PASS (mock) · efeito real ver B1 |
| 21 cidade da lista / `cityManual` | LOC-21 | `lead-service.test.ts` (grupo "validação de localidade (LOC-20..23)"); `api/leads/route.test.ts:76-242` | PASS |
| 22 fonte falha → aceita sanitizado | LOC-22 | idem | PASS |
| 23 país sem subdivisões → `state = null` | LOC-23 | idem | PASS — **é exatamente o que o B1 aciona para todo país não-BR** |
| 24 `agent_payload.empresa.estado`/`estado_nome` | LOC-24 | `service/screen-service.test.ts:548,574`; `schemas/agent-payload.test.ts:169` | PASS |
| 25 identidade casa estado fora do BR | LOC-25 | `agents/identity.test.ts:173` | PASS |
| 26 rótulo de localização `cidade, estado_nome ?? estado, país` | LOC-26 | `agents/researcher.test.ts:2052,2078` | PASS |
| 27 analista prioriza mesma cidade/estado/país fora do BR | LOC-27 | `agents/analyst.test.ts` (describe `LOC-27` em `:864`; casos `:896,904,933`) | PASS |
| Edges ("ca" → California, "sao paulo", resposta antiga descartada, 1065 cidades, lead BR antigo) | LOC-28 | `SearchableCombobox.test.tsx:108,118,129`; `page.test.tsx:332,360`; `screen-service.test.ts:574` | PASS |

## 2. Sensor de discriminação

| Mutante | Resultado |
| --- | --- |
| `lead-service.ts`: usa `stateName` do cliente com a lista carregada (LOC-20) | **KILLED** — `grava o nome canônico da subdivisão ignorando o stateName do cliente` |
| `localidades-service.ts`: cidades sem deduplicar (LOC-14) | **KILLED** — `deduplica, apara e ordena as cidades do pacote` |
| `SearchableCombobox.tsx`: `.slice(0, maxVisible)` removido (LOC-05) | **KILLED** — 2 falhas |
| `identity.ts`: código do estado casa sem exigir maiúscula isolada (LOC-25) | **KILLED** — `marca o sinal estado pelo código como palavra isolada em maiúsculas` |
| `localidades-service.ts`: `CACHE_MAX_KEYS` 300 → 301 (LOC-17) | **SURVIVED** (22 passed) |

(Também descartado um mutante equivalente: remover `unique.has(codigo)` em `fetchSubdivisions`, pois o `Map.set` já deduplica.)

**Lacuna**: o teste de 300 chaves (`localidades-service.test.ts:356`) não distingue 300 de 301. Severidade baixa.

## 3. Smoke (dev server e build de produção)

- `GET /api/public-proxy/localidades?pais=AR` e `?pais=US` no `npm run dev` → `{"subdivisoes":[]}`; `?pais=BR` → 27 UFs (estáticas). Idem `next start` do build de produção da própria branch (cópia isolada): US 0, AR 0.
- Efeito no cadastro (leads criados pelo proxy, país AR, `state:"B"`, `stateName:"Buenos Aires"`, cidade "La Plata"): `select state, state_name, city from leads` → `''`, `''`, `La Plata` (esperado `B`, `Buenos Aires`, `La Plata`). O estado dos leads estrangeiros continua sem chegar ao banco nem aos agentes — o problema original da spec.
- Não verificado: layout em 1280/375 px no navegador, JP/`ja`, atribuição no rodapé em tela, `grep countrystatecity .next/static` (o teste de imports cobre o cliente). Standalone (`NEXT_OUTPUT=standalone`) não foi executado; o defeito já aparece no build normal.

## 4. Roteiro `validation.md` §3

Itens 2, 3 e 6 (AR, US, standalone com `?pais=US` = 60) **não passam** pelo B1. Item 4 (BR/IBGE) passa (27 UFs; cidades via IBGE).

## 5. Bugs

### B1 (alta) — `@countrystatecity/countries` é empacotado pelo webpack e devolve `[]` em silêncio
- **Onde**: `next.config.mjs` (falta `experimental.serverComponentsExternalPackages`) + `src/lib/service/localidades-service.ts` (`loadCsc` via `import("@countrystatecity/countries")`; o pacote engole erros e devolve `[]`, então o 502 da spec nunca acontece).
- **Reprodução**: `npm run dev`; `curl -H "x-internal-api-key: $INTERNAL_API_KEY" 'http://localhost:3100/api/localidades?pais=US'` → `{"subdivisoes":[]}`. Em Node puro (`import("<pacote>/dist/index.js")`) o mesmo pacote devolve 24 para AR e 60 para US.
- **Causa**: o pacote lê `dist/data` por `__dirname`/`import.meta.url`; empacotado pelo Next, o caminho deixa de existir e o catch do pacote retorna `[]`.
- **Correção validada** (em cópia isolada em scratchpad, repositório intocado): acrescentar `serverComponentsExternalPackages: ["@countrystatecity/countries"]` em `experimental` do `next.config.mjs` → `next build && next start`: US 60, AR 24, AR/`B` 159 cidades.
- **Sugestão adicional**: tratar lista vazia de um país conhecido como `502` (ou testar o pacote real em um teste de integração), porque hoje o fallback "aceita sanitizado" (LOC-22) e "sem subdivisões" (LOC-23) mascara a falha e grava `state = null`.

## 6. Atualização 2026-12-09 — PR #10 (falha de subdivisões no cliente)

- **AC 7a (novo)**: quando a requisição de subdivisões falha, o campo Estado permanece visível com aviso `role="alert"` e retry; o submit envia `estadoIndisponivel: true` e o serviço aceita lead estrangeiro sem estado.
- **Testes**: `npx vitest run src/lib/schemas/lead.test.ts src/lib/service/lead-service.test.ts src/app/page.test.tsx` → **90 passed** (3 arquivos).
- **Cobertura nova**: schema aceita/rejeita `estadoIndisponivel`; serviço grava `state = null` para estrangeiro com a flag e mantém 400 para Brasil; página conclui o cadastro após a falha e não renderiza atribuição no rodapé da landing.
- **B1 do relatório original**: corrigido na `dev` por AD-034 (`@countrystatecity/countries` em `serverComponentsExternalPackages`), fora do escopo deste PR.
- **Veredito do AC 7a**: **PASS**.
