# Revisão do perfil pelo gerente antes do relatório — Specification

## Problem Statement

Hoje "Gerar relatório" no `/admin` enfileira direto o pipeline completo (pesquisa, juiz, análise, redator, Arsenal, PDF, e-mail). Se a empresa foi entendida errado, o gerente só descobre no PDF, depois de gastar tempo e tokens. O dono quer um passo de revisão: o sistema gera só o perfil do negócio, o gerente revisa/edita e só então confirma a geração do relatório.

## Goals

- [ ] Nenhum relatório novo é enfileirado sem perfil confirmado (ou "gerar sem perfil" explícito do gerente).
- [ ] O gerente vê e edita o perfil em uma tela e confirma em um clique.
- [ ] Toda edição e confirmação registra quem e quando.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Editar a frase do lead no admin | Não pedido; o gerente corrige o perfil diretamente. Site e CNPJ são editáveis (P1 abaixo). |
| Histórico de versões do perfil | Guardamos gerado + editado + confirmado; histórico completo é Fase 2. |
| Aprovação por mais de um gerente | Não pedido. |
| Mostrar o perfil no portal público `/r` | Material interno do gerente. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Geração do perfil síncrona ou na fila | Síncrona na rota interna, orçamento de 60 s, spinner no admin | "Rápido" segundo o dono; não mexe nas RPCs da fila pgmq. | y (AD-019) |
| Onde fica a revisão | Página nova `/admin/leads/[leadId]/perfil`; "Gerar relatório" (lista e detalhe do lead) navega para ela | Tela dedicada cabe o formulário de edição sem poluir o dashboard. | y |
| Quando a página gera | Ao abrir, faz GET; sem perfil → dispara `generate` uma vez automaticamente; com perfil existente → mostra, sem LLM | Abrir a página é o clique do gerente; recarregar não gera de novo (idempotente). | y |
| `generateReport` sem perfil confirmado | 409 "Confirme o perfil do negócio antes de gerar o relatório" | Fecha o atalho da rota `reprocess`. | y |
| Edição depois de confirmar | Permitida; volta o status para `gerado` e exige nova confirmação | Mantém "confirmado" = o que foi para o pipeline. | y |
| Lead legado | Tela mostra aviso "Este lead não informou frase, site nem CNPJ" com duas ações: preencher o perfil manualmente e confirmar, ou "Gerar sem perfil" | O gerente decide; o pipeline legado continua disponível. | y |
| Perfil em `falha` | Mesmas duas ações + "Tentar novamente" | Falha não bloqueia o relatório. | y |
| Relatório já na fila ao confirmar | Perfil fica `confirmado`; resposta 409 "Relatório já está na fila ou em processamento" | Mesmo comportamento atual do `generateReport`. | y |
| Leads com relatório antigo (já `analisado`) | Botão continua "Gerar relatório" e leva à revisão; o perfil é gerado na primeira vez | Reprocessar passa a exigir perfil como todo o resto. | y |

| Site e CNPJ editáveis pelo gerente | Sim, para qualquer lead (inclusive legado); gravados nas colunas de `leads`, com autoria em `business_profiles.entradas_editadas_*`; o gerente regera o perfil depois | Decisão do coordenador (2026-12-08). | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Gerar e ver o perfil antes do relatório ⭐ MVP

**User Story**: As a gerente comercial, I want ver o perfil do negócio que o sistema entendeu antes de gerar o relatório so that eu corrija o entendimento cedo.

**Why P1**: É a decisão 3 do dono.

**Acceptance Criteria**:

1. WHEN o gerente clica "Gerar relatório" na lista do `/admin` ou no detalhe do lead THEN the system SHALL navegar para `/admin/leads/{leadId}/perfil` sem chamar `/api/admin-proxy/analysis/reprocess`.
2. WHEN a página de perfil abre e `GET` devolve `profile: null` THEN the page SHALL chamar `POST /api/admin-proxy/business-profile/generate` uma única vez e mostrar "Gerando o perfil do negócio…" até a resposta.
3. WHEN `GET` devolve um perfil existente THEN the page SHALL mostrá-lo sem chamar `generate`.
4. The page SHALL mostrar: entradas do lead (frase, site, CNPJ formatado), fontes (status de CNPJ e site, razão social, CNAE principal, município/UF), identidade (status, confiança em %, justificativa, alertas) e os campos do perfil.
5. WHEN o gerente clica "Regerar perfil" e confirma o aviso "As edições serão descartadas" THEN the page SHALL chamar `generate` com `regenerate: true`.
6. The internal route `POST /api/admin/business-profile/generate` SHALL exigir `x-internal-api-key` válido (401) e gerente autenticado (401), validar `{ leadId: uuid, regenerate?: boolean }` com `.strict()` (400) e mapear `BusinessProfileServiceError` para o status dele.
7. The internal route `GET /api/admin/business-profile/[leadId]` SHALL exigir as mesmas autenticações, validar `leadId` como UUID (400) e devolver `{ profile: BusinessProfileDTO | null }`.

**Independent Test**: Teste da página com cliente mockado + testes das rotas com service mockado.

