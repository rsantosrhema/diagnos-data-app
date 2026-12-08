# Deep Research (F2) Validation

**Result**: PASS

**Date**: 2026-12-07 (rodada 2)
**Spec**: `.specs/features/deep-research/spec.md`
**Diff range**: `origin/dev...HEAD` (`59b20ee`); rodada 2 verifica `c52c3e5..59b20ee` (13 commits `e8bad49`…`59b20ee`)
**Verifier**: sessão independente (autor ≠ verificador). Sem migrations, sem Supabase, sem serviços reais.

Veredito da rodada 2: **PASS**. B1, B2, B3, o follow-up do Docker e I1–I7 foram corrigidos e verificados; o gate completo passa (902 testes). Restam 4 achados não bloqueantes (R1–R4), o mais relevante é R1 (o filtro de perguntas com o nome da empresa falha quando o nome tem sufixo societário como "Ltda").

---

## Rodada 2 — reverificação

### Itens da rodada 1

| Item | Resultado | Evidência |
| --- | --- | --- |
| B1 homônima em `sources`/citações | ✅ corrigido | `researcher.ts:390-399` (`seenUrls` só com seções; `revealIdentityUrls` só quando status ≠ `nao_encontrada`), `researcher.ts:430-433` (`sources` sem `identidade.fontes` em `nao_encontrada`). Teste `researcher.test.ts:964` afirma `expect(research.sources).not.toContain(homonima)`, `achados` igual a `[]`, pergunta em `lacunas`, e que `identidade.fontes` segue preenchido; contraprova com identidade confirmada em `researcher.test.ts` (`quando a identidade é confirmada, as URLs do candidato valem como fonte`). Mutantes N1 e N2 mortos |
| B2 DR-11 AC4 | ✅ corrigido | `researcher.test.ts:723-740` `toMatchObject` com `numResults: 5` e `text.maxCharacters: 2500` nas chamadas da rodada 1 e da rodada 2; M21 e M22 mortos |
| B3 DR-04 AC8 | ✅ corrigido | `identity.test.ts:257-259` `expect(simProvavel.status).toBe("provavel")`; M2 morto |
| Docker | ✅ corrigido | `next.config.mjs:36-42` (`experimental.outputFileTracingIncludes` para `/api/analysis-worker`); `NEXT_OUTPUT=standalone npm run build` exit 0 e `.next/standalone/docs/agents/skills/` contém `deep-research.md` e as 5 skills de segmento |
| I1 prazo no Exa | ✅ corrigido | `researcher.ts:297-306` (`withDeadline` + `ResearchDeadlineError` → seção `erro` "tempo esgotado"); teste `researcher.test.ts:1059` (busca que nunca resolve); N4 e N10 mortos |
| I2 consultas com o nome em `nao_encontrada` | ⚠️ parcial | `researcher.ts:232-246` descarta no plano e nas novas buscas, mas compara com o nome inteiro (inclui "Ltda"); ver R1. Teste `researcher.test.ts:1084`; N3 morto, N5 sobrevive (R2) |
| I3 `feedback_aplicado` nos caminhos de degradação | ⚠️ parcial | testes `researcher.test.ts:1141+` matam 2 dos 4 pontos; M20-1 e M20-2 sobrevivem (R4) |
| I4 `userLocation` nas buscas base | ✅ corrigido | `researcher.test.ts:84` `toMatchObject({ userLocation: "BR" })`; M26 morto |
| I5 plano com 3 a 5 perguntas | ✅ corrigido | `research-planner.ts:26` `.min(3)`; `research-planner.test.ts:94,218`; N7 morto |
| I6 skill alinhada ao spec | ✅ corrigido | `docs/agents/skills/deep-research.md:23` (nome completo; segmento e local não exigidos) |
| I7 `Promise.all` direto e aspas | ✅ corrigido | `researcher.ts:507-510`; aspas removidas em `sanitizeQueryPart`; teste `researcher.test.ts` (`remove aspas do nome…`, `'"Corp Silva LTDA" Indústria São Paulo SP Brasil'`); N6 morto |

### Mutantes sobreviventes da rodada 1

