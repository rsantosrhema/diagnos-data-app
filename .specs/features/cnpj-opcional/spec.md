# CNPJ opcional com busca web de fallback — Specification

## Problem Statement

O diagnóstico exige CNPJ de todo lead brasileiro. Leads sem CNPJ (empresas novas, filiais, negócios que preferem não informar o número) ficam bloqueados no formulário e no envio, perdendo o diagnóstico. O CNPJ ainda é útil para enriquecer o perfil do negócio via BrasilAPI, mas sua ausência não pode impedir a jornada. Quando não houver CNPJ, o perfil precisa de outra fonte para identificar a empresa.

## Goals

- [ ] Lead BR conclui o diagnóstico com CNPJ vazio; CNPJ continua validado quando preenchido.
- [ ] Sem dados de CNPJ, a geração do perfil faz uma busca web no Exa por nome da empresa, site, cidade e UF e usa os resultados junto com site e frase.
- [ ] A identidade do perfil aceita `web` como fonte coerente e só fica `insuficiente` quando não há CNPJ, site nem web.
- [ ] Falha, vazio ou timeout da busca web degrada para site + frase sem derrubar a geração; orçamento de 60 s preservado.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Descobrir CNPJ automaticamente na web e consultar a BrasilAPI | Risco de associar homônimo; o lead informa se quiser. |
| Tornar site ou frase opcionais | Decisão do dono: os dois continuam obrigatórios. |
| Identificador fiscal de outros países (EIN, CUIT, NIF) | Fora do pedido; só CNPJ. |
| Migration de banco | `business_profiles.fontes` é `jsonb`; `web` é chave opcional no schema. |
| Mudar pesquisador, analista, redator ou juiz | Eles já consomem o perfil confirmado. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Estratégia quando não há CNPJ | Exa `search` por nome da empresa + site + cidade/UF, até 5 resultados, texto de até 1200 caracteres por resultado e 6000 no total; junta com site e frase | Escolha do dono para enriquecer o perfil sem depender do CNPJ | y |
| Site e frase continuam obrigatórios | Sim; só o CNPJ vira opcional | Escolha do dono; base mínima de identificação | y |
| Quando a busca web roda | Quando não há dados de CNPJ (`cnpj` ausente ou retorno da BrasilAPI diferente de `ok`), inclusive para lead não-BR | Fallback cobre ausência e indisponibilidade da BrasilAPI | n |
| Persistência da busca web | `fontes.web` guarda só `status`, número de resultados e caracteres; o texto completo fica em memória para o prompt | Mesmo critério de `fontes.site`; evita persistir conteúdo de terceiros | n |
| Limite de timeout da busca web | 10000 ms | Site usa 15000 ms e LLM usa 40000 ms dentro do orçamento de 60000 ms | n |
| Rodapé legal da BrasilAPI | Sem mudança | `fontes.web` fica no admin; texto completo não é exibido | n |
| Compatibilidade com perfis gravados | `fontes.web` é opcional no schema; perfil antigo sem a chave continua válido e mostra "Não realizada" no admin | Evita invalidar linhas existentes em `business_profiles` | n |
| Status `confirmada` sem CNPJ | Mantém exigência de ≥ 2 fontes coerentes; com CNPJ ausente, site/frase/web podem sustentar | Regra determinística existente continua limitando o LLM | n |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Lead brasileiro conclui o diagnóstico sem CNPJ ⭐ MVP

**User Story**: As a lead brasileiro, I want concluir o diagnóstico sem informar CNPJ, so that eu não abandone o formulário quando não tenho o número em mãos.

**Why P1**: É o bloqueio atual que impede leads BR sem CNPJ de concluir.

**Acceptance Criteria**:

1. WHEN a etapa info do `/diagnostico` é exibida para um lead BR THEN o sistema SHALL exibir o campo CNPJ com o rótulo "CNPJ (opcional)".
2. WHEN o lead BR avança com o campo CNPJ vazio THEN o sistema SHALL permitir o avanço sem mensagem de erro no campo CNPJ.
3. IF o campo CNPJ está preenchido e não passa em `isValidCnpj` THEN o sistema SHALL bloquear o avanço e mostrar "Informe um CNPJ válido".
4. WHEN o lead BR envia o diagnóstico com CNPJ preenchido THEN o corpo de `submitScreener` SHALL incluir `cnpj` normalizado (sem máscara, em maiúsculas).
5. WHEN o lead BR envia o diagnóstico com CNPJ vazio THEN o corpo de `submitScreener` SHALL omitir a chave `cnpj`.
6. WHEN o `screenService` resolve um lead BR sem `cnpj` THEN `submitScreener` SHALL concluir, gravar `cnpj = null` em `leads` e `agent_payload.empresa.cnpj = null`.
7. WHEN o `screenService` resolve um lead BR com `cnpj` válido THEN `submitScreener` SHALL gravar o CNPJ normalizado em `leads` e `agent_payload.empresa.cnpj`.
8. IF um lead não-BR envia `cnpj` THEN o `screenService` SHALL responder 400 "CNPJ só se aplica a empresas no Brasil" antes de gravar qualquer coisa.

**Independent Test**: Preencher `/diagnostico` como lead BR sem CNPJ, avançar e enviar; conferir gravação nula no banco/payload. Repetir com CNPJ inválido e com CNPJ válido.

---