---

### P1: Editar o perfil ⭐ MVP

**User Story**: As a gerente comercial, I want corrigir campos do perfil so that a pesquisa parta do entendimento certo.

**Why P1**: Revisão sem edição não resolve o problema.

**Acceptance Criteria**:

8. The editor SHALL permitir editar todos os campos de `BusinessProfile`: textos (`descricao_curta`, `modelo_negocio_detalhe`, `clientes_alvo`), selects (`modelo_negocio` com rótulos em português, `publico`) e listas (`o_que_vende`, `canais`, `palavras_chave_mercado`, `tipos_concorrente`) com adicionar/remover item.
9. The editor SHALL validar com `businessProfileSchema` no cliente e mostrar o erro ao lado do campo antes de salvar.
10. WHEN o gerente salva THEN the system SHALL chamar `PUT /api/admin-proxy/business-profile/{leadId}` com `{ perfil }`.
11. The internal route `PUT` SHALL validar `{ perfil: businessProfileSchema }` `.strict()` (400 com `issues`) e chamar `service.saveEdits(leadId, perfil, manager)`.
12. WHEN `saveEdits` roda THEN the system SHALL gravar `perfil_editado`, `editado_por` (id do gerente da sessão), `editado_por_email`, `editado_em` e `status = "gerado"`.
13. IF o perfil está `gerando` THEN `saveEdits` SHALL lançar 409 "Perfil em geração; aguarde".
14. IF não existe perfil para o lead THEN `saveEdits` SHALL lançar 404 "Perfil não encontrado".
15. WHERE o perfil é `legado` (sem `perfil_gerado`) ou está em `falha` the editor SHALL abrir vazio, com `modelo_negocio` pré-selecionado por `SEGMENTO_PARA_MODELO[segmento]`, e `saveEdits` SHALL aceitar o primeiro perfil completo.

**Independent Test**: Teste do editor com edição e erro de validação; teste do service.

---

### P1: Confirmar e gerar o relatório ⭐ MVP

**User Story**: As a gerente comercial, I want confirmar o perfil e disparar o relatório num clique so that o pipeline rode com o perfil revisado.

**Why P1**: Fecha o fluxo.

**Acceptance Criteria**:

16. WHEN o gerente clica "Confirmar e gerar" THEN the page SHALL enviar `POST /api/admin-proxy/business-profile/confirm` com `{ leadId, perfil }` (o perfil na tela, com edições não salvas).
17. WHEN `confirm` recebe `perfil` THEN the service SHALL gravar a edição (se diferente de `perfil_gerado`), depois `status = "confirmado"`, `perfil_confirmado`, `confirmado_por`, `confirmado_por_email`, `confirmado_em`, `modelo_negocio`, `pais`, `uf`, `municipio`, registrar o log `perfil_confirmado` e chamar `adminService.generateReport(leadId)`.
18. WHEN `confirm` recebe `semPerfil: true` THEN the service SHALL gravar `status = "confirmado"`, `sem_perfil = true`, `perfil_confirmado = null` e seguir para `generateReport`.
19. IF `perfil` e `semPerfil: true` vêm juntos, ou nenhum dos dois vem e o perfil não tem `perfil_gerado`/`perfil_editado` THEN the route SHALL responder 400.
20. WHEN `generateReport` enfileira com sucesso THEN the internal route SHALL acionar o worker (`dispatchWorker`) e responder `{ ok: true, queued: true }`.
21. The `adminService.generateReport` SHALL lançar 409 "Confirme o perfil do negócio antes de gerar o relatório" quando o perfil do lead não está `confirmado`, inclusive quando chamado por `/api/admin/analysis/reprocess`.
22. WHEN a confirmação termina THEN the page SHALL navegar para `/admin/leads/{leadId}` e mostrar o toast "Relatório enfileirado — atualizando automaticamente".
23. IF `confirm` devolve 409 THEN the page SHALL mostrar a mensagem do servidor num toast e permanecer na página.

**Independent Test**: Teste do service `confirm` + teste de `generateReport` com perfil não confirmado + teste da página.

---

### P2: Observabilidade e limites

**User Story**: As a dono do produto, I want ver no log da fila quando o perfil foi gerado e confirmado so that eu acompanhe custo e uso.

**Why P2**: Útil, não bloqueia o fluxo.

**Acceptance Criteria**:

24. The admin "Fila / Log" SHALL rotular os steps `perfil` ("Perfil gerado"), `perfil_falha` ("Falha no perfil") e `perfil_confirmado` ("Perfil confirmado").
25. The middleware SHALL limitar `POST /api/admin-proxy/business-profile/generate` a 10 por minuto por IP, `POST .../confirm` a 10 por minuto e `GET`/`PUT /api/admin-proxy/business-profile/*` a 60 por minuto, respondendo 429.
26. The internal routes SHALL nunca devolver stack ou mensagem interna: erro inesperado → 500 `{ error: "Erro interno" }`.

---

### P1: Corrigir site e CNPJ do lead e regerar ⭐ MVP

