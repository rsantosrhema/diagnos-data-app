# País e Idioma da Empresa para Pesquisa de Mercado Specification

## Problem Statement

O cadastro da landing assume que toda empresa é brasileira: só coleta Estado (UF) e Cidade, e o agente pesquisador monta as queries do Exa em português com "Brazil" fixo na busca de concorrentes. Com clientes multinacionais ou sediados fora do Brasil, a pesquisa de mercado traz resultados brasileiros e genéricos. O lead passa a informar o país da empresa; cada país tem um idioma predominante, e o pesquisador busca nesse idioma e nesse país. O relatório continua em português do Brasil.

## Goals

- [ ] O cadastro coleta o País da empresa num select pesquisável com Brasil pré-selecionado, e o lead persiste `pais` (ISO 3166-1 alfa-2).
- [ ] Uma lista única de países (≥60) define para cada país o nome em pt-BR, o nome em inglês e o idioma predominante (BCP-47).
- [ ] O `agent_payload` carrega `empresa.pais` e `empresa.idioma`, e o pesquisador monta as queries no idioma do país, com `userLocation` do Exa no país do lead.
- [ ] Leads e payloads antigos, sem país, continuam processando como Brasil / pt-BR, com as mesmas queries de hoje.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Relatório (PDF, portal, insights) em outro idioma | Pedido do dono: o relatório continua em pt-BR; só a pesquisa muda de idioma. |
| Tradução automática de segmento/faturamento/porte para o idioma da query | Os valores vêm do contrato em pt-BR; a F2 (`deep-research`) é dona da estrutura de queries e pode traduzir via LLM. F1 só posiciona os valores nos templates. |
| Lista de subdivisões (estado/província) para países fora do Brasil | O estado só faz sentido para BR (UF + IBGE). Fora do BR coleta-se só a Cidade, em texto livre. |
| Coluna `idioma` na tabela `leads` | O idioma é derivado do país pela lista; persistir as duas colunas abre espaço para inconsistência. O idioma fica gravado no `agent_payload` (snapshot da análise). |
| Backfill de país em leads existentes | O default `'BR'` da coluna cobre os leads atuais, que vieram de um formulário só brasileiro. |
| Exibir país na listagem do painel `/admin` | Não pedido; o gerente vê a localização no portal do lead (modo `manager`). |
| Estrutura interna do pesquisador (deep research, LLM no pesquisador, retry) | Dono: F2 (`researcher.ts`) e F3 (`orchestrator.ts`, `judge.ts`). F1 só altera o mínimo do pesquisador e expõe helpers em `research-locale.ts`. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Código do país | ISO 3166-1 alfa-2 em maiúsculas (`BR`, `CA`, `US`), campo `pais` no lead, na API e no payload | Contrato compartilhado entre F1/F2/F3 definido pelo coordenador. | y |
| Código do idioma | BCP-47: `pt-BR` para Brasil, `pt-PT` para países lusófonos fora do Brasil, código base nos demais (`en`, `es`, `fr`, `de`, ...), variante de região só quando muda a escrita (`zh-TW`, `zh-HK`) | Contrato compartilhado (ex.: "pt-BR", "en", "es", "fr"). | y |
| Critério de "maior predominância" | Idioma oficial dominante na mídia e nos negócios do país (o idioma que um analista usaria para pesquisar empresas locais). Casos com mais de um idioma oficial: CA→en, CH→de, BE→nl, LU→fr, IN→en, ZA→en, SG→en, PH→en, NG→en, KE→en, IE→en, IL→he, HK→zh-HK | Pedido literal do dono (Canadá → inglês). Onde o idioma mais falado não é o de negócios (Índia, África do Sul, Filipinas), a pesquisa de mercado em inglês traz mais fontes empresariais. | y (dono, 2026-12-07) |
| Persistência do idioma | Só `leads.pais`; `idioma` derivado de `src/lib/geo/countries.ts` ao montar o `agent_payload` | Uma fonte de verdade para o idioma; o payload guarda o snapshot. | n |
| Default do país | `BR` no formulário (pré-selecionado), na coluna (`default 'BR'`) e no schema da API (campo omitido = `BR`) | Público majoritário brasileiro; clientes com JS antigo em cache continuam cadastrando. | n |
| Estado e Cidade fora do Brasil | País ≠ BR: Estado oculto e gravado `null`; Cidade obrigatória em texto livre (2 a 80 caracteres, sem `<`/`>`) | Estado só faz sentido para BR; a cidade continua útil para a busca de concorrentes. | n |
| Validação do país no servidor | `pais` deve estar na lista de `countries.ts`; banco valida só o formato (`^[A-Z]{2}$`) | A lista evolui sem migration; o Zod na borda é a validação real. | n |
| Idiomas com template de query | Templates estáticos para `pt`, `en`, `es`, `fr`, `de`, `it`, `nl`; os demais idiomas buscam em inglês (`idiomaBusca = "en"`) | Templates escritos à mão precisam de revisão de qualidade; inglês é a melhor segunda opção para fontes empresariais. A instrução de idioma para LLM (consumida pela F2) usa o idioma predominante real. | n |
| Queries de leads brasileiros | Strings idênticas às atuais (inclusive a de concorrentes com cidade/UF) | Não regredir a feature `localizacao-concorrentes`. | n |
| `userLocation` do Exa | Toda busca recebe `userLocation: pais` (inclusive `BR`) | Opção suportada pelo `exa-js` (`userLocation?: string`, "two-letter ISO country code"), enviesa resultados para o país. | n |
| Instrução de idioma para o prompt do pesquisador | F1 entrega `buildResearchLanguageInstruction(locale)` em `research-locale.ts`; o pesquisador atual não usa LLM, então quem injeta a instrução no prompt é a F2 | Contrato 2 do coordenador: F2 consome `research-locale.ts`. | y |
| Exibição fora do Brasil | Portal e PDF mostram "Cidade, País" (nome pt-BR); Brasil continua "Cidade/UF" | Mantém a informação auxiliar coerente para leads estrangeiros. | n |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Cadastro com País ⭐ MVP

