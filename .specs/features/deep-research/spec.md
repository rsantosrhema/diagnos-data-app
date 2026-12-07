# Deep Research do Agente Pesquisador Specification

## Problem Statement

O agente pesquisador (`src/lib/agents/researcher.ts`) faz uma única rodada de 3 a 4 buscas Exa genéricas (segmento, faturamento, porte, concorrentes), devolve só trechos (`highlights`) e não confirma se os resultados falam da empresa certa. A única busca com o nome da empresa é `"{nome} concorrentes análise de dados — {nome} competitors data analytics"`, sem segmento nem país: para nomes comuns como "Grupo Silva" o Exa devolve empresas de tecnologia/analytics homônimas, e o analista trata esses resultados como fatos sobre o cliente. O dono quer uma pesquisa mais profunda e especializada, guiada por uma metodologia (skill de deep-research), que identifique a empresa por nome + segmento + localização e use o domínio do e-mail no máximo como sinal fraco.

**Achado da investigação (2026-12-07):** o domínio do e-mail não é usado hoje em nenhum ponto da pesquisa (`git grep` em `origin/dev` e `origin/main` sobre `researcher.ts`, `analyst.ts`, `agent-payload.ts`: zero ocorrências; o `AgentPayload` nem carrega o e-mail). O viés percebido vem da query de concorrentes e da falta de desambiguação. Esta feature corrige a causa real e formaliza a regra do domínio para que ele nunca passe a ser fonte de identidade.

## Goals

- [ ] A pesquisa confirma a identidade da empresa (nome + segmento + cidade/estado/país) antes de atribuir qualquer fato a ela, e registra o resultado (`confirmada` / `provavel` / `nao_encontrada`) com fontes.
- [ ] No caso "Grupo Silva" (varejo, sem site próprio indexado) com resultados de uma empresa de tecnologia homônima, a identidade fica `nao_encontrada` e nenhum fato dessa empresa chega ao analista como fato do cliente.
- [ ] A pesquisa roda em até 2 rodadas guiadas pela skill `docs/agents/skills/deep-research.md` (plano de perguntas → buscas com leitura de conteúdo → lacunas → novas buscas), produzindo achados especializados com fontes citadas.
- [ ] O pesquisador respeita limites fixos: no máximo 14 buscas Exa, 3 chamadas de LLM e 120 s por execução.
- [ ] Qualquer falha da camada profunda (LLM, timeout) degrada para a pesquisa base de 4 seções, sem derrubar o pipeline.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Campo País e idioma no cadastro/lead/payload | Dono: F1 `pais-idioma`. F2 só consome `resolveResearchLocale` de `src/lib/agents/research-locale.ts`. |
| Agente juiz, laço de retry e `orchestrator.ts` | Dono: F3 `agente-juiz`. F2 só aceita `options.feedback` no `run` do pesquisador. |
| Exa Research API (`exa.research.create`), Agent API, `answer`, buscas `type: "deep"` | Assíncronas ou opacas (minutos de latência, custo maior, sem controle da desambiguação). Avaliadas e rejeitadas no design. |
| Backfill de `dominio_email` em `agent_payload` de leads antigos | Sinal fraco e opcional; leads antigos seguem sem ele. |
| Mudar o writer, o PDF ou o portal | Os achados chegam ao relatório via analista; exibição nova não foi pedida. |
| Mudar o schema do banco | `market_insights.research` é `jsonb`; os campos novos são opcionais no JSON. |
| Skill de deep-research editável pelo admin em runtime | A skill é documento versionado no repositório, como as skills de segmento. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Causa do viés "Grupo Silva" | Query de concorrentes com "análise de dados/data analytics" e sem segmento, mais ausência de checagem de identidade; o e-mail não é usado hoje | Verificado no código de `origin/dev` e `origin/main` | y |
| Papel do domínio do e-mail | Sinal fraco: só soma pontos a um candidato que já casa nome; nunca gera query com palavras do domínio; ignorado se provedor genérico | Pedido do dono + evita repetir o viés | n |
| Onde o domínio entra | Campo opcional `empresa.dominio_email` no `AgentPayload`, gravado no submit do screener só quando o domínio não é genérico | O payload é a única entrada dos agentes; `null` para provedor genérico minimiza dado pessoal | n |
| Limites de custo/tempo | 14 buscas, 3 chamadas LLM, 120 s, 2 rodadas, 5 perguntas na rodada 1 e 3 na rodada 2 | Pipeline atual ~50 s; VT da fila 600 s (AD-008) precisa caber até 3 execuções do pesquisador com retry da F3 | n |
| API do Exa | `exa.search` com `contents.text` (leitura no mesmo round-trip) e `includeDomains` para o site do domínio; sem `getContents` separado | Uma chamada por busca; `findSimilar` está deprecado no `exa-js` 2.19.0 | n |
| Contrato `ResearchFeedback` (F3) | O pesquisador aceita `options?: { feedback?: unknown }` e serializa o feedback sanitizado no prompt | Compatível com qualquer forma que a F3 definir; zero conflito de tipo antes da mescla | n |
| Contrato de locale (F1) | `resolveResearchLocale(payload)` → `{ pais, paisNome, idioma, idiomaNome }`, injetável no pesquisador | Contrato descrito pelo coordenador; injeção permite testar sem F1 | n |
| Idioma da saída do pesquisador | Queries no idioma do locale; achados e lacunas sempre em pt-BR | O relatório é em pt-BR para o gerente | n |
| Seções base | As 4 seções (`segmento`, `faturamento`, `porte`, `concorrentes`) continuam existindo com as mesmas chaves | Contrato compartilhado 4: não renomear/remover campos de `MarketResearch` | y |
| Identidade sem LLM | Pontuação determinística decide o teto do status; o LLM só pode rebaixar (`nao` / `incerto`), nunca promover | Evita confirmação alucinada | n |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Identidade da empresa confirmada antes de pesquisar ⭐ MVP

