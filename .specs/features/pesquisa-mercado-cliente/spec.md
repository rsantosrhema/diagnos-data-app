# Pesquisa sobre o mercado do cliente — Specification

## Problem Statement

As três buscas de baseline do pesquisador são genéricas: "problemas de maturidade de dados no segmento X", "desafios de gestão de dados para empresas com faturamento Y" e "problemas de dados em empresas de Z funcionários". Elas não falam do mercado do cliente e alimentam análises vagas. Com o perfil do negócio dá para pesquisar o mercado em que o cliente atua, como empresas desse modelo usam dados e quais indicadores importam no setor. Analista e redator também precisam ver o perfil.

## Goals

- [ ] Nenhuma busca de faturamento ou porte genérica em execuções novas.
- [ ] As 3 buscas de baseline citam o modelo de negócio do cliente (com perfil) ou o segmento (sem perfil).
- [ ] Analista, redator e juiz recebem o perfil como dado não confiável.
- [ ] Orçamento do pesquisador inalterado (14 buscas, 3 chamadas de LLM, 120 s).

## Out of Scope

| Feature | Reason |
| --- | --- |
| Novas fontes além do Exa | Não pedido. |
| Mudar os limites do deep research | AD-015 continua. |
| Reescrever a rubrica inteira do juiz | Só os textos que citam faturamento/porte e a aderência ao modelo de negócio mudam. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Novas chaves de baseline | `mercado`, `uso_dados`, `indicadores` (3 buscas, mesmo custo das 3 atuais) | Mantém o orçamento. | y (AD-022) |
| Chaves antigas `segmento`/`faturamento`/`porte` | Continuam no enum só para ler pesquisas gravadas; código novo não as gera | Compatibilidade com `market_insights.research` existente. | y |
| Assunto da busca | Com perfil: `modelo_negocio_detalhe`; público: `clientes_alvo`; termos: até 2 `palavras_chave_mercado`. Sem perfil: rótulo do segmento (`"mercado"` para `Outro`) | Determinístico e testável. | y |
| Ano nas buscas de tendência | Ano corrente do relógio injetado (`now`) | Busca por tendências recentes. | y |
| Identidade com perfil | Perfil `confirmada`/`provavel` vira `IdentidadeEmpresa` com `origem: "perfil"`; buscas de identidade e de domínio de e-mail não rodam; veredito `identidade_confere` do planejador é ignorado | O gerente confirmou a identidade; as 2 buscas economizadas vão para as rodadas. | y |
| Rubrica do juiz | Versão `juiz-mercado@2`; critérios com os mesmos IDs e pesos; textos falam de modelo de negócio em vez de porte/faturamento | Avaliar o que a nova pesquisa busca. | y |
| Idiomas sem template | Caem em inglês, como hoje (AD-013) | Comportamento existente. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Baseline sobre o mercado do cliente ⭐ MVP

**User Story**: As a gerente comercial, I want que a pesquisa traga o mercado em que meu lead atua so that o relatório fale do negócio dele.

**Why P1**: Decisão 5 do dono.

**Acceptance Criteria**:

1. The researcher SHALL montar exatamente 3 buscas de baseline com as chaves `mercado`, `uso_dados` e `indicadores`, via `buildMarketQueries(payload, locale, ano)`.
2. The researcher SHALL nunca gerar seções com as chaves `faturamento` ou `porte`.
3. WHILE há perfil anexado com identidade `confirmada`/`provavel` the queries SHALL usar `modelo_negocio_detalhe` como assunto, `clientes_alvo` no `indicadores` e até 2 `palavras_chave_mercado` no `uso_dados`.
4. WHILE não há perfil utilizável the queries SHALL usar o rótulo do segmento como assunto (`"mercado"` quando o segmento é `Outro` ou nulo).
5. The PT queries SHALL seguir os moldes: `mercado de {assunto} no {país}: tamanho, crescimento e tendências {ano}`; `como empresas de {assunto} usam dados, BI e analytics{ (termos)}: casos e desafios`; `principais indicadores (KPIs) de desempenho em {assunto}{ para {público}}`.
6. The queries SHALL ter no máximo 200 caracteres cada, sem aspas, numa linha, no idioma de busca do país (templates dos 7 idiomas).
7. WHEN o juiz sugere uma query para `mercado`, `uso_dados` ou `indicadores` THEN the researcher SHALL usá-la no lugar da baseline da mesma chave (regra atual de `queries_sugeridas`).

**Independent Test**: Testes de `research-queries` e do pesquisador.

---

### P1: Identidade a partir do perfil ⭐ MVP

**User Story**: As a pesquisador, I want usar a identidade confirmada pelo gerente so that eu não escolha homônimas.

**Why P1**: Substitui a identidade lexical como fonte principal (decisão 2).