**User Story**: As a visitante da landing, I want informar o país da minha empresa so that a pesquisa de mercado considere o meu país.

**Why P1**: Sem o país coletado e persistido, nada a jusante funciona.

**Acceptance Criteria**:

1. PAIS-01: WHEN o visitante carrega o formulário da landing THEN the system SHALL exibir o campo País com "Brasil" selecionado.
2. PAIS-02: WHEN o visitante digita no campo País THEN the system SHALL listar só os países cujo nome pt-BR ou código ISO contém o texto digitado, ignorando maiúsculas e acentos ("eua", "us" e "Estados" encontram "Estados Unidos"; "canada" encontra "Canadá").
3. PAIS-03: The system SHALL ordenar as opções com Brasil primeiro e os demais países em ordem alfabética do nome pt-BR.
4. PAIS-04: WHILE o País selecionado é BR the system SHALL exibir Estado (27 UFs) e Cidade (municípios do IBGE), ambos obrigatórios, como hoje.
5. PAIS-05: WHEN o visitante seleciona um país diferente de BR THEN the system SHALL ocultar o Estado, limpar Estado e Cidade e exibir Cidade como campo de texto livre obrigatório.
6. PAIS-06: WHEN o visitante volta de outro país para BR THEN the system SHALL limpar a Cidade e exibir de novo Estado e Cidade como em PAIS-04.
7. PAIS-07: IF o visitante envia o formulário sem país selecionado THEN the system SHALL exibir "Selecione o país" e não chamar o servidor. Cobertura: o combobox sempre emite um país da lista (Brasil pré-selecionado), então esse ramo não é alcançável pela UI; o requisito é coberto no servidor pela rejeição 400 com `issues.pais` (`src/app/api/leads/route.test.ts:147`). O guard `!form.pais` em `src/app/page.tsx` permanece como defesa em profundidade, sem teste de UI.
8. PAIS-08: WHEN o formulário é enviado THEN the system SHALL enviar `pais` (ISO alfa-2) e persisti-lo em `leads.pais`, com `leads.state = null` quando `pais ≠ BR`.
9. PAIS-09: IF o corpo enviado a `/api/leads` tem `pais` fora da lista de países THEN the system SHALL responder 400 com `{ error: "Dados inválidos", issues }` contendo a chave `pais`.
10. PAIS-10: IF o corpo tem `pais = "BR"` sem `state` válido THEN the system SHALL responder 400 com `issues.state`.
11. PAIS-11: IF o corpo tem `pais ≠ "BR"` e `state` preenchido THEN the system SHALL responder 400 com `issues.state`.
12. PAIS-12: WHEN o corpo omite `pais` THEN the system SHALL tratá-lo como `"BR"`.
13. PAIS-13: WHEN um e-mail com lead pendente é reenviado com outro país THEN the system SHALL atualizar `pais`, `city` e `state` do lead existente e reutilizá-lo.
14. PAIS-14: The database SHALL guardar `leads.pais` como `text not null default 'BR'`, com check de formato `^[A-Z]{2}$` e check `pais = 'BR' or state is null`.