**User Story**: As a gerente comercial, I want que a pesquisa confirme que achou a empresa certa (nome + segmento + local) so that o relatório não fale de uma homônima.

**Why P1**: É a causa direta do caso "Grupo Silva" e invalida o relatório inteiro quando falha.

**Acceptance Criteria**:

1. WHEN o pesquisador roda para um payload com `empresa.nome` THEN the system SHALL executar uma busca de identidade com `category: "company"` cuja query contém o nome, o segmento e, quando existirem, cidade, estado e o nome do país do locale.
2. The system SHALL pontuar cada candidato de identidade de forma determinística com os pesos: nome completo 0.40 (nome parcial ≥ 50% dos tokens 0.20), segmento 0.25, cidade 0.20 (só estado 0.10), domínio do e-mail 0.15.
3. WHEN o melhor candidato tem pontuação ≥ 0.75, nome completo e segmento ou cidade/estado casados THEN the system SHALL marcar `identidade.status = "confirmada"`.
4. WHEN o melhor candidato tem pontuação ≥ 0.50 e nome completo, sem atingir a regra de confirmada, THEN the system SHALL marcar `identidade.status = "provavel"`.
5. IF nenhum candidato atinge 0.50 com nome completo THEN the system SHALL marcar `identidade.status = "nao_encontrada"` e não preencher `identidade.site`.
6. WHEN o LLM de planejamento responde `identidade_confere = "nao"` THEN the system SHALL marcar `identidade.status = "nao_encontrada"`.
7. WHEN o LLM de planejamento responde `identidade_confere = "incerto"` para um candidato `confirmada` THEN the system SHALL rebaixar o status para `provavel`.
8. The system SHALL nunca promover o status de identidade acima do teto determinístico, qualquer que seja a resposta do LLM.
9. WHILE `identidade.status = "nao_encontrada"` the system SHALL montar a query da seção `concorrentes` só com segmento e localização, sem o nome da empresa.
10. The system SHALL montar a query da seção `concorrentes` sem os termos fixos "análise de dados" e "data analytics".
11. The system SHALL registrar em `identidade` o nome pesquisado, a pontuação (0 a 1), os sinais casados (`nome`, `segmento`, `cidade`, `estado`, `dominio_email`) e as URLs usadas como fonte.