**User Story**: As a gerente comercial, I want informar ou corrigir o site e o CNPJ de qualquer lead, inclusive dos antigos, so that o perfil seja gerado a partir de fontes certas.

**Why P1**: Decisão do coordenador; destrava os leads legados.

**Acceptance Criteria**:

28. The perfil page SHALL mostrar um formulário "Site e CNPJ do lead" com os valores atuais (colunas de `leads`, ou do payload quando nulas), com o CNPJ visível só para lead BR.
29. WHEN o gerente salva THEN the page SHALL chamar `PUT /api/admin-proxy/business-profile/{leadId}/inputs` com `{ companySite, cnpj }`; a rota interna SHALL exigir chave interna e gerente (401), validar com `.strict()`, `normalizeCompanySite` e `isValidCnpj` (numérico ou alfanumérico) e responder 400 com `issues` em caso de erro.
30. WHEN a entrada é válida THEN `service.updateInputs` SHALL gravar `company_site` e `cnpj` normalizados em `leads` (`leadRepo.updateCompanyIdentifiers`) e `entradas_editadas_por` (id da sessão), `entradas_editadas_por_email`, `entradas_editadas_em` em `business_profiles`.
31. IF o lead não é BR e `cnpj` vem preenchido THEN the service SHALL responder 400 "CNPJ só se aplica a empresas no Brasil"; IF o perfil está `gerando` THEN 409 "Perfil em geração; aguarde".
32. WHEN o salvamento termina THEN the page SHALL mostrar "Site e CNPJ atualizados" e o botão "Regerar perfil com os novos dados", que chama `generate` com `regenerate: true`.
33. WHEN um lead legado recebe site ou CNPJ e o perfil é regerado THEN the generation SHALL seguir o caminho normal (BrasilAPI, site, LLM), não o legado (PERF-30).

**Independent Test**: Testes do service, da rota `/inputs` e da página com cliente mockado.

---

## Edge Cases

- WHEN o gerente abre a página de um lead sem diagnóstico THEN the page SHALL mostrar "Diagnóstico não encontrado" (404 do service) sem tentar gerar.
- IF dois gerentes clicam "Gerar relatório" ao mesmo tempo THEN um recebe o perfil e o outro 409 "Perfil já está sendo gerado"; a página do segundo SHALL tentar `GET` de novo após 5 s.
- IF o gerente edita, não salva e clica "Regerar perfil" THEN the page SHALL avisar que as edições serão perdidas.
- WHEN o perfil confirmado é editado THEN o status volta a `gerado` e o botão "Confirmar e gerar" reaparece.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| REV-01 | Ver (AC1) | Tasks | Pending |
| REV-02 | Ver (AC2) | Tasks | Pending |
| REV-03 | Ver (AC3) | Tasks | Pending |
| REV-04 | Ver (AC4) | Tasks | Pending |
| REV-05 | Ver (AC5) | Tasks | Pending |
| REV-06 | Ver (AC6) | Tasks | Pending |
| REV-07 | Ver (AC7) | Tasks | Pending |
| REV-08 | Editar (AC8) | Tasks | Pending |
| REV-09 | Editar (AC9) | Tasks | Pending |
| REV-10 | Editar (AC10) | Tasks | Pending |
| REV-11 | Editar (AC11) | Tasks | Pending |
| REV-12 | Editar (AC12) | Tasks | Pending |
| REV-13 | Editar (AC13) | Tasks | Pending |
| REV-14 | Editar (AC14) | Tasks | Pending |
| REV-15 | Editar (AC15) | Tasks | Pending |
| REV-16 | Confirmar (AC16) | Tasks | Pending |
| REV-17 | Confirmar (AC17) | Tasks | Pending |
| REV-18 | Confirmar (AC18) | Tasks | Pending |
| REV-19 | Confirmar (AC19) | Tasks | Pending |
| REV-20 | Confirmar (AC20) | Tasks | Pending |
| REV-21 | Confirmar (AC21) | Tasks | Pending |
| REV-22 | Confirmar (AC22) | Tasks | Pending |
| REV-23 | Confirmar (AC23) | Tasks | Pending |
| REV-24 | Observabilidade (AC24) | Tasks | Pending |
| REV-25 | Observabilidade (AC25) | Tasks | Pending |
| REV-26 | Observabilidade (AC26) | Tasks | Pending |
| REV-27 | Edge cases | Tasks | Pending |
| REV-28 | Corrigir entradas (AC28) | Tasks | Pending |
| REV-29 | Corrigir entradas (AC29) | Tasks | Pending |
| REV-30 | Corrigir entradas (AC30) | Tasks | Pending |
| REV-31 | Corrigir entradas (AC31) | Tasks | Pending |
| REV-32 | Corrigir entradas (AC32) | Tasks | Pending |
| REV-33 | Corrigir entradas (AC33) | Tasks | Pending |

**Coverage:** 33 total, 33 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Smoke: do clique "Gerar relatório" ao PDF no e-mail passando pela revisão, com o perfil confirmado gravado e visível no `research` do `market_insights`.
- [ ] `POST /api/admin-proxy/analysis/reprocess` para lead sem perfil confirmado devolve 409.