| Mutante | Antes | Agora |
| --- | --- | --- |
| M2 `sim` promove `provavel` | sobreviveu | ✅ morto |
| M20 `feedback_aplicado: false` (4 pontos) | 3 sobreviveram | pontos 0 e 3 mortos; **pontos 1 e 2 sobrevivem** (R4) |
| M21 `numResults` 10 | sobreviveu | ✅ morto |
| M22 `maxCharacters` 100 | sobreviveu | ✅ morto |
| M26 `userLocation` removido | sobreviveu | ✅ morto |

### Sensor da rodada 2 (19 mutações, worktree temporária removida, porcelain igual ao baseline)

| # | Mutação | Resultado |
| --- | --- | --- |
| M2, M20-0, M20-3, M21, M22, M26 | itens da rodada 1 (ver acima) | ✅ mortos |
| M20-1, M20-2 | `feedback_aplicado: false` na saída "sem novas buscas" (`researcher.ts:579`) e "prazo antes da rodada 2" (`:592`) | ❌ sobreviveram (R4) |
| N1 | `seenUrls` volta a incluir candidatos em `nao_encontrada` | ✅ morto |
| N2 | `sources` volta a incluir `identidade.fontes` | ✅ morto |
| N3 | `dropCompanyQuestions` desligado | ✅ morto |
| N4 | `withDeadline` removido da busca | ✅ morto |
| N5 | filtro do nome removido das `novas_buscas` da rodada 2 | ❌ sobreviveu (R2) |
| N6 | aspas não removidas | ✅ morto |
| N7 | `min(3)` → `min(1)` | ✅ morto |
| N8 | `encerramento` sempre `completo` | ✅ morto |
| N9 | `revealIdentityUrls()` removido após o veredito do LLM | ❌ sobreviveu (R3) |
| N10 | mensagem de prazo trocada | ✅ morto |
| N11 | alvo do filtro com sufixo (sonda) | ✅ morto |

**Sensor depth**: 19 mutações; 15 mortas, 4 sobreviventes, todas fora de AC do spec (R2–R4). Os mutantes ligados a ACs (B1, B2, B3) estão todos mortos.

### Gate da rodada 2

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0; 0 erros; 3 warnings pré-existentes de fonte |
| `npm run test` | exit 0; 75 arquivos passaram, 1 pulado; **902 passed, 1 skipped** (rodada 1: 892; delta +10) |
| `npm run build` | exit 0 |
| `NEXT_OUTPUT=standalone npm run build` | exit 0; `docs/agents` presente no standalone |

### Achados restantes (não bloqueantes)

- **R1 (código, médio)** `researcher.ts:239` `dropCompanyQuestions` usa `normalizeForMatch(nome)` inteiro. Cenário (sonda): empresa "Grupo Silva Ltda", plano do LLM com a query "Grupo Silva vagas de dados" → a query é executada (o filtro procura "grupo silva ltda"). Correção: `import { companyNameTokens, normalizeForMatch } from "./identity"` e trocar a linha 239 por `const alvo = companyNameTokens(nome).join(" ");` mantendo `if (!alvo) return perguntas;`. Teste: payload com nome "Grupo Silva Ltda", identidade `nao_encontrada` e pergunta "Grupo Silva vagas de dados" → query ausente de `search.mock.calls`.
- **R2 (teste)** `researcher.test.ts:1084` só cobre o filtro nas perguntas da rodada 1; N5 sobrevive. Correção: caso em que `gaps.novas_buscas` traz uma query com o nome da empresa e `identidade.status` é `nao_encontrada`; afirmar que a query não foi buscada e que `consultas` não tem rodada 2 com ela.
- **R3 (teste)** N9: nenhum teste prende que, com identidade confirmada, um achado que cita a URL do site da empresa sobrevive ao filtro de citações da análise de lacunas. Correção: no teste `quando a identidade é confirmada…`, fazer o `gaps` do LLM citar `https://corp.com.br` e afirmar que o achado fica em `aprofundamento.achados`.
- **R4 (teste)** M20-1 e M20-2: `feedback_aplicado: true` não é afirmado nas saídas "sem novas buscas" (`researcher.ts:579`) e "prazo antes da rodada 2" (`:592`). Correção: dois testes com `{ feedback }` (gaps sem `novas_buscas`; relógio injetado que estoura após a rodada 1) afirmando `feedback_aplicado` igual a `true`.

