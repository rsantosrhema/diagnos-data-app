# Conteúdo encontrável e citável (SEO + IA) — Specification

## Problem Statement

Depois dos itens 1 a 3 da auditoria de SEO (2026-12-21), o site está tecnicamente indexável, mas não tem o que ranquear nem citar: a landing é um formulário com ~1.400 palavras, o H1 ("Quanto os seus dados já falam?") não contém o termo de busca, não há FAQ, página de metodologia, dados estruturados, prévia de compartilhamento nem `llms.txt`. O LCP mobile em laboratório é 3,2 s (meta 2,5 s) e os números "01/02/03" falham contraste.

## Goals

- [ ] Landing e `/metodologia` respondem, em texto rastreável, às perguntas que levam alguém ao Diagnos (o que é, quanto custa, quanto tempo, que método).
- [ ] Links compartilhados mostram título, descrição e imagem.
- [ ] Google e assistentes recebem dados estruturados de organização, site e serviço, e um `llms.txt` só com páginas públicas.
- [ ] LCP mobile em laboratório ≤ 2,5 s e números do "Como funciona" com contraste ≥ 3:1.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Pesos das dimensões e fórmula do score em página pública | Decisão do dono (2026-12-21): ficam como diferencial. |
| Perfis sociais em `sameAs` | Decisão do dono: só `https://rhemadata.com` por enquanto. |
| `FAQPage` em JSON-LD | O Google deixou de exibir rich results de FAQ em 2026-05; o conteúdo visível já serve às IAs. |
| Panorama com dados agregados dos diagnósticos | Exige amostra mínima e revisão de LGPD; spec própria. |
| Páginas por dimensão, blog, glossário | Fase posterior de conteúdo. |
| Redirecionamento HTTP → HTTPS 301 | Proxy do Coolify, fora do app. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Preço | Diagnóstico e relatório gratuitos e sem compromisso; `Service.offers` com `price: "0"` e `priceCurrency: "BRL"` | Decisão do dono | y |
| Profundidade de `/metodologia` | 10 dimensões com área DAMA-DMBOK2, escala de 5 níveis, 5 faixas com rótulo e descrição (sem limites numéricos), nota de método (`meta.referencia`) e aviso metodológico (`meta.aviso_metodologico`); sem pesos nem fórmula | Decisão do dono; limites das faixas expõem parte do cálculo | y |
| Organização no JSON-LD | `name: "Rhema Data"`, `url: "https://rhemadata.com"`, `logo` absoluto para `/rhemadata-logo.png`; sem `sameAs` | Decisão do dono | y |
| Imagem de compartilhamento | Gerada por `next/og` em `src/app/opengraph-image.tsx`, 1200×630 PNG, com o símbolo Diagnos, "Quanto os seus dados já falam?" e "Diagnóstico de maturidade de dados" | Decisão do dono | y |
| Fonte única do texto da FAQ e de `/metodologia` | Módulo `src/lib/seo/` lido pela landing, por `/metodologia` e pelo `llms.txt`; dados do método vêm de `SCREENER_CONTRACT` | Evita texto divergente entre páginas e contrato | y |
| Tempo informado | "menos de 10 minutos" | É o que a landing já promete; `meta.tempo_estimado_min` (5) é estimativa interna | y |
| H1 | Mantido; acima dele entra o rótulo visível "Diagnóstico de maturidade de dados" | Mantém o texto de marca e coloca o termo de busca no topo | y |
| `llms.txt` | Rota `src/app/llms.txt/route.ts` com Markdown fixo, URLs absolutas pela origem de `getSiteUrl()` | Formato da proposta llmstxt.org; o Google não usa, custo baixo | y |
| Medição de LCP | Lighthouse 13 mobile padrão contra `next start` local, mediana de 3 execuções | PSI estourou cota na auditoria; dado de laboratório, não de campo | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Landing com termo de busca, definição e FAQ ⭐ MVP

**User Story**: Como gestor que busca "diagnóstico de maturidade de dados", quero entender na própria landing o que é o Diagnos, quanto custa e quanto tempo leva, para decidir começar.

**Why P1**: É a página que precisa ranquear e ser citada.

**Acceptance Criteria**:

1. WHEN o HTML de `/` é gerado THEN o sistema SHALL exibir, no hero e antes do H1, o texto "Diagnóstico de maturidade de dados" (CONT-01).
2. WHEN o HTML de `/` é gerado THEN o sistema SHALL abrir o parágrafo do hero com "O Diagnos é um diagnóstico gratuito de maturidade de dados" (CONT-02).
3. WHEN o HTML de `/` é gerado THEN o sistema SHALL renderizar uma seção com H2 "Perguntas frequentes" e exatamente seis perguntas em H3, cada uma com a resposta visível no HTML (sem depender de JavaScript): o que é maturidade de dados, quanto tempo leva, se é gratuito, o que é o DAMA-DMBOK, o que a empresa recebe, como os dados são usados (CONT-03).
4. The system SHALL responder "É gratuito?" afirmando que questionário e relatório não têm custo nem compromisso (CONT-04).
5. The system SHALL incluir na FAQ um link para `/metodologia` e um para `/privacidade` (CONT-05).

**Independent Test**: `curl /` contém o rótulo, a definição, o H2 e as seis perguntas com respostas.

---

### P1: Página /metodologia ⭐ MVP

**User Story**: Como gestor ou assistente de IA, quero uma página que explique o método do índice, para confiar no resultado e citá-lo.

**Why P1**: Conteúdo de método é o que diferencia e o que as IAs citam; hoje só existe dentro do questionário.

**Acceptance Criteria**:

1. WHEN `/metodologia` é requisitada THEN o sistema SHALL responder 200 com um H1 e as 10 dimensões, cada uma com o nome e a `area_dmbok` exatos do contrato (CONT-06).
2. WHEN `/metodologia` é requisitada THEN o sistema SHALL listar os 5 níveis da escala com número e rótulo do contrato e as 5 faixas com `rotulo` e `descricao` do contrato (CONT-07).
3. WHEN `/metodologia` é requisitada THEN o sistema SHALL exibir `meta.referencia` e `meta.aviso_metodologico` do contrato (CONT-08).
4. The system SHALL NOT exibir em `/metodologia` os pesos das dimensões, os limites numéricos das faixas nem a fórmula do score (CONT-09).
5. WHEN `/metodologia` é requisitada THEN o sistema SHALL declarar `<link rel="canonical">` para `<origem>/metodologia`, sem `noindex` (CONT-10).
6. WHEN `/sitemap.xml` é requisitado THEN o sistema SHALL listar `<origem>/metodologia` junto às três URLs públicas existentes (CONT-11).
7. The system SHALL exibir um link para `/metodologia` no rodapé compartilhado (`SiteFooter`) (CONT-12).

**Independent Test**: `curl /metodologia` mostra as 10 dimensões, 5 níveis, 5 faixas e nenhum `%` de peso.

---

### P1: Prévia de compartilhamento e dados estruturados ⭐ MVP

**User Story**: Como quem recebe o link no WhatsApp ou LinkedIn, quero ver título, descrição e imagem; como buscador, quero saber quem oferece o serviço.

**Why P1**: Os links da landing circulam em canais sociais; o Google e as IAs usam entidade e serviço para atribuir a marca.

**Acceptance Criteria**:

1. WHEN o HTML de `/` é gerado THEN o sistema SHALL incluir `og:title`, `og:description`, `og:url` (`<origem>`), `og:type` `website`, `og:locale` `pt_BR`, `og:site_name` `Diagnos by Rhema Data`, `og:image` com URL absoluta e `twitter:card` `summary_large_image` (CONT-13).
2. WHEN a URL de `og:image` é requisitada THEN o sistema SHALL responder 200 com `image/png` de 1200×630 (CONT-14).
3. WHEN o HTML de `/metodologia` é gerado THEN o sistema SHALL declarar `og:url` `<origem>/metodologia` e `og:title` próprio da página (CONT-15).
4. WHEN o HTML de `/` é gerado THEN o sistema SHALL incluir um `<script type="application/ld+json">` com `@graph` contendo `Organization` (`name` "Rhema Data", `url` "https://rhemadata.com", `logo` absoluto), `WebSite` (`name` "Diagnos", `url` `<origem>`, `publisher` → a Organization) e `Service` (`name` "Diagnóstico de maturidade de dados", `provider` → a Organization, `offers.price` "0", `offers.priceCurrency` "BRL") (CONT-16).
5. IF algum texto do JSON-LD contiver `<` THEN o sistema SHALL serializá-lo como `\u003c`, para que o conteúdo nunca feche a tag `<script>` (CONT-17).