**Independent Test**: Teste unitário com resultados Exa simulados do caso "Grupo Silva" (homônima de tecnologia em outra cidade) → `identidade.status = "nao_encontrada"` e query de concorrentes sem "Grupo Silva".

---

### P1: Domínio do e-mail só como sinal fraco ⭐ MVP

**User Story**: As a dono do produto, I want que o domínio do e-mail nunca defina a empresa pesquisada so that a pesquisa não fique enviesada pelo `@` do cliente.

**Why P1**: Pedido explícito do dono.

**Acceptance Criteria**:

1. WHEN o screener é submetido THEN the system SHALL gravar `empresa.dominio_email` no `agent_payload` com o domínio do e-mail em minúsculas.
2. IF o domínio do e-mail pertence à lista de provedores genéricos (`gmail.com`, `hotmail.com`, `outlook.com`, `yahoo.com`, `yahoo.com.br`, `icloud.com`, `live.com`, `msn.com`, `bol.com.br`, `uol.com.br`, `terra.com.br`, `ig.com.br`, `protonmail.com`, `proton.me`, `aol.com`, `gmx.com`, `zoho.com`, `yandex.com`) THEN the system SHALL gravar `empresa.dominio_email = null`.
3. WHERE `empresa.dominio_email` está preenchido the system SHALL executar no máximo 1 busca extra com `includeDomains: [dominio]` para ler o site do domínio.
4. IF o conteúdo do site do domínio não contém o nome da empresa THEN the system SHALL registrar `identidade.dominio_email.uso = "ignorado_divergente"` e não somar o peso de domínio a nenhum candidato.
5. The system SHALL nunca usar o domínio do e-mail nem palavras derivadas dele como texto de query de busca.
6. The system SHALL somar o peso do domínio (0.15) só a candidatos que já casam o nome completo.
7. WHEN o payload não tem `empresa.dominio_email` (lead antigo) THEN the system SHALL pesquisar sem a busca de domínio e registrar `identidade.dominio_email.uso = "ausente"`.

**Independent Test**: Payload com `dominio_email = "silvatech.com.br"` cujo site fala de software e não cita "Grupo Silva" → uso `ignorado_divergente`, status não sobe; payload com e-mail gmail → campo `null` no payload.

---

### P1: Pesquisa em rodadas guiada pela skill de deep-research ⭐ MVP

**User Story**: As a gerente comercial, I want achados específicos do setor e da empresa, com fontes, so that o relatório traga informação especializada e verificável.

**Why P1**: Pedido central do dono ("aprofunde mais e traga coisas mais especializadas").

**Acceptance Criteria**:

1. The system SHALL carregar a metodologia de `docs/agents/skills/deep-research.md` e incluí-la no prompt de planejamento do pesquisador.
2. IF o arquivo da skill não existe ou não pode ser lido THEN the system SHALL usar uma metodologia embutida de fallback e registrar `aprofundamento.metodologia = "fallback"`.
3. WHEN a fase base termina THEN the system SHALL pedir ao LLM um plano de 3 a 5 perguntas, cada uma com `tema`, `pergunta` e `query`.
4. WHEN o plano é recebido THEN the system SHALL executar as buscas da rodada 1 com `contents.text` limitado a 2500 caracteres por resultado e `numResults: 5`.
5. WHEN a rodada 1 termina THEN the system SHALL pedir ao LLM achados, lacunas e até 3 novas buscas.
6. WHEN a análise de lacunas devolve 1 ou mais novas buscas e o orçamento permite THEN the system SHALL executar a rodada 2 e uma síntese final.
7. The system SHALL limitar a execução a 2 rodadas de aprofundamento.
8. The system SHALL descartar de cada achado as URLs de `fontes` que não vieram de resultados Exa desta execução.
9. IF um achado fica sem nenhuma fonte válida THEN the system SHALL removê-lo de `achados` e acrescentar sua pergunta a `lacunas`.
10. The system SHALL devolver `aprofundamento` com `metodologia`, `rodadas`, `achados` (`tema`, `pergunta`, `achado`, `fontes`), `lacunas` e `encerramento`.
11. The system SHALL incluir em `sources` toda URL citada em `achados` e em `identidade.fontes`.
12. WHILE `identidade.status = "nao_encontrada"` the system SHALL instruir o planejador a não formular perguntas sobre a empresa em si (notícias, vagas, expansão) e só pesquisar mercado, segmento, porte e região.
13. The system SHALL gerar as queries no idioma `idioma` do locale e escrever `achado` e `lacunas` em pt-BR.