---

## Rodada 1 (histórico, FAIL)

Veredito da rodada 1: os gates passavam e 18 de 19 requisitos tinham evidência, mas havia 1 bloqueio de código (B1) e 2 de teste (B2, B3). As tabelas abaixo são as da rodada 1; as linhas marcadas ❌ foram corrigidas na rodada 2.

---

## Task Completion

| Task | Status | Notes |
| ---- | ------ | ----- |
| T1–T19 | ✅ Done | 21 commits; `validate_tasks.py` 0 erros, 3 WARN (T2/T18/T19 sem testes, docs) |

---

## Spec-Anchored Acceptance Criteria

Legenda: ✅ coberto e discriminante · ⚠️ coberto, mas a asserção não prende o valor do spec · ❌ sem evidência discriminante.

### P1 Identidade (DR-01…DR-06)

| Criterion | Spec-defined outcome | `file:line` + assertion | Result |
| --- | --- | --- | --- |
| AC1 busca de identidade | query com nome, segmento, cidade, UF, país; `category: "company"` | `researcher.test.ts:419` `expect(query).toBe('"Corp LTDA" Indústria São Paulo SP Brasil')` + `:420` `toMatchObject({category:"company"…})` | ✅ |
| AC2 pesos | 0.40/0.20/0.25/0.20/0.10/0.15 | `identity.test.ts:67` `toBe(0.4)`, `:84` `toBe(0.85)`, `:100` `toBe(0.65)`, `:122` `toBe(0.4)` (estado só 0.10), `:140` `toBeCloseTo(0.15)` | ✅ |
| AC3 confirmada ≥ 0.75 + nome + segmento/local | `confirmada` | `identity.test.ts:86` `statusCeiling(score)).toBe("confirmada")` (0.85); `:101` 0.65 → `provavel` (mata M1) | ✅ |
| AC4 provável ≥ 0.50 + nome | `provavel` | `identity.test.ts:101`, `:203` `expect(id.status).toBe("provavel")` (mata M17) | ✅ |
| AC5 nenhum ≥ 0.50 → `nao_encontrada`, sem `site` | `nao_encontrada`, `site` ausente | `identity.test.ts:69,72-73` `expect(id.site).toBeUndefined()` | ✅ |
| AC6 LLM `nao` | `nao_encontrada` | `identity.test.ts:234`; `researcher.test.ts:877` | ✅ |
| AC7 LLM `incerto` rebaixa confirmada | `provavel` | `identity.test.ts:241` | ✅ |
| AC8 LLM nunca promove | status ≤ teto | `identity.test.ts:248` só cobre `nao_encontrada` + `sim`; o mutante `sim: provavel→confirmada` (M2) sobrevive | ❌ GAP (B3) |
| AC9 `nao_encontrada` → concorrentes sem o nome | query só com segmento e local | `researcher.test.ts:463-466` `expect(conc.query).toBe("principais empresas de Varejo em Ribeirão Preto, SP, Brasil — …")` e `not.toContain("Grupo Silva")` (mata M3) | ✅ |
| AC10 sem "análise de dados"/"data analytics" | nenhuma query | `researcher.test.ts:467-470` varre todas as chamadas (mata M4) | ✅ |
| AC11 registrar nome, pontuação, sinais, URLs | campos presentes | `identity.test.ts:73` `identidadeEmpresaSchema.parse(id)).toEqual(id)`; `types.test.ts:442` | ✅ (ver B1 sobre o conteúdo de `fontes`) |

### P1 Domínio do e-mail (DR-07…DR-09)

