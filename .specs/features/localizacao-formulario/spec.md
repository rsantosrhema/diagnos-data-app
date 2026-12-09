# Localização no formulário inicial (país, estado e cidade de qualquer país) — Specification

## Problem Statement

Na landing (`src/app/page.tsx`) o lead escolhe País entre 76 opções; Estado só existe para o Brasil (enum de UF) e, fora do Brasil, a cidade é texto livre. O formulário é longo na vertical, o país não mostra bandeira e o estado de leads estrangeiros nunca chega aos agentes (`identity.ts`/`estados.ts` tratam `estado` como UF brasileira). Resultado: pesquisa e identidade com recorte geográfico pior fora do Brasil.

## Goals

- [ ] País com bandeira (SVG) e ~250 países; Estado/província para todos os países que tenham subdivisões; Cidade pesquisável dependente de país + estado.
- [ ] País e Estado na mesma linha em telas ≥ 768 px; Cidade na linha de baixo.
- [ ] Estado (código + nome) gravado no lead e no `agent_payload` para qualquer país e usado nas queries e na identidade.
- [ ] Dataset de cidades nunca no bundle do cliente; atribuição ODbL visível nas páginas internas e em `/creditos` (landing sem atribuição, a pedido do dono em 2026-12-09).

## Out of Scope

| Feature | Reason |
| --- | --- |
| Geocodificação/coordenadas | Não pedido. |
| Traduzir nomes de estados/cidades | Usamos o nome da fonte (IBGE para BR; dataset dr5hn para os demais). |
| Atualização automática do dataset | Versão fixa `@countrystatecity/countries@3.0.1`; atualizar é uma mudança de dependência. |
| Mudar o idioma do relatório | Relatório continua em pt-BR (AD-013). |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Fonte para fora do Brasil | `@countrystatecity/countries@3.0.1` (ODbL-1.0, dados dr5hn v5.2.0), só no servidor (usa `fs`), por rota interna + proxy pública | Testado pelo orquestrador; `country-state-city` é GPL-3.0 (evitado). | y (AD-024) |
| Fonte para o Brasil | Estados de `src/lib/localidades/estados.ts`; cidades do IBGE (atual) com fallback para o pacote quando o IBGE falha | Nome oficial do município; o pacote dá 649 cidades para SP contra 645 do IBGE. | y (AD-024) |
| Lista de países | ~250 países gerados do pacote para `src/lib/geo/countries-data.ts` (arquivo versionado, gerado por script); os 76 países atuais mantêm nome e idioma confirmados (AD-013) | O cliente precisa da lista de países sem `fs`; arquivo gerado (~15 KB) cabe no bundle. | y |
| Idioma de países fora da lista confirmada | `countries-list@3.4.1` (MIT), `languages[0]`; idioma sem template de busca cai em inglês | Pesquisa do orquestrador; comportamento atual de fallback (AD-013). | y |
| Formato persistido | `leads.state` = código da subdivisão sem prefixo de país, maiúsculo, `^[A-Z0-9]{1,10}$`; `leads.state_name` = nome; BR continua com a UF | ISO 3166-2 sem o prefixo é o `iso2` do dataset; leads BR existentes continuam válidos. | y |
| Compatibilidade de leads existentes | Constraint `leads_state_only_br_check` removida; `state_name` nulo nos antigos; agentes usam `estado_nome ?? estado` | Sem backfill. | y |
| Bandeiras | SVG 4x3 do `flag-icons@7.6.0` (MIT) copiados para `public/flags/4x3/` + `public/flags/LICENSE`; `<img>` local (CSP `img-src 'self'` já permite) | Emoji de bandeira não renderiza no Windows. | y |
| Combobox | Componente próprio `SearchableCombobox` (padrão do `CountrySelect` atual: ARIA combobox/listbox, teclado), sem `@headlessui/react` | Já há um combobox testado no projeto; evita dependência (~1 MB) e mantém testes com Testing Library. | y |
| Lista grande de cidades | Filtro no cliente; renderiza no máximo 50 opções por vez | Listas com milhares de itens. | y |
| Validação no servidor | Estado e cidade conferidos contra a lista do país/estado; se a fonte falhar, aceitos com sanitização | Pedido do dono. | y |
| Cidade fora da lista (dataset incompleto) | Fora do BR, link "Minha cidade não está na lista" troca para texto livre e envia `cityManual: true`; servidor aceita sanitizado | O dataset dr5hn não é exaustivo; o IBGE é. | y |
| Atribuição ODbL | Atribuição "Localidades: IBGE e Countries States Cities Database (dr5hn), ODbL 1.0" nos rodapés das páginas internas e na página `/creditos`; omitida na landing a pedido do dono (2026-12-09); arquivos `NOTICE-*` do pacote preservados (não editar `node_modules`, não excluir no build) | Exigência da licença, mantida fora da landing; validação jurídica segue pendência do dono no STATE. | y |
| Tamanho da imagem | Pacote (~75 MB em `node_modules`) incluído só para a rota `/api/localidades` via `outputFileTracingIncludes` | Server-only; evita perder os dados no build standalone. | y |