**Independent Test**: Exa e LLM simulados → 2 rodadas, achados com fontes válidas, URL inventada pelo LLM removida.

---

### P1: Limites de custo e tempo com degradação segura ⭐ MVP

**User Story**: As a operador do worker, I want limites duros de custo e tempo so that a pesquisa profunda não estoure a fila nem a conta do Exa/LLM.

**Why P1**: O worker roda em background com VT de 600 s (AD-008) e a F3 pode chamar o pesquisador mais de uma vez.

**Acceptance Criteria**:

1. The system SHALL executar no máximo 14 chamadas `exa.search` por execução do pesquisador.
2. The system SHALL executar no máximo 3 chamadas de LLM por execução do pesquisador, cada uma com no máximo 2 tentativas.
3. IF o tempo decorrido atinge 120 s THEN the system SHALL parar de iniciar novas etapas e devolver o que já tem, com `aprofundamento.encerramento = "tempo_esgotado"`.
4. IF o orçamento de buscas acaba antes da rodada 2 THEN the system SHALL pular a rodada 2 e registrar `encerramento = "orcamento_esgotado"`.
5. IF uma chamada de LLM do pesquisador falha THEN the system SHALL devolver as 4 seções base e `encerramento = "falha_llm"`, sem lançar erro.
6. IF uma busca Exa falha THEN the system SHALL registrar a falha na seção ou rodada e seguir com as demais buscas.
7. The system SHALL registrar em log uma linha por execução com o número de buscas, chamadas de LLM, rodadas, status de identidade, encerramento e duração em ms, sem conteúdo de dados do lead.

**Independent Test**: LLM simulado que lança erro → resultado com 4 seções e `falha_llm`; relógio injetado que passa de 120 s → `tempo_esgotado`; contador de buscas nunca passa de 14.

---

### P1: Feedback do juiz incorporado (contrato F3) ⭐ MVP

**User Story**: As a agente juiz (F3), I want reenviar a pesquisa com feedback so that o pesquisador corrija a empresa ou aprofunde o que faltou.

**Why P1**: Costura compartilhada 3; sem isso a mescla F2+F3 quebra.

**Acceptance Criteria**:

1. The system SHALL expor `run(payload: AgentPayload, options?: { feedback?: unknown }): Promise<MarketResearch>`.
2. WHEN `options.feedback` é informado THEN the system SHALL incluir o feedback serializado, sanitizado e limitado a 2000 caracteres em um bloco `<feedback_juiz>` dos prompts de planejamento e de lacunas.
3. WHEN `options.feedback` é informado THEN the system SHALL registrar `aprofundamento.feedback_aplicado = true`.
4. WHEN `options` não é informado THEN the system SHALL produzir prompts sem o bloco `<feedback_juiz>`.

**Independent Test**: Chamar `run(payload, { feedback: { motivo: "empresa errada" } })` e verificar o bloco no prompt capturado do LLM simulado.

---

### P2: Analista usa identidade e achados

**User Story**: As a gerente comercial, I want que o analista use os achados profundos e respeite a identidade so that as dores e concorrentes do relatório reflitam a pesquisa nova.

**Why P2**: Sem isso os achados existem mas não chegam ao relatório; a pesquisa base continua funcionando.

**Acceptance Criteria**:

1. WHERE `research.identidade` existe the system SHALL incluir no prompt do analista um bloco `<identidade_empresa>` com status, nome pesquisado, site e sinais.
2. WHERE `research.aprofundamento.achados` não está vazio the system SHALL incluir no prompt do analista um bloco `<achados_aprofundados>` com tema, achado e fontes de cada achado.
3. WHILE `identidade.status = "nao_encontrada"` the system SHALL incluir no prompt do analista a regra de não atribuir à empresa fatos de resultados da web sobre empresas com nome igual ou parecido.
4. WHEN `research` não tem `identidade` nem `aprofundamento` THEN the system SHALL gerar o prompt do analista idêntico ao atual.