| Criterion | Spec-defined outcome | Evidência | Result |
| --- | --- | --- | --- |
| AC1 grava domínio em minúsculas | `dominio_email` minúsculo | `screen-service.test.ts` "grava o domínio corporativo do e-mail no payload"; `agent-payload.test.ts:199`; `email-domain.test.ts:38` | ✅ |
| AC2 18 genéricos → `null` | `null` | `email-domain.test.ts:10` (lista exata de 18), `:84` | ✅ |
| AC3 máx. 1 busca `includeDomains` | 1 busca, query = nome | `researcher.test.ts:501` (mata M5 e M27) | ✅ |
| AC4 site sem o nome → `ignorado_divergente`, +0 | uso e +0 | `researcher.test.ts:563`; `identity.test.ts:140` (mata M6) | ✅ |
| AC5 domínio nunca vira query | nenhuma query contém o domínio | `researcher.test.ts:501-528`; `research-prompts.test.ts:226` | ✅ |
| AC6 +0.15 só com nome completo | sem nome completo = +0 | `identity.test.ts:146-148` (mata M13) | ✅ |
| AC7 lead antigo → `ausente`, 0 buscas de domínio | `ausente` | `researcher.test.ts:538` | ✅ |

### P1 Rodadas (DR-10…DR-13)

| Criterion | Spec-defined outcome | Evidência | Result |
| --- | --- | --- | --- |
| AC1 skill no prompt | metodologia no prompt | `research-skill.test.ts:21`; `research-prompts.test.ts` (bloco `<metodologia_pesquisa>`) | ✅ |
| AC2 fallback | `metodologia = "fallback"` | `research-skill.test.ts:47` (mata M19) | ✅ |
| AC3 plano 3–5 perguntas | 3 a 5 | `research-prompts.test.ts:250`; schema `min(1)` aceita 1–2 (ver I5) | ✅ |
| AC4 rodada 1 com `text` ≤ 2500 e `numResults: 5` | `maxCharacters 2500`, `numResults 5` | nenhum teste afirma esses valores em `roundOptions`; mutantes M21 (`numResults 10`) e M22 (`maxCharacters 100`) sobrevivem | ❌ GAP (B2) |
| AC5/6 lacunas e rodada 2 + síntese | 3 chamadas LLM, 2 rodadas | `researcher.test.ts:711-720` `expect(generate).toHaveBeenCalledTimes(3)`, `rodadas).toBe(2)` | ✅ |
| AC7 máx. 2 rodadas | `rodadas ≤ 2` | `types.test.ts:485`; `researcher.test.ts:714` | ✅ |
| AC8/9 URL inventada removida; achado sem fonte vira lacuna | filtro contra URLs do Exa | `citations.test.ts:17,27`; `researcher.test.ts:727` (mata M7) | ✅ |
| AC10 saída `aprofundamento` | campos do spec | `types.test.ts:442`; `researcher.test.ts:714-721` | ✅ |
| AC11 `sources` com achados e `identidade.fontes` | união sem duplicata | `researcher.test.ts:722` `expect(research.sources).toContain("https://fonte.com/b")` | ✅ (ver B1: o spec exige incluir, mas é a causa do achado) |
| AC12 `nao_encontrada` → não perguntar sobre a empresa | frase "NÃO foi confirmada" | `researcher.test.ts:904-918`; `research-prompts.test.ts:214` | ✅ (só prompt; ver I2) |
| AC13 idioma | queries no idioma do locale; achado em pt-BR | `research-prompts.test.ts:207,264`; `researcher.test.ts:617` | ✅ |

### P1 Limites (DR-14…DR-16)

| Criterion | Spec-defined outcome | Evidência | Result |
| --- | --- | --- | --- |
| AC1 ≤ 14 buscas | ≤ 14 | `research-budget.test.ts:28`; `researcher.test.ts:768,780` (mata M8) | ✅ |
| AC2 ≤ 3 LLM × 2 tentativas | 3 e 2 | `research-budget.test.ts:36`; `research-planner.test.ts:82` | ✅ |
| AC3 120 s → `tempo_esgotado` | encerramento | `researcher.test.ts:824`; `research-budget.test.ts:46` (mata M18) | ✅ (ver I1: Exa pendurado não é interrompido) |
| AC4 orçamento → `orcamento_esgotado` | encerramento | `researcher.test.ts:776` | ✅ |
| AC5 LLM falha → 4 seções + `falha_llm`, sem lançar | encerramento | `researcher.test.ts:833-844` (mata M9) | ✅ |
| AC6 Exa falha → seção `erro`, demais seguem | `status: "erro"` | `researcher.test.ts:136`, `:568` | ✅ |
| AC7 1 linha de log, sem dado do lead | 6 campos | `researcher.test.ts:921` | ✅ |