| Suficiência da atribuição | Página `/creditos` + rodapés das páginas internas (admin, portal, `/creditos`); landing sem atribuição a pedido do dono (2026-12-09). Validação jurídica fica como pendência do dono no STATE, sem bloquear | Decisão do coordenador (2026-12-08), ajustada pelo dono (2026-12-09). | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: País com bandeira, estado e cidade pesquisáveis ⭐ MVP

**User Story**: As a lead de qualquer país, I want escolher país, estado e cidade numa lista pesquisável so that eu preencha rápido e sem erro de digitação.

**Why P1**: Pedido 1–4 do dono.

**Acceptance Criteria**:

1. The country selector SHALL mostrar, para cada opção e para o valor escolhido, a bandeira SVG `/flags/4x3/{code}.svg` e o nome do país em português.
2. The country selector SHALL listar os países de `COUNTRIES` (Brasil primeiro, demais em ordem alfabética pt-BR) e aceitar busca por nome PT, nome EN, código e os aliases atuais.
3. WHEN o país é escolhido THEN the page SHALL buscar `GET /api/public-proxy/localidades?pais={code}` e mostrar o campo "Estado / província" como combobox pesquisável.
4. The state option SHALL exibir `"{código} — {nome}"` e a busca SHALL casar pelo código (início, sem caixa) ou pelo nome (contém, sem acento e sem caixa).
5. WHEN o estado é escolhido THEN the page SHALL buscar as cidades (`?uf=` para BR; `?pais=&estado=` para os demais) e mostrar "Cidade" como combobox pesquisável com no máximo 50 opções visíveis por vez.
6. WHEN o país muda THEN the page SHALL limpar estado e cidade; WHEN o estado muda THEN SHALL limpar a cidade.
7. IF a lista de estados volta vazia THEN the page SHALL esconder o campo de estado e mostrar a cidade como texto livre.
7a. IF a requisição de subdivisões falha THEN the page SHALL manter o campo de estado visível, exibir aviso com ação de tentar novamente e, ao enviar, sinalizar `estadoIndisponivel: true` para que o servidor aceite o lead estrangeiro sem estado.
8. IF a lista de cidades falha ou volta vazia THEN the page SHALL mostrar a cidade como texto livre (comportamento `cityFallback` atual).
9. WHERE o país não é BR the page SHALL oferecer o link "Minha cidade não está na lista", que troca para texto livre e envia `cityManual: true`.
10. WHILE a largura é ≥ 768 px the page SHALL mostrar País e Estado lado a lado na mesma linha e Cidade em largura total na linha seguinte; abaixo disso, empilhados.
11. The comboboxes SHALL ser acessíveis: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, opções com `role="option"`, navegação por ↑/↓/Enter/Esc.
12. The landing footer (`/`) SHALL NOT exibir a atribuição de localidades nem o link "Créditos"; a atribuição "Localidades: IBGE e Countries States Cities Database (dr5hn), ODbL 1.0" com link para o dataset e o link para `/creditos` SHALL permanecer nos rodapés das demais páginas (admin, portal, `/creditos`).
12a. The page `/creditos` SHALL listar as fontes de dados e ativos de terceiros com licença e link: IBGE (API de localidades), Countries States Cities Database (dr5hn, ODbL 1.0, via `@countrystatecity/countries`) e flag-icons (MIT).

**Independent Test**: Teste da landing com o cliente de localidades mockado.

---

### P1: Backend de localidades para todos os países ⭐ MVP

**User Story**: As a sistema, I want servir subdivisões e cidades de qualquer país pelo backend so that o dataset não vá para o navegador.

**Why P1**: Pré-requisito da tela e da validação.

**Acceptance Criteria**:

13. WHEN a rota interna recebe `?pais=XX` válido THEN it SHALL responder `{ subdivisoes: { codigo, nome }[] }` ordenadas por nome (pt-BR), com códigos maiúsculos que casam `^[A-Z0-9]{1,10}$` e sem duplicatas; para `BR`, a lista SHALL ser a de `ESTADOS`.
14. WHEN a rota recebe `?pais=XX&estado=YY` THEN it SHALL responder `{ cidades: string[] }` ordenadas e sem duplicatas; para `BR`, SHALL usar o IBGE e, se o IBGE falhar, o pacote.
15. The rota SHALL manter `?uf=SP` respondendo `{ municipios }` como hoje.
16. IF `pais` não é um código conhecido ou `estado` não casa o padrão THEN the rota SHALL responder 400; IF a fonte falha THEN 502 "Serviço de localidades indisponível".
17. The service SHALL guardar em memória cada lista por 24 h e no máximo 300 chaves.
18. The client bundle SHALL não importar `@countrystatecity/countries` (verificado por teste que lê os imports de `src/app/**` e `src/components/**`).

---

### P1: Estado validado, gravado e usado pelos agentes ⭐ MVP

**User Story**: As a pesquisador (agente), I want receber o estado do lead de qualquer país so that as buscas e a identidade tenham recorte regional.

**Why P1**: Pedido 5 do dono.