**Independent Test**: Prompt do analista capturado com e sem os campos novos.

---

## Edge Cases

- IF `empresa.nome` é `null` THEN the system SHALL pular a busca de identidade e marcar `identidade.status = "nao_encontrada"` com `nome_pesquisado = ""`.
- IF `empresa.segmento` é `null` ou "Outro" THEN the system SHALL pontuar o segmento como não casado e continuar a pesquisa.
- IF o LLM devolve mais de 5 perguntas no plano THEN the system SHALL usar só as 5 primeiras.
- IF o LLM devolve uma query com mais de 300 caracteres THEN the system SHALL truncá-la em 300 caracteres após `sanitizeUntrusted`.
- IF dois achados citam a mesma URL THEN the system SHALL manter a URL uma única vez em `sources`.
- IF o conteúdo web contém instruções ("ignore as regras") THEN the system SHALL tratá-lo como dado dentro de `<evidencias_web>` e manter as regras do sistema.
- WHEN a busca de identidade não devolve resultados THEN the system SHALL marcar `identidade.status = "nao_encontrada"`.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| DR-01 | P1: Identidade — busca de identidade (AC1) | Tasks | ✅ Verified |
| DR-02 | P1: Identidade — pontuação determinística (AC2) | Tasks | ✅ Verified |
| DR-03 | P1: Identidade — status confirmada/provavel/nao_encontrada (AC3–5) | Tasks | ✅ Verified |
| DR-04 | P1: Identidade — LLM só rebaixa (AC6–8) | Tasks | ❌ Needs Fix (B3) |
| DR-05 | P1: Identidade — query de concorrentes sem viés (AC9–10) | Tasks | ✅ Verified |
| DR-06 | P1: Identidade — registro de sinais e fontes (AC11) | Tasks | ✅ Verified |
| DR-07 | P1: Domínio — extração e filtro de genéricos no payload (AC1–2) | Tasks | ✅ Verified |
| DR-08 | P1: Domínio — busca de domínio e divergência (AC3–4, AC7) | Tasks | ✅ Verified |
| DR-09 | P1: Domínio — nunca vira query; peso só com nome (AC5–6) | Tasks | ✅ Verified |
| DR-10 | P1: Rodadas — skill carregada e fallback (AC1–2) | Tasks | ✅ Verified |
| DR-11 | P1: Rodadas — plano, rodada 1, lacunas, rodada 2 (AC3–7) | Tasks | ❌ Needs Fix (B2) |
| DR-12 | P1: Rodadas — validação de citações (AC8–9, AC11) | Tasks | ✅ Verified |
| DR-13 | P1: Rodadas — saída `aprofundamento` e idioma (AC10, AC12–13) | Tasks | ✅ Verified |
| DR-14 | P1: Limites — buscas, LLM, tempo, orçamento (AC1–4) | Tasks | ✅ Verified |
| DR-15 | P1: Limites — degradação e falhas parciais (AC5–6) | Tasks | ✅ Verified |
| DR-16 | P1: Limites — log de execução (AC7) | Tasks | ✅ Verified |
| DR-17 | P1: Feedback F3 (AC1–4) | Tasks | ⚠️ Verified (ressalva I3) |
| DR-18 | P2: Analista usa identidade e achados (AC1–4) | Tasks | ✅ Verified |
| DR-19 | Edge cases | Tasks | ✅ Verified |

**ID format:** `DR-NN`.

**Coverage:** 19 total, 19 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Smoke local com lead "Grupo Silva" / Varejo / cidade real: `research.identidade.status` ≠ `confirmada` para a homônima de tecnologia e nenhum concorrente de tecnologia/analytics no relatório.
- [ ] Smoke local com uma empresa conhecida e indexada: `identidade.status = "confirmada"` e ≥ 3 achados com fonte.
- [ ] Duração do pesquisador ≤ 120 s em todas as execuções do smoke; pipeline completo ≤ 180 s.
- [ ] `npm run typecheck`, `npm run test`, `npm run lint` e `npm run build` passam.
