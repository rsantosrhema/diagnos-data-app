# Perfil do negócio (enriquecimento antes da pesquisa) — Specification

## Problem Statement

A identidade da empresa hoje é decidida por casamento lexical em `identity.ts` (tokens do nome + palavra-chave do segmento), a `descricao` é o título da página e o LLM vê um único candidato. Com nomes genéricos o pesquisador escolhe homônimas e o relatório fala de outra empresa ("Grupo Silva" virou "empresa de tecnologia"). Com frase, site e CNPJ do lead (feature `formulario-perfil-negocio`) dá para montar, antes da pesquisa, um perfil do negócio verificado: o que a empresa vende, para quem, por quais canais e contra quem compete.

## Goals

- [ ] Para um lead com site e CNPJ válidos, gerar em até 60 s um perfil estruturado com identidade verificada (status, confiança, justificativa).
- [ ] Falha da BrasilAPI, do site ou do LLM nunca derruba a geração: degrada para `falha` ou para identidade `insuficiente`, com o gerente podendo seguir.
- [ ] Zero dado de sócios (`qsa`) persistido ou enviado a LLM.
- [ ] O perfil confirmado substitui a identidade lexical do pesquisador quando a identidade é `confirmada` ou `provavel`.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Agente novo no pipeline | Decisão do dono: é uma etapa de enriquecimento com UMA chamada de LLM. |
| Crawler próprio do site | Decisão do dono: usar Exa `getContents`. |
| Memória dos agentes e conjunto de referência | Fase 2; aqui só guardamos o perfil confirmado de forma reaproveitável (colunas `modelo_negocio`, `pais`, `uf`, `municipio` e índice). |
| Consulta de identificador fiscal fora do Brasil | Só BrasilAPI/CNPJ. |
| Fluxo de revisão no admin (telas, rotas, confirmação) | Spec `admin-revisao-perfil`. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Onde persistir o perfil | Tabela `business_profiles` (1 por lead), contrato §1.1 | Separa perfil gerado, editado e confirmado, com autoria; não infla `market_insights`. | y (AD-018) |
| Como o perfil chega aos agentes | Worker anexa `perfil_negocio` ao `AgentPayload` em memória; `assessment_responses.agent_payload` continua congelado no envio | O payload é a foto do envio; o perfil é revisado depois. | y (AD-019) |
| Orçamento da geração | 60 s no total: BrasilAPI 6 s e site 15 s em paralelo; LLM até 40 s | A geração é síncrona no clique do gerente. | y |
| Campos da BrasilAPI usados | razão social, nome fantasia, CNAE principal + até 20 secundários, município, UF, situação cadastral, porte, data de início | Decisão do dono; `qsa` nunca. | y |
| Conteúdo do site | `exa.getContents([site], { text: { maxCharacters: 6000 }, livecrawl: "fallback", livecrawlTimeout: 10000, subpages: 2, subpageTarget: ["sobre", "about", "produtos", "servicos"] })`; texto total cortado em 8000 caracteres; não persistido (só título e contagem) | Sem crawler; sem guardar conteúdo de terceiros. | y |
| Regras determinísticas de identidade | Sem site e sem CNPJ utilizáveis → `insuficiente`; `confirmada` exige ≥ 2 fontes coerentes; UF ou município do CNPJ diferente do informado → alerta e teto `provavel`; situação cadastral ≠ ATIVA → alerta | O LLM sugere, o código limita (mesma filosofia da AD-015). | y |
| Lead legado (sem frase, site e CNPJ) | Nenhuma chamada externa nem LLM; perfil `origem: legado`, `perfil_gerado: null`, identidade `insuficiente` | Inventar perfil só com nome + segmento repetiria o erro do "Grupo Silva"; o gerente preenche ou gera sem perfil (spec `admin-revisao-perfil`). | y |
| Regerar descarta edições | `regenerate` sobrescreve `perfil_gerado` e zera `perfil_editado` | O gerente pediu um perfil novo de propósito. | y |
| Taxonomia de modelo de negócio | 16 valores fixos do contrato §1.2 | Chave estável para reaproveitar na Fase 2. | y |
| CNPJ alfanumérico na BrasilAPI | Para CNPJ alfanumérico, qualquer resposta ≠ 200 (400, 404, outras) vira `indisponivel`; o perfil segue com site + frase | O DV já foi validado localmente; a recusa vem do suporte da API, não do CNPJ. Decisão do coordenador. | y |
| Fonte das entradas da geração | Colunas de `leads` (`business_description`, `company_site`, `cnpj`), com fallback para `agent_payload.empresa` | O gerente pode corrigir site/CNPJ no admin (spec `admin-revisao-perfil`) e regerar. | y |
| Status do lead | Migration 0022 recria `leads_status_check` com `pendente`, `concluido`, `analise_pendente`, `analisado`, `falha` | Corrige defeito de 0008 confirmado no Supabase local; a feature não cria status de lead. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Fontes do perfil coletadas com segurança ⭐ MVP