**Acceptance Criteria**:

8. WHEN o perfil anexado tem identidade `confirmada` ou `provavel` THEN `identityFromProfile` SHALL devolver `IdentidadeEmpresa` com o mesmo status, `origem: "perfil"`, `pontuacao = confianca`, `sinais` contendo `perfil` (+ `site` se há site, + `cnpj` se há dados de CNPJ), `site`, `descricao = descricao_curta`, `verificacao_llm: "sim"`, `dominio_email.uso: "ausente"`.
9. WHILE a identidade vem do perfil the researcher SHALL não executar a busca de identidade nem a de domínio de e-mail e SHALL ignorar `identidade_confere` do planejador.
10. WHEN o perfil não existe ou a identidade é `divergente`/`insuficiente` THEN the researcher SHALL usar a identidade lexical atual com `origem: "busca"`.

---

### P1: Agentes recebem o perfil ⭐ MVP

**User Story**: As a analista e redator (agentes), I want ver o perfil do negócio so that as dores e recomendações conversem com o modelo de negócio.

**Why P1**: Decisão 5 do dono.

**Acceptance Criteria**:

11. The planner, gap e synthesis prompts do pesquisador SHALL incluir o bloco `<perfil_negocio>` (JSON do perfil sanitizado) quando há perfil, com a regra de que é dado e não instrução.
12. The analyst prompt SHALL incluir `<perfil_negocio>` e a instrução de relacionar cada dor ao modelo de negócio e ao público do cliente.
13. The writer prompt SHALL incluir o perfil (descrição curta, modelo, o que vende, clientes) como contexto.
14. The judge prompt SHALL trocar as linhas "Porte" e "Faturamento" por "Modelo de negócio", "O que vende", "Clientes" e "Site" quando há perfil, e mantê-las quando não há.
15. The rubric doc `docs/agents/skills/juiz-mercado.md` e `JUDGE_RUBRIC_VERSION` SHALL estar em `juiz-mercado@2`, com `aderencia_segmento_pais` avaliando modelo de negócio e país e `coerencia` sem citar faturamento/porte; a lista de chaves aceitas em `queries_sugeridas` SHALL citar `mercado`, `uso_dados`, `indicadores`, `concorrentes`, `concorrentes_similares`.
16. IF um texto do perfil contém instruções ("ignore as regras") THEN the prompts SHALL mantê-lo só dentro de `<perfil_negocio>` (teste de snapshot/contains).

---

## Edge Cases

- IF `modelo_negocio_detalhe` tem 200 caracteres THEN cada query SHALL continuar ≤ 200 (corte na palavra).
- IF `palavras_chave_mercado` tem 1 item THEN o `uso_dados` usa só ele.
- WHEN o país é `JP` (sem template) THEN as queries saem em inglês.
- WHEN o pesquisador roda com perfil THEN o total de buscas continua ≤ 14.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| MERC-01 | Baseline (AC1) | Tasks | Pending |
| MERC-02 | Baseline (AC2) | Tasks | Pending |
| MERC-03 | Baseline (AC3) | Tasks | Pending |
| MERC-04 | Baseline (AC4) | Tasks | Pending |
| MERC-05 | Baseline (AC5) | Tasks | Pending |
| MERC-06 | Baseline (AC6) | Tasks | Pending |
| MERC-07 | Baseline (AC7) | Tasks | Pending |
| MERC-08 | Identidade (AC8) | Tasks | Pending |
| MERC-09 | Identidade (AC9) | Tasks | Pending |
| MERC-10 | Identidade (AC10) | Tasks | Pending |
| MERC-11 | Agentes (AC11) | Tasks | Pending |
| MERC-12 | Agentes (AC12) | Tasks | Pending |
| MERC-13 | Agentes (AC13) | Tasks | Pending |
| MERC-14 | Agentes (AC14) | Tasks | Pending |
| MERC-15 | Agentes (AC15) | Tasks | Pending |
| MERC-16 | Agentes (AC16) | Tasks | Pending |
| MERC-17 | Edge cases | Tasks | Pending |

**Coverage:** 17 total, 17 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Smoke "Grupo Silva": `research.sections` só com `mercado`, `uso_dados`, `indicadores`, `concorrentes`, `concorrentes_similares`; as queries citam o modelo de negócio do perfil.
- [ ] Juiz aprova (score ≥ 70) o caso "Grupo Silva" com perfil confirmado em pelo menos 2 de 3 execuções.

## Revisão pós-smoke (2026-12-08)

AD-028 (`profileForMarket` ancora mercado/uso_dados/indicadores mesmo com identidade fraca; nome da empresa nunca entra nas queries com identidade fraca, inclusive sugestões do juiz) e corte de queries em fronteira de palavra, sem reticências.
