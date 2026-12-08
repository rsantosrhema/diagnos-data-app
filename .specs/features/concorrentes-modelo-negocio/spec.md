# Concorrentes por modelo de negócio — Specification

## Problem Statement

A busca de concorrentes hoje é "categoria + cidade" (`principais concorrentes de {nome}, empresa de {segmento} em {cidade}`). Para uma holding comercial de Votorantim isso trouxe consultorias de dados e supermercados. O relatório mistura concorrentes reais com empresas que só servem de referência, e o próprio lead às vezes aparece como concorrente.

## Goals

- [ ] Com perfil confirmado, a busca de concorrentes parte do que a empresa vende e para quem, mais `findSimilar` do site, sem o próprio domínio.
- [ ] A análise separa **concorrentes diretos** de **referências de mercado** e isso aparece separado no PDF e no portal.
- [ ] Zero ocorrência do domínio do próprio lead nas listas de concorrentes.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Base própria de concorrentes / memória | Fase 2. |
| Enriquecer concorrentes com dados financeiros | Não pedido. |
| Mudar o nome do campo `contexto_concorrentes` | Quebraria análises gravadas, portal e Arsenal; o campo passa a significar diretos (AD-021). |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Esquema da análise | `contexto_concorrentes` = diretos (≤ 4 no schema do agente); novo `referencias_mercado` opcional (≤ 4) | Compatível com análises antigas. | y (AD-021) |
| Query textual | `{tipo_concorrente[0]} que vendem {o_que_vende[0] e [1]} para {clientes_alvo} em {estado}, {país}`, `category: "company"`, `numResults: 8`, `excludeDomains: [host do site]` | Modelo de negócio primeiro, região (UF/estado) como recorte secundário; cidade fica fora da query. | y |
| `findSimilar` | `exa.findSimilar(site, { numResults: 8, excludeSourceDomain: true, category: "company", contents: { highlights: true } })`, conta 1 busca no orçamento; seção `concorrentes_similares` | Decisão do dono; o método está deprecated no exa-js 2.19.0, então é opcional e degrada. | y |
| Quando usar a busca por perfil | Perfil anexado com identidade `confirmada` ou `provavel` | Com identidade fraca, o site/CNPJ podem não ser da empresa. | y |
| Sem perfil (legado / "gerar sem perfil" / identidade fraca) | Busca atual por segmento + cidade, sem `findSimilar` | Preserva o comportamento atual. | y |
| Limite de buscas | Continua 14 por execução (AD-015) | Custo previsível. | y |
| Exclusão do próprio lead | Remover resultados e itens da análise cujo host (sem `www.`) é o host do site, nas buscas e no pós-processamento do analista | Defesa em profundidade. | y |
| Região | O analista prioriza diretos na mesma UF/estado; concorrente de outra região é rotulado no `contexto` | "Recorte secundário" do dono. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Buscar concorrentes pelo modelo de negócio ⭐ MVP

**User Story**: As a gerente comercial, I want que os concorrentes listados vendam o mesmo que o lead para o mesmo público so that a conversa comercial seja crível.

**Why P1**: Causa 3 do caso "Grupo Silva".

**Acceptance Criteria**:

1. WHILE o payload tem `perfil_negocio` com identidade `confirmada` ou `provavel` the researcher SHALL montar a query de concorrentes com `buildProfileCompetitorsQuery` (tipo de concorrente, o que vende, clientes, estado, país) e não com segmento + cidade.
2. The profile competitors query SHALL ter no máximo 200 caracteres, sem aspas, em uma linha, e SHALL ser escrita no idioma de busca do país (template por idioma).
3. WHEN há site no perfil THEN the researcher SHALL chamar `exa.findSimilar(site, { numResults: 8, excludeSourceDomain: true, category: "company", contents: { highlights: true } })` e registrar a seção `concorrentes_similares`.
4. The researcher SHALL descontar `findSimilar` do orçamento de 14 buscas.
5. IF `exa.findSimilar` não existe no cliente, lança ou estoura o tempo THEN the researcher SHALL registrar a seção `concorrentes_similares` com `status: "erro"` e seguir.
6. The researcher SHALL passar `excludeDomains: [host]` na busca textual de concorrentes e SHALL descartar das duas seções qualquer resultado cujo host seja o do site do lead.
7. WHILE não há perfil utilizável the researcher SHALL usar a query atual (`buildCompetitorsQuery`) e não SHALL chamar `findSimilar`.

**Independent Test**: Teste do pesquisador com `exa` mockado (search + findSimilar).

---

### P1: Diretos separados de referências ⭐ MVP

**User Story**: As a gerente comercial, I want saber quem é concorrente direto e quem é só referência de mercado so that eu use cada um do jeito certo.