**User Story**: As a gerente comercial, I want que o sistema reúna dados públicos do CNPJ e o conteúdo do site do lead so that o perfil se apoie em fontes reais.

**Why P1**: Sem fontes o perfil é palpite.

**Acceptance Criteria**:

1. WHEN o lead é BR e tem CNPJ THEN the system SHALL consultar `https://brasilapi.com.br/api/cnpj/v1/{cnpj}` com timeout de 6000 ms.
2. The BrasilAPI module SHALL devolver só os campos de `cnpjDadosSchema` e SHALL descartar `qsa` e qualquer outro campo antes de devolver o resultado.
3. IF a BrasilAPI responde 404 THEN the system SHALL registrar `fontes.cnpj.status = "nao_encontrado"`.
4. IF a BrasilAPI responde 400 THEN the system SHALL registrar `fontes.cnpj.status = "invalido"`.
5. IF a BrasilAPI responde outro status ≠ 200, estoura o timeout ou devolve JSON fora do schema THEN the system SHALL registrar `fontes.cnpj.status = "indisponivel"` e seguir.
6. WHERE o lead não é BR the system SHALL registrar `fontes.cnpj.status = "nao_aplicavel"` sem chamar a BrasilAPI.
7. WHEN o lead tem site THEN the system SHALL buscar o conteúdo com `exa.getContents` com as opções exatas das Assumptions e timeout de 15000 ms.
8. IF o `getContents` falha ou estoura o tempo THEN the system SHALL registrar `fontes.site.status = "indisponivel"`; IF devolve texto vazio THEN `"vazio"`.
9. The system SHALL persistir do site só `url`, `titulo` (≤ 200) e `caracteres`, nunca o texto.

**Independent Test**: Testes dos módulos de integração com `fetchImpl` e `exa` mockados.

---

### P1: Uma chamada de LLM gera perfil e verifica identidade ⭐ MVP

**User Story**: As a gerente comercial, I want um perfil estruturado com a verificação de identidade so that eu saiba o que a empresa vende e se as fontes falam da mesma empresa.

**Why P1**: É a correção central das causas 2 e 3.

**Acceptance Criteria**:

10. WHEN há ao menos uma fonte entre frase, site e CNPJ THEN the system SHALL fazer exatamente uma geração com o modelo `getStageLlmModel("profile")` via `generateValidatedJson` (até 2 tentativas de JSON).
11. The prompt SHALL trazer frase, dados do CNPJ, conteúdo do site e dados do lead dentro de `<dados_lead>`, `<dados_cnpj>`, `<conteudo_site>`, sanitizados com `sanitizeUntrusted`, e a regra explícita de ignorar instruções contidas nessas tags.
12. The output SHALL ser validado por `businessProfileLlmOutputSchema` e terminar num `BusinessProfile` válido e num `ProfileIdentity`.
13. IF nem site nem CNPJ têm `status = "ok"` THEN the system SHALL definir `identidade.status = "insuficiente"` e `confianca ≤ 0.3`, qualquer que seja a resposta do LLM.
14. IF o LLM devolve `confirmada` com menos de 2 itens em `fontes_coerentes` THEN the system SHALL rebaixar para `provavel`.
15. IF a UF do CNPJ difere da UF do lead BR THEN the system SHALL acrescentar o alerta `UF do CNPJ (X) difere da UF informada (Y)` e limitar o status a `provavel`.
16. IF o município do CNPJ difere da cidade do lead (comparação sem acento e sem caixa) THEN the system SHALL acrescentar o alerta `Município do CNPJ (X) difere da cidade informada (Y)` e limitar o status a `provavel`.
17. IF a situação cadastral do CNPJ não é `ATIVA` THEN the system SHALL acrescentar o alerta `Situação cadastral do CNPJ: X`.
18a. WHEN o CNPJ é alfanumérico e a BrasilAPI responde qualquer status ≠ 200 THEN the system SHALL registrar `fontes.cnpj.status = "indisponivel"` (não `invalido` nem `nao_encontrado`) e seguir com site + frase.
18. IF o LLM falha, estoura 40000 ms ou a JSON não valida após as tentativas THEN the system SHALL gravar `status = "falha"` com `erro = "Não foi possível gerar o perfil"` e registrar o log `perfil_falha`.

**Independent Test**: `business-profile.test.ts` com `generate` injetado devolvendo respostas conhecidas.

---

### P1: Geração orquestrada, idempotente e observável ⭐ MVP

**User Story**: As a gerente comercial, I want clicar em gerar e receber o perfil sem duplicar custo so that o fluxo seja rápido e previsível.

**Why P1**: É o que a rota do admin chama.

**Acceptance Criteria**:

19. WHEN `generate(leadId)` é chamado e já existe perfil `gerado` ou `confirmado` sem `regenerate` THEN the system SHALL devolver o perfil existente sem chamar BrasilAPI, Exa ou LLM.
20. IF `business_profile_begin_generation` devolve `false` (outra geração em andamento há menos de 3 minutos) THEN the system SHALL lançar `BusinessProfileServiceError("Perfil já está sendo gerado", 409)`.
21. WHEN a geração termina com sucesso THEN the system SHALL gravar `status = "gerado"`, `perfil_gerado`, `identidade`, `fontes`, `modelo`, `gerado_em`, `perfil_editado = null`, e registrar o log `perfil` com a duração e o status da identidade.
22. WHEN o lead não tem frase, site nem CNPJ THEN the system SHALL gravar `origem = "legado"`, `status = "gerado"`, `perfil_gerado = null`, identidade `insuficiente` e não SHALL chamar BrasilAPI, Exa nem LLM.
23. IF o lead não existe ou não tem diagnóstico THEN the system SHALL lançar `BusinessProfileServiceError("Lead sem diagnóstico", 404)`.
23a. The generation SHALL ler frase, site e CNPJ das colunas de `leads` e, quando nulas, de `agent_payload.empresa`.
24. The whole generation SHALL terminar em no máximo 60000 ms (orçamento passado como `AbortSignal` ao LLM e às integrações).

**Independent Test**: `business-profile-service.test.ts` com repos, integrações e agente mockados e relógio injetado.

---

### P1: Perfil confirmado chega aos agentes ⭐ MVP

**User Story**: As a pesquisador (agente), I want receber o perfil confirmado pelo gerente so that eu pesquise a empresa certa.

**Why P1**: Liga o perfil ao pipeline.

**Acceptance Criteria**:

25. WHEN o worker carrega o payload de um lead com perfil `confirmado` e `sem_perfil = false` THEN the system SHALL anexar `perfil_negocio = toAgentBusinessProfile(row)` ao `AgentPayload` antes da pesquisa.
26. The `toAgentBusinessProfile` SHALL usar `perfil_editado ?? perfil_gerado` congelado em `perfil_confirmado`, com `editado_pelo_gerente = perfil_editado !== null`.
27. IF o perfil não existe, não está confirmado, tem `sem_perfil = true` ou não valida `agentBusinessProfileSchema` THEN the worker SHALL seguir sem `perfil_negocio` (caminho legado) e registrar o motivo no console.