### P1 Feedback F3 (DR-17) e P2 Analista (DR-18)

| Criterion | Spec-defined outcome | Evidência | Result |
| --- | --- | --- | --- |
| AC1 assinatura `run(payload, options?)` | aceita `options` | `researcher.test.ts:596` | ✅ |
| AC2 `<feedback_juiz>` ≤ 2000 chars nos prompts de plano e lacunas | bloco presente | `researcher.test.ts:882-892`; `research-prompts.test.ts:198,240,277` | ✅ |
| AC3 `feedback_aplicado = true` | `true` | `researcher.test.ts:891` só no caminho completo; 3 dos 4 pontos de construção sobrevivem a mutação (I3) | ⚠️ |
| AC4 sem feedback, sem bloco | ausente | `researcher.test.ts:894-901` (mata M10) | ✅ |
| Analista AC1–4 | blocos, regra de homônimos, prompt legado idêntico | `analyst.test.ts:380-455` (mata M12) | ✅ |

### Edge cases

| Edge case | Evidência | Result |
| --- | --- | --- |
| nome `null` | `identity.test.ts:189`; `researcher.test.ts:159` | ✅ |
| segmento `null`/"Outro" | `identity.test.ts:149` | ✅ |
| > 5 perguntas | `research-planner.test.ts:130`; `researcher.test.ts:780` | ✅ |
| query > 300 | `research-planner.test.ts:143` | ✅ |
| URL duplicada em `sources` | `researcher.test.ts:120`; `citations.test.ts:70` | ✅ |
| instrução dentro do conteúdo web | `research-prompts.test.ts:160` (system prompt marca como dado) | ✅ |
| identidade sem resultados | `researcher.test.ts:430`; `identity.test.ts:209` | ✅ |

**Placar**: 18 de 19 requisitos DR com evidência discriminante (DR-04 parcial por AC8 e DR-11 parcial por AC4 → contados como gap; DR-17 com ressalva ⚠️). Contagem estrita: **17/19 sem gap**, 2/19 com gap (DR-04, DR-11).

**Status**: ❌ Gaps present

---

## Caso "Grupo Silva" (objetivo do dono)

- Sem LLM: `researcher.test.ts:433-471` discrimina: homônima de tecnologia (0.40) → `nao_encontrada`, query de concorrentes sem o nome, nenhuma query com "análise de dados"/"data analytics". Mutantes M3, M4 e M25 mortos.
- Com LLM e identidade `nao_encontrada`: sonda em worktree descartável (não commitada) mostrou que a URL da homônima (`https://silvatech.com.br/sobre`) aparece em `identidade.fontes`, em `sources` e, se o LLM a citar, em `aprofundamento.achados` (aprovada pelo filtro de citações). Nenhum teste cobre isso. Ver B1.

---

## Discrimination Sensor

Worktree temporária em `scratchpad/wt` (removida), sem `git stash`; `git status --porcelain` do worktree real igual ao baseline após a limpeza.