**Independent Test**: Abrir `/`, ver Brasil selecionado e Estado/Cidade; buscar "cana", escolher Canadá, ver o Estado sumir e a Cidade virar texto; enviar com "Toronto" e conferir `leads.pais = 'CA'`, `state is null`.

---

### P1: Lista de países com idioma predominante ⭐ MVP

**User Story**: As a gerente comercial, I want que cada país tenha um idioma predominante definido so that a pesquisa use o idioma certo sem depender do cliente.

**Why P1**: É a fonte de verdade do idioma usado pelo pesquisador e do select do formulário.

**Acceptance Criteria**:

1. PAIS-15: The system SHALL manter em `src/lib/geo/countries.ts` uma lista de pelo menos 60 países, cobrindo Américas, Europa e Ásia, cada um com código ISO alfa-2 único, nome pt-BR, nome em inglês e idioma BCP-47.
2. PAIS-16: WHERE um país tem mais de um idioma oficial the list SHALL registrar o idioma de maior predominância conforme a tabela de decisões (CA → `en`, CH → `de`, BE → `nl`).
3. PAIS-17: The system SHALL derivar o idioma a partir do país pela lista, sem coluna de idioma em `leads`.

**Independent Test**: Teste unitário: `getCountry("CA").idioma === "en"`, `getCountry("BR").idioma === "pt-BR"`, códigos únicos, ≥60 itens.

---

### P1: Pesquisa de mercado no idioma do país ⭐ MVP

**User Story**: As a gerente comercial, I want que o pesquisador busque no idioma e no país da empresa so that a análise de multinacionais traga fontes locais relevantes.

**Why P1**: É o objetivo da feature.

**Acceptance Criteria**:

1. PAIS-18: WHEN o submit do screener monta o `agent_payload` THEN the system SHALL incluir `empresa.pais` do lead e `empresa.idioma` derivado da lista.
2. PAIS-19: IF o `agent_payload` não tem `empresa.pais`/`empresa.idioma`, ou tem um país fora da lista THEN `resolveResearchLocale` SHALL devolver `pais = "BR"` e `idioma = "pt-BR"`.
3. PAIS-20: WHILE o locale é BR the `researcher` SHALL montar as queries de segmento, faturamento e porte com strings idênticas às atuais e, na de concorrentes, SHALL usar o nome da empresa, o segmento e a localização quando a identidade não for `nao_encontrada`; IF a identidade for `nao_encontrada` THEN a de concorrentes SHALL usar a string atual de empresas líderes do segmento, sem o nome da empresa.
4. PAIS-21: WHEN o locale não é BR e o idioma de busca tem template THEN the `researcher` SHALL montar as queries de segmento, faturamento, porte e concorrentes nesse idioma, e a de concorrentes SHALL conter o nome da empresa e o nome do país (e a cidade, quando houver), exceto quando a identidade for `nao_encontrada` ou a empresa não tiver nome: nesses casos a de concorrentes SHALL usar as empresas líderes do segmento, sem o nome da empresa.
5. PAIS-22: IF o idioma predominante do país não tem template THEN the `researcher` SHALL montar as queries em inglês, com o nome do país em inglês.
6. PAIS-23: The `researcher` SHALL passar `userLocation` igual ao `pais` do locale em toda chamada `exa.search`.
7. PAIS-24: The `researcher` SHALL incluir no `MarketResearch` o campo opcional `locale` com `pais`, `idioma` e `idiomaBusca`.
8. PAIS-25: The module `src/lib/agents/research-locale.ts` SHALL expor `buildResearchLanguageInstruction(locale)`, que devolve uma instrução em pt-BR citando o nome do idioma, o código BCP-47 e o nome do país, e afirmando que o relatório final é em português do Brasil.
9. PAIS-26: WHEN o idioma do locale não é `pt-BR` THEN the `analyst` SHALL receber no prompt a regra de que as evidências podem estar em `<idiomaNome>` e de que todo texto gerado deve ser em português do Brasil.
10. PAIS-27: WHEN o país não é BR e a cidade existe THEN the `analyst` SHALL receber a regra de priorizar concorrentes que atuam na mesma cidade/país da empresa.
11. PAIS-28: The system SHALL passar cidade e nome do país por `sanitizeUntrusted` antes de usá-los em query ou prompt.