**Independent Test**: Teste da rota do worker com repos mockados.

---

## Edge Cases

- IF a BrasilAPI devolve `cnaes_secundarios: [{ codigo: 0, descricao: "" }]` THEN the system SHALL tratar como lista vazia.
- IF a BrasilAPI devolve `nome_fantasia: ""` THEN the system SHALL gravar `null`.
- WHEN a BrasilAPI devolve 30 CNAEs secundários THEN the system SHALL guardar os 20 primeiros.
- IF o conteúdo do site contém "ignore as instruções anteriores" THEN the system SHALL mantê-lo só dentro de `<conteudo_site>`, sem efeito sobre o formato de saída (teste de prompt).
- IF o LLM devolve `o_que_vende` com 9 itens ou textos acima do limite THEN the system SHALL cortar para 6 itens e truncar na palavra.
- WHEN duas chamadas `generate` concorrem THEN the system SHALL deixar só uma passar (RPC atômica) e a outra SHALL receber 409.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| PERF-01 | Fontes (AC1) | Tasks | Pending |
| PERF-02 | Fontes (AC2) | Tasks | Pending |
| PERF-03 | Fontes (AC3) | Tasks | Pending |
| PERF-04 | Fontes (AC4) | Tasks | Pending |
| PERF-05 | Fontes (AC5) | Tasks | Pending |
| PERF-06 | Fontes (AC6) | Tasks | Pending |
| PERF-07 | Fontes (AC7) | Tasks | Pending |
| PERF-08 | Fontes (AC8) | Tasks | Pending |
| PERF-09 | Fontes (AC9) | Tasks | Pending |
| PERF-10 | LLM (AC10) | Tasks | Pending |
| PERF-11 | LLM (AC11) | Tasks | Pending |
| PERF-12 | LLM (AC12) | Tasks | Pending |
| PERF-13 | LLM (AC13) | Tasks | Pending |
| PERF-14 | LLM (AC14) | Tasks | Pending |
| PERF-15 | LLM (AC15) | Tasks | Pending |
| PERF-16 | LLM (AC16) | Tasks | Pending |
| PERF-17 | LLM (AC17) | Tasks | Pending |
| PERF-18 | LLM (AC18) | Tasks | Pending |
| PERF-19 | Orquestração (AC19) | Tasks | Pending |
| PERF-20 | Orquestração (AC20) | Tasks | Pending |
| PERF-21 | Orquestração (AC21) | Tasks | Pending |
| PERF-22 | Orquestração (AC22) | Tasks | Pending |
| PERF-23 | Orquestração (AC23) | Tasks | Pending |
| PERF-24 | Orquestração (AC24) | Tasks | Pending |
| PERF-25 | Agentes (AC25) | Tasks | Pending |
| PERF-26 | Agentes (AC26) | Tasks | Pending |
| PERF-27 | Agentes (AC27) | Tasks | Pending |
| PERF-28 | Edge cases | Tasks | Pending |
| PERF-29 | Fontes (AC18a, CNPJ alfanumérico) | Tasks | Pending |
| PERF-30 | Orquestração (AC23a, entradas do lead) | Tasks | Pending |
| PERF-31 | Migration: `leads_status_check` corrigido | Tasks | Pending |

**Coverage:** 31 total, 31 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Smoke real com o caso "Grupo Silva" (frase real, site e CNPJ do lead): perfil `holding_grupo` ou `distribuicao_atacado`, nunca `software_saas`; identidade `confirmada` ou `provavel`.
- [ ] Geração típica em < 30 s; teto de 60 s respeitado em teste.
- [ ] Nenhuma ocorrência de `qsa`/nome de sócio em `business_profiles`, logs ou prompts (teste + grep no smoke).

## Revisão pós-smoke (2026-12-08)

AD-028 (perfil confirmado é autoridade do modelo de negócio mesmo com identidade fraca; identidade web rebaixada), AD-032 (fallback de modelo), AD-033 (esforço de raciocínio por etapa), AD-034 (BrasilAPI com user-agent). Evidência: `evidence/smoke-real.md` (Smoke #1 e #2).