| # | File | Mutação | Resultado |
| --- | --- | --- | --- |
| M1 | `identity.ts:231` | limiar confirmada 0.75 → 0.65 | ✅ morto (2 falhas) |
| M2 | `identity.ts:328` | `sim` promove `provavel` → `confirmada` | ❌ **sobreviveu** |
| M3 | `researcher.ts:152` | concorrentes sempre com o nome | ✅ morto (9) |
| M4 | `researcher.ts:156` | reintroduz "data analytics" | ✅ morto (1) |
| M5 | `researcher.ts:290` | query do domínio = domínio | ✅ morto (1) |
| M6 | `identity.ts:207` | peso do domínio sem `confirmou` | ✅ morto (1) |
| M7 | `citations.ts:30` | filtro de citações desligado | ✅ morto (3) |
| M8 | `research-budget.ts:48` | `takeSearch` sem limite | ✅ morto (2) |
| M9 | `researcher.ts:459` | catch do planejador relança | ✅ morto (1) |
| M10 | `research-prompts.ts:38` | bloco de feedback sempre presente | ✅ morto (3) |
| M11 | `schemas/agent-payload.ts:18` | remove `dominio_email` | ✅ morto (4) |
| M12 | `analyst.ts` | regra de homônimos sempre | ✅ morto (1) |
| M13 | `identity.ts:207` | peso do domínio sem nome completo | ✅ morto (1) |
| M14 | `identity.ts:319` | veredito `nao` ignorado | ✅ morto (2) |
| M15 | `researcher.ts:196` | `publicEmpresa` vaza o domínio | ✅ morto (1) |
| M16 | `email-domain.ts` | provedor genérico mantido | ✅ morto (2) |
| M17 | `identity.ts:232` | limiar provável 0.5 → 0.4 | ✅ morto (2) |
| M18 | `research-budget.ts:61` | prazo nunca expira | ✅ morto (2) |
| M19 | `research-skill.ts` | rótulo do fallback alterado | ✅ morto (1) |
| M20a-c | `researcher.ts` | `feedback_aplicado: false` em 3 dos 4 pontos | ❌ **sobreviveram** (3/4) |
| M21 | `researcher.ts:318` | rodada com `numResults` 10 | ❌ **sobreviveu** |
| M22 | `researcher.ts:323` | rodada com `maxCharacters` 100 | ❌ **sobreviveu** |
| M23 | `research-budget.ts` | `round2Queries` 30 | ✅ morto (1) |
| M24 | `researcher.ts:497` | feedback omitido no prompt de lacunas | ✅ morto (1) |
| M25 | `researcher.ts:134` | identidade sem segmento | ✅ morto (2) |
| M26 | `researcher.ts:314` | `userLocation` removido das buscas base | ❌ sobreviveu (spec não exige; I4) |
| M27 | `researcher.ts:306` | `includeDomains` removido | ✅ morto (2) |

**Sensor depth**: 27 mutações manuais (caminho crítico de dados e identidade). **Saldo da rodada 1**: 21 mortos, 6 sobreviventes → ❌ reprovado (B2, B3; M20 e M26 em melhorias).

---

## Code Quality

| Principle | Status |
| --- | --- |
| Camadas Route → Service → Repository → DTO | ✅ (rota só injeta `llm`; lógica nos agentes) |
| Zod `.strict()` nas fronteiras novas | ✅ (`types.ts`, `research-planner.ts`, `agent-payload.ts`) |
| Erros não vazam | ✅ (`errorMessage` sanitiza e corta em 200; log sem dado do lead) |
| Nenhum segredo em `NEXT_PUBLIC_*`, nenhuma env nova | ✅ |
| `import "server-only"` | ✅ n/a: nenhum módulo de `src/lib/agents` o usa hoje; consistente com o padrão existente |
| Domínio do e-mail fora de query, log e `research.empresa` | ✅ (M5, M15 mortos) |
| `run` não lança por falha de Exa/LLM/prazo | ✅ (com a ressalva I1) |
| Limites vindos de `DEFAULT_RESEARCH_LIMITS` | ✅ |
| `research-locale.ts` stub e contrato `options.feedback` | ✅ conforme o design; sem import de `orchestrator`/`judge` |
| Sem campo antigo de `MarketResearch` removido | ✅ campos novos `.optional()` |
| Testes antigos alterados só onde a T15 previa | ✅ |
| Documentação coerente | ⚠️ I6 (skill diz mais que o código sobre o domínio) |

---

## Gate Check

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0; 0 erros; 3 warnings pré-existentes de fonte em `layout.tsx` |
| `npm run test` | exit 0; 75 arquivos passaram, 1 pulado; **892 passed, 1 skipped** (baseline 768 + 1; delta +124) |
| `npm run build` | exit 0 |
| `NEXT_OUTPUT=standalone npm run build` (modo da imagem Docker) | exit 0, mas `.next/standalone/docs` só contém `scoring-calibration.json` e `snapshot-maturidade-dados.json` (I-docker, abaixo) |
| `validate_tasks.py deep-research` | 0 erros, 3 WARN (T2, T18, T19 sem testes) |
| `validate_spec.py deep-research` | 0 erros, 0 warnings |

Testes pulados: 1 (pré-existente, igual ao baseline). Smoke S1–S9 não executado (fora do escopo desta verificação).

---

## Fix Plans

### B1 (bloqueante): URLs da homônima entram em `sources` e no filtro de citações