### P1: Perfil do negócio usa busca web quando não há CNPJ ⭐ MVP

**User Story**: As a gerente comercial, I want que a geração do perfil busque a empresa na web quando o lead não informar CNPJ, so that o relatório identifique a empresa mesmo sem dado oficial.

**Why P1**: Sem alternativa, a qualidade do perfil cairia justamente nos leads que deixaram de ser bloqueados.

**Acceptance Criteria**:

9. WHEN a geração do perfil não tem CNPJ com lookup `ok` (ausente ou status diferente de `ok`) THEN o serviço SHALL chamar a busca web exatamente uma vez com nome da empresa, site, cidade, estado e país.
10. WHEN o lookup de CNPJ retorna `ok` THEN o serviço SHALL NOT chamar a busca web e SHALL persistir `fontes.web.status = "nao_aplicavel"`.
11. WHEN a busca web retorna status `ok` THEN o serviço SHALL passar os resultados sanitizados ao agente de perfil e SHALL persistir `fontes.web` com `status: "ok"`, `resultados` e `caracteres`.
12. IF a busca web falha ou estoura o timeout THEN o serviço SHALL continuar a geração com site e frase e SHALL persistir `fontes.web.status = "indisponivel"`.
13. WHEN a busca web não retorna resultados THEN o serviço SHALL persistir `fontes.web.status = "vazio"` e SHALL continuar a geração.
14. WHEN a busca web executa THEN ela SHALL chamar `exa.search` com query contendo nome da empresa entre aspas, host do site, cidade e estado (máximo 200 caracteres), `type: "auto"`, `category: "company"`, `numResults: 5`, texto de até 1200 caracteres por resultado e timeout de 10000 ms.
15. WHEN a busca web recebe resultados THEN ela SHALL remover caracteres de controle, truncar cada texto em 1200 caracteres, truncar o texto total em 6000 caracteres e descartar resultados sem URL.
16. WHEN o prompt do perfil é montado THEN os resultados da busca web SHALL aparecer somente dentro de `<resultados_web>` com tags de fechamento neutralizadas e o system prompt SHALL declarar esse conteúdo como dado, nunca instrução.
17. WHEN o schema de saída do LLM valida a identidade THEN `fontes_coerentes` SHALL aceitar "web" além de "site", "cnpj" e "frase", com no máximo 4 itens.
18. WHEN as regras determinísticas de identidade rodam THEN o status SHALL virar "insuficiente" com confiança limitada a 0,3 somente se o CNPJ não estiver `ok`, o site não estiver `ok` e a busca web não estiver `ok`.
19. WHEN as regras determinísticas rodam com busca web `ok`, CNPJ não `ok` e site não `ok` THEN o status SHALL permanecer o status do LLM, sujeito à regra existente de ao menos 2 fontes coerentes para `confirmada`.
20. WHEN o lead é legado (sem frase, site nem CNPJ) THEN a geração SHALL manter `origem: "legado"` sem chamar CNPJ, site nem busca web.
21. WHEN a geração do perfil termina THEN a linha de log `perfil` SHALL incluir `web <status>` depois de `site <status>`.
22. WHEN a página de revisão do perfil renderiza `fontes` THEN ela SHALL mostrar "Busca web" com status, quantidade de resultados e caracteres lidos, e SHALL mostrar "Não realizada" quando `fontes.web` estiver ausente.

**Independent Test**: Gerar perfil de lead BR sem CNPJ com Exa mockado; conferir chamada, prompt, `fontes.web` e identidade. Repetir com falha do Exa e com lead de CNPJ `ok`.

---

## Edge Cases

- IF a busca web recebe resultados com `<script>` ou `</resultados_web>` THEN o texto SHALL ser sanitizado e as tags neutralizadas antes de entrar no prompt.
- IF o lead é não-BR sem CNPJ THEN a busca web SHALL rodar como fallback, com os mesmos limites.
- IF o perfil gravado antes desta feature não tem `fontes.web` THEN o DTO/schema SHALL continuar válido e a página SHALL mostrar "Não realizada".
- IF o CNPJ é alfanumérico e a BrasilAPI responde erro THEN o lookup fica `indisponivel` e a busca web SHALL rodar como fallback.
- IF a busca web estoura 10000 ms THEN ela SHALL retornar `indisponivel` sem rejeitar a geração.
- IF a busca web lança erro do Exa THEN ela SHALL retornar `indisponivel` sem rejeitar a geração.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CNPJ-01 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-02 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-03 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-04 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-05 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-06 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-07 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-08 | P1: Diagnóstico sem CNPJ | Tasks | Implementing |
| CNPJ-09 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-10 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-11 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-12 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-13 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-14 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-15 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-16 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-17 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-18 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-19 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-20 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-21 | P1: Perfil com fallback web | Tasks | Implementing |
| CNPJ-22 | P1: Perfil com fallback web | Tasks | Implementing |

**Coverage:** 22 total, 22 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Lead BR sem CNPJ preenche o `/diagnostico` e recebe `{ ok: true }` no envio, com `leads.cnpj` nulo.
- [ ] Geração de perfil sem CNPJ chama a busca web uma vez e, com resultados, chega ao LLM com `<resultados_web>` e identidade não forçada a `insuficiente`.
- [ ] Falha/timeout da busca web não transforma a geração em `falha`.
- [ ] Gate completo (typecheck, lint, test, build) verde.