**Why P1**: Pedido explícito do dono.

**Acceptance Criteria**:

8. The analyst SHALL receber as seções `concorrentes` e `concorrentes_similares` e o perfil, e SHALL devolver `contexto_concorrentes` (diretos: mesmo modelo de negócio e público) e `referencias_mercado` (líderes ou similares de outro porte, região ou modelo adjacente).
9. The analyst prompt SHALL mandar priorizar diretos na mesma UF/estado do lead e dizer no `contexto` quando o concorrente é de outra região.
10. WHEN o analista devolve itens THEN the system SHALL remover de `contexto_concorrentes` e `referencias_mercado` os itens cujo host da `url` é o host do site do lead ou cujo `nome` normalizado é igual ao nome/nome fantasia do lead.
11. WHEN o mesmo concorrente (mesma `url`, ou mesmo nome normalizado) aparece nas duas listas THEN the system SHALL mantê-lo só em `contexto_concorrentes`.
12. The system SHALL limitar cada lista a 4 itens depois do filtro.
13. The writer e o agente comercial SHALL receber as duas listas rotuladas ("Concorrentes diretos", "Referências de mercado").

**Independent Test**: Teste do analista com LLM mockado devolvendo o próprio lead, duplicatas e 6 itens.

---

### P1: Apresentação separada no PDF e no portal ⭐ MVP

**User Story**: As a gerente comercial e cliente, I want ver concorrentes diretos e referências em blocos distintos so that a leitura não confunda.

**Why P1**: Sem isso a separação não chega ao leitor.

**Acceptance Criteria**:

14. The PDF SHALL mostrar a seção "Concorrentes" com até 2 diretos (como hoje) e, quando houver, um bloco "Referências de mercado" com até 2 itens (nome + contexto em uma linha).
15. The PDF SHALL manter o número de páginas atual com o conteúdo no máximo do schema (4 diretos + 4 referências, textos no limite) — teste de layout (lição L-010).
16. The portal (`/admin/leads/[id]` e `/r/[token]`) SHALL mostrar dois grupos com os títulos "Concorrentes diretos" e "Referências de mercado"; grupo vazio não aparece.
17. WHEN a análise é antiga (sem `referencias_mercado`) THEN PDF e portal SHALL mostrar só "Concorrentes diretos" sem erro.

**Independent Test**: Testes de `report-generator` e `CompetitorsGrid`.

---

## Edge Cases

- IF o site do lead é `https://www.empresa.com.br` e um resultado é `https://empresa.com.br/sobre` THEN the system SHALL tratar como o próprio domínio (comparação por `siteHost`).
- IF `findSimilar` devolve só o próprio domínio THEN a seção fica `ok` com zero resultados.
- WHEN o orçamento já está esgotado THEN `findSimilar` não é chamado e a seção registra "orçamento de buscas esgotado".
- IF `o_que_vende` tem 1 item THEN a query usa só ele.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CONC-01 | Buscar (AC1) | Tasks | Pending |
| CONC-02 | Buscar (AC2) | Tasks | Pending |
| CONC-03 | Buscar (AC3) | Tasks | Pending |
| CONC-04 | Buscar (AC4) | Tasks | Pending |
| CONC-05 | Buscar (AC5) | Tasks | Pending |
| CONC-06 | Buscar (AC6) | Tasks | Pending |
| CONC-07 | Buscar (AC7) | Tasks | Pending |
| CONC-08 | Separar (AC8) | Tasks | Pending |
| CONC-09 | Separar (AC9) | Tasks | Pending |
| CONC-10 | Separar (AC10) | Tasks | Pending |
| CONC-11 | Separar (AC11) | Tasks | Pending |
| CONC-12 | Separar (AC12) | Tasks | Pending |
| CONC-13 | Separar (AC13) | Tasks | Pending |
| CONC-14 | Apresentar (AC14) | Tasks | Pending |
| CONC-15 | Apresentar (AC15) | Tasks | Pending |
| CONC-16 | Apresentar (AC16) | Tasks | Pending |
| CONC-17 | Apresentar (AC17) | Tasks | Pending |
| CONC-18 | Edge cases | Tasks | Pending |

**Coverage:** 18 total, 18 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Smoke "Grupo Silva": nenhum concorrente direto é consultoria de dados nem supermercado; o domínio do lead não aparece.
- [ ] PDF com 2 blocos distintos e mesma contagem de páginas.

## Revisão pós-smoke (2026-12-08)

AD-028 (concorrentes pelo perfil confirmado mesmo com identidade fraca; `findSimilar` só com conteúdo do site lido) e AD-030 (seção `concorrentes` sempre presente, antes do aprofundamento, herdada entre tentativas).