- **Onde**: `src/lib/agents/researcher.ts:364-367` (`seenUrls` inclui `candidates`), `:395-399` (`collectSources(…, identidade.fontes, …)`), `src/lib/agents/identity.ts:289-295` (`fontes` = candidatos com nome completo, mesmo com status `nao_encontrada`).
- **Cenário**: "Grupo Silva" / Varejo / Ribeirão Preto. A busca de identidade devolve `silvatech.com.br` (homônima de tecnologia, 0.40, `nao_encontrada`). Resultado: `identidade.fontes = ["https://silvatech.com.br/sobre"]`, `sources` contém a URL (o portal do lead mostra `sources` em `SourcesList`), e se o LLM citar essa URL num achado, `filterCitations` aprova porque a URL está em `seenUrls`. Quebra o Goal 2 do spec.
- **Correção**: (1) em `researcher.ts`, montar `seenUrls` só com URLs das seções (`sections`) e, depois de `identidade = applyLlmVerdict(...)`, acrescentar as URLs de `candidates` apenas quando `identidade.status !== "nao_encontrada"`; para o caminho sem LLM, mesma regra no momento do `finish`. (2) em `finish`, chamar `collectSources(sectionUrls, identidade.status === "nao_encontrada" ? [] : identidade.fontes, achadosFontes)`. Manter `identidade.fontes` preenchido (auditoria, AC11). (3) Novo teste em `researcher.test.ts` com o caso Grupo Silva e LLM simulado que cita `https://silvatech.com.br/sobre`: afirmar `research.sources` sem essa URL, `aprofundamento.achados` vazio e a pergunta em `aprofundamento.lacunas`.

### B2 (bloqueante, teste): DR-11 AC4 sem asserção

- **Onde**: `src/lib/agents/researcher.test.ts` (bloco "deep research", a partir da linha 710).
- **Cenário**: M21 (`numResults` 5 → 10) e M22 (`maxCharacters` 2500 → 100) em `researcher.ts:318-326` passam todos os testes.
- **Correção**: no teste `executa as 3 chamadas de LLM…` (linha 711), localizar as chamadas cuja query é a do plano (`search.mock.calls.find(([q]) => q === <query do PLANO_PADRAO>)`) e afirmar `expect(options).toMatchObject({ numResults: 5, contents: { text: { maxCharacters: 2500 } } })`; repetir para uma query da rodada 2.

### B3 (bloqueante, teste): DR-04 AC8 sem o caso de promoção

- **Onde**: `src/lib/agents/identity.test.ts:220-253`.
- **Cenário**: M2 (`sim` promovendo `provavel` → `confirmada`) sobrevive; o teste só aplica `sim` a `nao_encontrada`.
- **Correção**: criar `provavel` com `decideIdentity([candidate({ title: "Grupo Silva Varejo" })], ctxBase)` (nome + segmento = 0.65) e afirmar `applyLlmVerdict(provavel, "sim").status` igual a `"provavel"`.

---

## Melhorias (não bloqueantes)

- **I1 – `exa.search` sem prazo** (`researcher.ts:277`): sonda com Exa que nunca resolve deixa `run` pendurado (o limite de 120 s só impede novas etapas). Envolver a chamada com `withDeadline(deps.exa.search(...), budget.remainingMs())` e converter `ResearchDeadlineError` em `{ ok: false, error: "tempo esgotado" }`; teste com `now` injetado e busca que não resolve.
- **I2 – Query planejada com o nome da empresa em `nao_encontrada`** (`researcher.ts:467`, `:529`): o AC12 só instrui o prompt. Após `sanitizePlannedQueries`, descartar consultas cuja forma normalizada (`normalizeForMatch`) contenha o nome normalizado da empresa quando `identidade.status === "nao_encontrada"`; teste com plano do LLM que ignora a regra.
- **I3 – `feedback_aplicado` só testado no caminho completo** (`researcher.ts` linhas 432, 543, 551, 591; M20a-c): adicionar teste com `generate` que falha e `{ feedback }` afirmando `feedback_aplicado: true`; e outro com `tempo_esgotado`.
- **I4 – `userLocation` nas buscas base** (M26): adicionar `userLocation: "BR"` ao `toMatchObject` das opções das buscas base em `researcher.test.ts:604` (o spec não exige, o design sim).
- **I5 – Plano com 1–2 perguntas é aceito** (`research-planner.ts:26` `min(1)`): AC3 pede 3 a 5. Opcional: aceitar e documentar, ou `min(3)` com retry.
- **I6 – Skill diz mais que o código**: `docs/agents/skills/deep-research.md:23` afirma que o domínio só soma a candidato que casa "nome, segmento e localização"; `identity.ts:207` e o AC6 do spec exigem só o nome completo. Alinhar a frase da skill ao spec.
- **I7 – Estilo**: `researcher.ts:472-480` (`competitorsSettled` + `void`) é desnecessário; usar `await Promise.all([addCompetitors(), ...perguntas1.map(...)])` e desestruturar só os resultados das buscas. Nome com aspas `"` na query de identidade (`researcher.ts:133`) não é escapado; trocar `"` por espaço em `sanitizeQueryPart` antes de envolver.