**Acceptance Criteria**:

19. The `leadSchema` SHALL aceitar `state` como código `^[A-Z0-9]{1,10}$` (normalizado para maiúsculas), `stateName` opcional (2–120, sem `<>`) e `cityManual` opcional `true`; para BR, `state` SHALL continuar obrigatório e ∈ UF.
20. WHEN a lista de subdivisões do país carrega e não é vazia THEN the lead service SHALL exigir `state` da lista (400 "Informe o estado" / "Estado inválido para o país") e SHALL gravar `state_name` com o nome da lista, ignorando o `stateName` do cliente.
21. WHEN a lista de cidades do estado carrega, não é vazia e `cityManual` não é `true` THEN the lead service SHALL exigir cidade da lista (comparação sem acento e sem caixa; 400 "Cidade inválida para o estado") e SHALL gravar o nome canônico da lista.
22. IF a fonte de subdivisões ou de cidades falha THEN the lead service SHALL aceitar os valores sanitizados enviados pelo cliente.
23. IF o país não tem subdivisões THEN the lead service SHALL gravar `state = null` e `state_name = null`.
24. WHEN o diagnóstico é enviado THEN `agent_payload.empresa.estado` SHALL ser o código e `estado_nome` o nome gravados no lead.
25. WHERE o lead não é BR the identity matching SHALL marcar o sinal `estado` quando o texto do candidato contém o nome do estado (normalizado) ou o código como palavra isolada em maiúsculas.
26. WHERE o lead não é BR the researcher SHALL usar `cidade, estado_nome ?? estado, país` no rótulo de localização das queries.
27. WHERE o lead não é BR e há cidade e estado the analyst SHALL receber a instrução de priorizar concorrentes da mesma cidade/estado/país.

---

## Edge Cases

- WHEN o lead escolhe `US` e digita "ca" THEN `CA — California` aparece primeiro (casamento por código).
- WHEN o lead digita "sao paulo" THEN "São Paulo" casa (sem acento).
- IF o usuário troca de estado antes da resposta das cidades anteriores THEN a resposta antiga SHALL ser descartada (id da última requisição).
- IF a lista de cidades tem 1065 itens THEN o combobox SHALL renderizar no máximo 50 opções.
- WHEN um lead antigo (BR, sem `state_name`) é usado pelos agentes THEN o comportamento SHALL ser o de hoje (UF).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| LOC-01 | Tela (AC1) | Tasks | Pending |
| LOC-02 | Tela (AC2) | Tasks | Pending |
| LOC-03 | Tela (AC3) | Tasks | Pending |
| LOC-04 | Tela (AC4) | Tasks | Pending |
| LOC-05 | Tela (AC5) | Tasks | Pending |
| LOC-06 | Tela (AC6) | Tasks | Pending |
| LOC-07 | Tela (AC7) | Tasks | Pending |
| LOC-08 | Tela (AC8) | Tasks | Pending |
| LOC-09 | Tela (AC9) | Tasks | Pending |
| LOC-10 | Tela (AC10) | Tasks | Pending |
| LOC-11 | Tela (AC11) | Tasks | Pending |
| LOC-12 | Tela (AC12) | Tasks | Pending |
| LOC-13 | Backend (AC13) | Tasks | Pending |
| LOC-14 | Backend (AC14) | Tasks | Pending |
| LOC-15 | Backend (AC15) | Tasks | Pending |
| LOC-16 | Backend (AC16) | Tasks | Pending |
| LOC-17 | Backend (AC17) | Tasks | Pending |
| LOC-18 | Backend (AC18) | Tasks | Pending |
| LOC-07a | Tela (AC7a — falha de subdivisões) | Tasks | Pending |
| LOC-19 | Agentes (AC19) | Tasks | Pending |
| LOC-20 | Agentes (AC20) | Tasks | Pending |
| LOC-21 | Agentes (AC21) | Tasks | Pending |
| LOC-22 | Agentes (AC22) | Tasks | Pending |
| LOC-23 | Agentes (AC23) | Tasks | Pending |
| LOC-24 | Agentes (AC24) | Tasks | Pending |
| LOC-25 | Agentes (AC25) | Tasks | Pending |
| LOC-26 | Agentes (AC26) | Tasks | Pending |
| LOC-27 | Agentes (AC27) | Tasks | Pending |
| LOC-28 | Edge cases | Tasks | Pending |
| LOC-29 | Tela (AC12a, página de créditos) | Tasks | Pending |

**Coverage:** 30 total, 30 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] Lead AR (Buenos Aires / La Plata) e lead US (California / San Diego) concluem o cadastro escolhendo das listas; `leads.state`/`state_name` preenchidos.
- [ ] Lead BR continua igual (UF + município IBGE).
- [ ] `npm run build` standalone com a rota `/api/localidades` respondendo subdivisões dos EUA.

## Revisão pós-smoke (2026-12-08)

AD-034: `@countrystatecity/countries` em `serverComponentsExternalPackages` (sem isso US/AR devolviam 0 estados no app compilado). Evidência no Smoke #2.
