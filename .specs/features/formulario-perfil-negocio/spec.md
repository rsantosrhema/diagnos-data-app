# Campos do negócio no formulário do diagnóstico — Specification

## Problem Statement

O lead informa só nome da empresa, um de 9 segmentos, porte, faturamento e cidade. Com um nome genérico ("Grupo Silva") o pesquisador não sabe o que a empresa vende e escolhe homônimas: no caso real a holding comercial de Votorantim-SP saiu como "empresa de tecnologia". Precisamos de três dados que identificam o negócio sem ambiguidade: uma frase do lead sobre o que vende e para quem, o site e o CNPJ.

## Goals

- [ ] 100% dos diagnósticos novos de leads BR chegam ao banco com frase (30–1500 caracteres), site normalizado e CNPJ válido.
- [ ] Leads de fora do Brasil concluem o diagnóstico sem CNPJ.
- [ ] Os três campos chegam ao `agent_payload.empresa` como dado não confiável e sanitizado.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Consulta do CNPJ na BrasilAPI no momento do envio | Decisão do dono: nada de chamada externa nem LLM antes do clique do gerente; a consulta é do `perfil-negocio`. |
| Identificador fiscal de outros países (EIN, CUIT, NIF) | Fora do pedido; só CNPJ. |
| Pôr os campos no contrato JSON do questionário | São dados de identificação, não perguntas pontuadas; ver Assumptions. |
| Corrigir o `leads_status_check` (não aceita `analise_pendente`) | Defeito anterior, não ligado a esta feature. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Nome dos campos no payload | `businessDescription`, `companySite`, `cnpj` | `website` já é o honeypot do schema; reutilizar quebraria a detecção de bot. | y (AD-020) |
| CNPJ para lead estrangeiro | Campo escondido e não enviado quando o país do lead ≠ BR; se enviado mesmo assim, 400 "CNPJ só se aplica a empresas no Brasil" | Proposta do orquestrador; espelha a regra de `state` do lead. | y (AD-020) |
| País do lead no `/diagnostico` | Cliente lê `pais` do `sessionStorage` (`StoredLead.pais`); servidor usa o `pais` do lead resolvido | O servidor é a fonte de verdade; sem `leadId` o fallback por e-mail já assume BR. | y |
| Formato de CNPJ aceito | Numérico (14 dígitos) e alfanumérico (12 caracteres `0-9A-Z` + 2 dígitos verificadores), com ou sem máscara | A Receita emite CNPJ alfanumérico desde julho de 2026 (IN RFB 2.229/2024); o cálculo do DV usa `charCode - 48`. Verificar a regra no texto oficial antes de fechar FORM/T1. | n (verificar) |
| CNPJ com todos os caracteres iguais | Inválido | Passa no DV mas não existe. | y |
| Validação do site | Aceita domínio sem esquema (`empresa.com.br`) e URL `http(s)`; normaliza para `https://host[/caminho]`, sem query nem fragmento; recusa IP, `localhost`, `.local`, `.internal`, host sem ponto, credenciais na URL e > 300 caracteres | Não buscamos o site diretamente (Exa faz isso), mas evitamos lixo e hosts internos. | y |
| Domínio de e-mail genérico vs site | Nenhuma regra cruzando os dois | O e-mail continua sinal fraco (AD-015). | y |
| Fora do contrato JSON | Campos ficam em `leads` e `agent_payload.empresa`, não em `perfil_empresa` | AD-020. | y |
| Leads que já concluíram | Não recebem os campos; o fluxo legado do `admin-revisao-perfil` cobre esses leads | Não há como pedir dados a quem já enviou. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Lead descreve o negócio, informa site e CNPJ ⭐ MVP

**User Story**: As a lead brasileiro, I want informar em uma frase o que minha empresa vende e para quem, meu site e meu CNPJ so that o diagnóstico fale da minha empresa e não de uma homônima.

**Why P1**: É a entrada que resolve a causa 1 do caso "Grupo Silva".

**Acceptance Criteria**:

1. WHEN a etapa "info" do `/diagnostico` é exibida THEN the system SHALL mostrar, abaixo das três perguntas de perfil, os campos "Em uma frase: o que sua empresa vende e para quem?" (textarea com contador), "Site da empresa" e, para lead BR, "CNPJ".
2. IF a frase tem menos de 30 caracteres após `trim` THEN the system SHALL bloquear o avanço e mostrar "Descreva em pelo menos 30 caracteres".
3. IF a frase passa de 1500 caracteres THEN the system SHALL impedir digitação além de 1500 (atributo `maxLength`) e o servidor SHALL responder 400 a um corpo com 1501 caracteres.
4. IF o site não passa em `normalizeCompanySite` THEN the system SHALL bloquear o avanço e mostrar "Informe um site válido (ex.: www.suaempresa.com.br)".
5. WHILE o lead é BR, IF o CNPJ está vazio ou não passa em `isValidCnpj` THEN the system SHALL bloquear o avanço e mostrar "Informe um CNPJ válido".
6. WHERE o lead não é BR the system SHALL esconder o campo CNPJ e não enviá-lo no corpo.
7. The CNPJ input SHALL aplicar a máscara `00.000.000/0000-00` (letras aceitas nas 12 primeiras posições) enquanto o lead digita.
8. WHEN o lead volta à etapa "info" ou recarrega a página THEN the system SHALL restaurar frase, site e CNPJ do rascunho em `localStorage`.