**Independent Test**: validador de Rich Results / schema.org aceita o JSON-LD; `curl` da imagem retorna PNG 1200×630.

---

### P1: llms.txt ⭐ MVP

**User Story**: Como agente de IA que lê `llms.txt`, quero um resumo curto do Diagnos com as páginas públicas, para responder sobre ele sem rastrear o site inteiro.

**Why P1**: Custo baixo; a decisão foi publicá-lo junto com o conteúdo que ele aponta.

**Acceptance Criteria**:

1. WHEN `/llms.txt` é requisitado THEN o sistema SHALL responder 200 com `Content-Type` `text/plain; charset=utf-8`, começando por `# Diagnos by Rhema Data`, seguido de um parágrafo em blockquote e de listas Markdown de links (CONT-18).
2. The system SHALL listar em `/llms.txt` exatamente as URLs absolutas `<origem>/`, `<origem>/metodologia`, `<origem>/privacidade` e `https://rhemadata.com` (CONT-19).
3. The system SHALL NOT citar `/r`, `/admin`, `/diagnostico`, `/brandkit` nem `/api` em `/llms.txt` (CONT-20).

**Independent Test**: `curl /llms.txt` passa no checador do Lighthouse (H1, ao menos um link Markdown, ≥ 50 caracteres).

---

### P2: Desempenho e contraste da landing

**User Story**: Como visitante no celular, quero que a landing apareça rápido e com números legíveis.

**Why P2**: Melhora experiência e sinal de Core Web Vitals; não bloqueia o conteúdo.

**Acceptance Criteria**:

1. WHEN o Lighthouse 13 mobile padrão roda 3 vezes contra `/` servido por `next start` local THEN a mediana do LCP SHALL ser ≤ 2,5 s (CONT-21).
2. The system SHALL renderizar os números "01", "02", "03" do "Como funciona" com razão de contraste ≥ 3:1 contra o fundo (CONT-22).

**Independent Test**: relatório JSON do Lighthouse salvo em `evidence/`.

---

## Edge Cases

- IF `NEXT_PUBLIC_APP_URL` está ausente THEN `og:url`, `og:image`, `llms.txt` e JSON-LD SHALL usar `https://diagnosdata.rhemadata.com` (herdado de `getSiteUrl`, AD-042).
- WHEN o contrato ganhar ou perder uma dimensão THEN `/metodologia` SHALL refletir a lista do contrato sem mudança de código (coberto por CONT-06 lendo `SCREENER_CONTRACT`).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| CONT-01 | P1: Landing | Tasks | ✅ Verified |
| CONT-02 | P1: Landing | Tasks | ✅ Verified |
| CONT-03 | P1: Landing | Tasks | ✅ Verified |
| CONT-04 | P1: Landing | Tasks | ✅ Verified |
| CONT-05 | P1: Landing | Tasks | ✅ Verified |
| CONT-06 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-07 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-08 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-09 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-10 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-11 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-12 | P1: Metodologia | Tasks | ✅ Verified |
| CONT-13 | P1: Prévia e dados estruturados | Tasks | ✅ Verified |
| CONT-14 | P1: Prévia e dados estruturados | Tasks | ✅ Verified |
| CONT-15 | P1: Prévia e dados estruturados | Tasks | ✅ Verified |
| CONT-16 | P1: Prévia e dados estruturados | Tasks | ✅ Verified |
| CONT-17 | P1: Prévia e dados estruturados | Tasks | ✅ Verified |
| CONT-18 | P1: llms.txt | Tasks | ✅ Verified |
| CONT-19 | P1: llms.txt | Tasks | ✅ Verified |
| CONT-20 | P1: llms.txt | Tasks | ✅ Verified |
| CONT-21 | P2: Desempenho e contraste | Tasks | ✅ Verified |
| CONT-22 | P2: Desempenho e contraste | Tasks | ✅ Verified |

**Coverage:** 22 total, 22 mapped to tasks, 0 unmapped

---

## Success Criteria

- [ ] No Search Console, `/metodologia` aparece como indexada e a landing passa a ter impressões para consultas com "maturidade de dados" em até 8 semanas.
- [ ] O Rich Results Test reconhece `Organization` e o validador do schema.org não aponta erros no JSON-LD.
- [ ] O link da landing colado no WhatsApp e no LinkedIn mostra título, descrição e imagem.