### Follow-up do Docker: `docs/agents` não vai para a imagem (confirmado)

- **Evidência**: build com `NEXT_OUTPUT=standalone` (modo do Dockerfile) gera `.next/standalone/docs/` apenas com `snapshot-maturidade-dados.json` e `scoring-calibration.json`. O runner da imagem copia só `public`, `.next/standalone` e `.next/static`. `loadDeepResearchSkill` e `loadSegmentSkill` leem `path.resolve(process.cwd(), "docs", "agents", …)` dinamicamente, que o tracing do Next não segue.
- **As skills de segmento já têm o mesmo problema**: `segment-skills.ts` cai em silêncio no `GENERIC_SEGMENT_SKILL` (sem log), então em produção o analista já roda sem skill de segmento hoje. A skill de deep-research cai em `fallback` com `console.warn`, e `aprofundamento.metodologia = "fallback"` denuncia (S6 do smoke).
- **O Dockerfile não está em `origin/dev` nem nesta branch** (existe na branch `chore/ambiente-local-docker` e no checkout principal); a correção em `next.config.mjs` vale para qualquer imagem.
- **Correção validada** (build standalone com a mudança abaixo copiou `docs/agents/skills/deep-research.md` e as 5 skills de segmento; mudança revertida depois do teste): em `next.config.mjs`, dentro de `nextConfig`, adicionar
  `experimental: { outputFileTracingIncludes: { "/api/analysis-worker": ["./docs/agents/**/*"] } },`
  Next é 14.2.35, por isso a chave fica em `experimental`. Teste manual: `NEXT_OUTPUT=standalone npm run build` e conferir `find .next/standalone/docs -name "*.md"`.

---

## Requirement Traceability Update

| Requirement | Previous | New |
| --- | --- | --- |
| DR-01…DR-03, DR-05…DR-10, DR-12…DR-16, DR-18, DR-19 | Pending | ✅ Verified |
| DR-04 | Pending | ❌ Needs Fix (B3) |
| DR-11 | Pending | ❌ Needs Fix (B2) |
| DR-17 | Pending | ⚠️ Verified com ressalva (I3) |

(O Goal 2 do spec — nenhum fato da homônima chega como fato do cliente — fica condicionado ao B1.)

---

## Summary

**Overall**: ❌ Not Ready

**Spec-anchored check**: 17/19 requisitos sem gap, 2 com gap de asserção (DR-04 AC8, DR-11 AC4), 0 spec-precision gaps
**Sensor**: 21 de 27 mutantes mortos; sobreviventes M2, M20a-c, M21, M22 e M26
**Gate**: typecheck, lint, test (892 passed), build — todos exit 0

**What works**: identidade determinística com teto, query de concorrentes sem viés, domínio como sinal fraco fora de queries e de `research.empresa`, limites de 14 buscas / 3 LLM / 120 s com degradação para a base, feedback do juiz, prompt do analista retrocompatível, worker injetando o LLM.

**Issues found**: B1 (homônima em `sources`/citações), B2 e B3 (testes), I1–I7, follow-up do Docker.

**Next steps**: corrigir B1–B3 (tarefas pequenas), reexecutar o gate e este sensor; depois, S1–S9 do smoke e o ajuste de `next.config.mjs`.