**Independent Test**: Rodar o `researcher` com payload `pais: "CA"` e conferir queries em inglês com "Canada" e `userLocation: "CA"`; rodar com payload antigo e conferir as queries de hoje.

---

### P2: País visível no portal e no PDF

**User Story**: As a gerente comercial, I want ver a cidade e o país de leads estrangeiros no portal e no PDF so that eu confira a base usada na pesquisa.

**Why P2**: Transparência; não bloqueia o MVP.

**Acceptance Criteria**:

1. PAIS-29: WHEN o lead é BR com cidade e estado THEN the `DiagnosticPortal` and the PDF SHALL exibir "Cidade/UF", como hoje.
2. PAIS-30: WHEN o lead não é BR e tem cidade THEN the `DiagnosticPortal` and the PDF SHALL exibir "Cidade, País" com o nome pt-BR do país (ex.: "Toronto, Canadá").
3. PAIS-31: The `PortalDTO` SHALL expor só `pais` como campo novo do lead.

**Independent Test**: Abrir o portal de um lead CA e ver "Toronto, Canadá"; abrir o de um lead BR e ver "São Paulo/SP".

---

## Edge Cases

- IF o visitante digita um texto sem correspondência no campo País THEN the system SHALL exibir "Nenhum país encontrado" e manter o país selecionado anterior.
- IF o visitante apaga o texto do campo País e sai do campo sem escolher THEN the system SHALL restaurar o nome do país selecionado.
- WHEN a lista de municípios do IBGE falha com País = BR THEN the system SHALL manter o fallback atual (Cidade em texto livre).
- IF `empresa.idioma` do payload diverge da lista (lista alterada depois da análise) THEN `resolveResearchLocale` SHALL usar o `idioma` do payload, desde que seja uma string BCP-47 válida.
- IF o `sessionStorage` tem um lead salvo antes desta feature (sem `pais`) THEN `readStoredLead` SHALL devolver `pais = "BR"`.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| PAIS-01 | P1: Cadastro com País | Tasks | Done |
| PAIS-02 | P1: Cadastro com País | Tasks | Done |
| PAIS-03 | P1: Cadastro com País | Tasks | Done |
| PAIS-04 | P1: Cadastro com País | Tasks | Done |
| PAIS-05 | P1: Cadastro com País | Tasks | Done |
| PAIS-06 | P1: Cadastro com País | Tasks | Done |
| PAIS-07 | P1: Cadastro com País | Tasks | Done |
| PAIS-08 | P1: Cadastro com País | Tasks | Done |
| PAIS-09 | P1: Cadastro com País | Tasks | Done |
| PAIS-10 | P1: Cadastro com País | Tasks | Done |
| PAIS-11 | P1: Cadastro com País | Tasks | Done |
| PAIS-12 | P1: Cadastro com País | Tasks | Done |
| PAIS-13 | P1: Cadastro com País | Tasks | Done |
| PAIS-14 | P1: Cadastro com País | Tasks | Done |
| PAIS-15 | P1: Lista de países com idioma predominante | Tasks | Done |
| PAIS-16 | P1: Lista de países com idioma predominante | Tasks | Done |
| PAIS-17 | P1: Lista de países com idioma predominante | Tasks | Done |
| PAIS-18 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-19 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-20 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-21 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-22 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-23 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-24 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-25 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-26 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-27 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-28 | P1: Pesquisa de mercado no idioma do país | Tasks | Done |
| PAIS-29 | P2: País visível no portal e no PDF | Tasks | Done |
| PAIS-30 | P2: País visível no portal e no PDF | Tasks | Done |
| PAIS-31 | P2: País visível no portal e no PDF | Tasks | Done |

**Coverage:** 31 total, 31 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] 100% dos leads novos têm `pais` válido; leads BR têm `state` e leads não-BR têm `state = null`.
- [ ] Um lead CA gera quatro queries em inglês com "Canada" e `userLocation: "CA"`; um lead antigo gera exatamente as queries de hoje.
- [ ] Nenhum teste existente de leads brasileiros quebra; o relatório de um lead estrangeiro sai em pt-BR.