**Independent Test**: Preencher o `/diagnostico` com um lead BR e conferir os bloqueios de cada campo e o corpo enviado a `submitScreener`.

---

### P1: Servidor valida, grava e repassa aos agentes ⭐ MVP

**User Story**: As a gerente comercial, I want que os campos cheguem validados ao banco e ao payload dos agentes so that o perfil do negócio use dados confiáveis.

**Why P1**: Sem validação no servidor o cliente pode ser contornado.

**Acceptance Criteria**:

9. The `screenerSubmissionSchema` SHALL exigir `businessDescription` (30–1500 após `trim`, sanitizado com `sanitizeText`) e `companySite` (válido por `normalizeCompanySite`), aceitar `cnpj` opcional e continuar `.strict()`.
10. IF `cnpj` é enviado e não passa em `isValidCnpj` THEN the system SHALL responder 400 com `issues.cnpj`.
11. WHEN o lead resolvido é BR e `cnpj` está ausente THEN the `screenService` SHALL lançar `ScreenServiceError("Informe um CNPJ válido", 400)` antes de gravar qualquer coisa.
12. WHEN o lead resolvido não é BR e `cnpj` foi enviado THEN the `screenService` SHALL lançar `ScreenServiceError("CNPJ só se aplica a empresas no Brasil", 400)` antes de gravar qualquer coisa.
13. WHEN a submissão é válida THEN the system SHALL gravar em `leads` `business_description`, `company_site` (normalizado) e `cnpj` (normalizado, 14 caracteres, ou `null` fora do BR) via `leadRepo.updateBusinessInfo`.
14. WHEN a submissão é válida THEN the system SHALL gravar em `agent_payload.empresa` `descricao_negocio`, `site` e `cnpj` com os mesmos valores normalizados.
15. The system SHALL continuar tratando `website` como honeypot: preenchido → `{ ok: true }` sem gravar nada.
16. IF `leadRepo.updateBusinessInfo` falha THEN the system SHALL responder 500 "Erro ao salvar diagnóstico" e não SHALL criar `assessment_responses` nem `diagnostics`.

**Independent Test**: Testes do schema e do `screen-service` com repositórios mockados cobrindo BR, não BR e honeypot.

---

## Edge Cases

- IF o site vem com espaços, maiúsculas ou barra final (`  HTTPS://WWW.Empresa.com.br/  `) THEN the system SHALL normalizar para `https://www.empresa.com.br`.
- IF o site é `http://192.168.0.1` ou `localhost:3000` THEN the system SHALL recusar com o motivo `host`.
- IF o CNPJ vem com máscara (`11.222.333/0001-81`) THEN the system SHALL aceitar e gravar `11222333000181`.
- IF o CNPJ é `00.000.000/0000-00` THEN the system SHALL recusar.
- IF a frase contém `<script>` THEN the system SHALL remover `<` e `>` (`sanitizeText`) antes de gravar.
- WHEN o rascunho antigo em `localStorage` não tem os campos novos THEN the system SHALL exibir os campos vazios e exigir preenchimento.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| FORM-01 | P1: Lead descreve (AC1) | Tasks | Pending |
| FORM-02 | P1: Lead descreve (AC2) | Tasks | Pending |
| FORM-03 | P1: Lead descreve (AC3) | Tasks | Pending |
| FORM-04 | P1: Lead descreve (AC4) | Tasks | Pending |
| FORM-05 | P1: Lead descreve (AC5) | Tasks | Pending |
| FORM-06 | P1: Lead descreve (AC6) | Tasks | Pending |
| FORM-07 | P1: Lead descreve (AC7) | Tasks | Pending |
| FORM-08 | P1: Lead descreve (AC8) | Tasks | Pending |
| FORM-09 | P1: Servidor valida (AC9) | Tasks | Pending |
| FORM-10 | P1: Servidor valida (AC10) | Tasks | Pending |
| FORM-11 | P1: Servidor valida (AC11) | Tasks | Pending |
| FORM-12 | P1: Servidor valida (AC12) | Tasks | Pending |
| FORM-13 | P1: Servidor valida (AC13) | Tasks | Pending |
| FORM-14 | P1: Servidor valida (AC14) | Tasks | Pending |
| FORM-15 | P1: Servidor valida (AC15) | Tasks | Pending |
| FORM-16 | P1: Servidor valida (AC16) | Tasks | Pending |
| FORM-17 | Edge cases (normalização de site e CNPJ) | Tasks | Pending |

**Coverage:** 17 total, 17 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] No smoke local, um lead BR com frase, site e CNPJ válidos conclui o diagnóstico e `leads` + `agent_payload` mostram os valores normalizados.
- [ ] Um lead AR conclui sem CNPJ.
- [ ] Zero diagnósticos novos BR gravados sem CNPJ.
