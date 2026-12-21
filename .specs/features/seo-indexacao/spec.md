# Indexação controlada e base técnica de SEO — Specification

## Problem Statement

A auditoria de SEO de 2026-12-21 achou `/admin`, `/brandkit` e `/diagnostico` indexáveis (200, sem `noindex`) e repetindo o título e a descrição da landing. O site também não tem `robots.txt`, `sitemap.xml`, `metadataBase`, `canonical` nem favicon (os quatro respondem 404 ou não existem). Sem isso o Google gasta rastreio em páginas internas e não recebe a lista das páginas públicas.

## Goals

- [ ] Só as páginas públicas (`/`, `/creditos`, `/privacidade`) ficam indexáveis; as internas declaram `noindex, nofollow`.
- [ ] `/robots.txt`, `/sitemap.xml` e o favicon respondem 200 com conteúdo válido.
- [ ] Cada página pública declara a própria URL canônica no domínio de produção.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Open Graph, imagem de compartilhamento, JSON-LD | Itens 4 e 5 da auditoria. |
| LCP, contraste, conteúdo da landing, `llms.txt` | Itens 6 a 8 da auditoria. |
| Redirecionamento HTTP → HTTPS 307 → 301/308 | Configuração do proxy no Coolify (produção); não é código do app. |
| `/r/*` | Já tratado em `seo-noindex-portal` (AD-041). |
| Títulos próprios para `/admin`, `/brandkit`, `/diagnostico` | Com `noindex`, título duplicado não afeta a busca. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Crawlers de treino de IA (GPTBot, ClaudeBot, Google-Extended, meta-externalagent) | Liberados por uma única regra `User-agent: *` | Decisão do dono em 2026-12-21: a landing é marketing e a marca ganha com isso. | y |
| `Disallow` para `/admin`, `/brandkit`, `/diagnostico`, `/r` | Não bloquear no `robots.txt`; tirar do índice com `noindex` | Mesma razão da AD-041: `Disallow` esconde o `noindex` e ainda deixa indexar a URL a partir de links (a landing aponta para `/diagnostico`). | y |
| `Disallow: /api/` | Bloquear | As rotas de API não têm HTML para indexar e não precisam de rastreio. | y |
| Origem usada em `robots`, `sitemap`, `metadataBase` | `NEXT_PUBLIC_APP_URL` sem barra final; se ausente ou inválida, `https://diagnosdata.rhemadata.com` | A variável já é obrigatória em produção (AGENTS.md §6); o fallback impede canonical apontando para localhost num build sem env. | y |
| Canonical da landing | `alternates.canonical: "/"` no layout raiz; layouts e páginas `noindex` anulam com `canonical: null` | `src/app/page.tsx` é client component e não exporta metadata; sem a anulação as páginas internas herdariam canonical para `/` junto com `noindex`, sinais contraditórios. | y |
| Favicon | `src/app/icon.svg` com as cinco barras do símbolo Diagnos (`DiagnosLogo` `Mark`) | O símbolo já existe; a logo horizontal da Rhema não cabe em 16 px. | y |
| Conteúdo do sitemap | `/`, `/creditos`, `/privacidade`, sem `lastModified`, `changeFrequency` nem `priority` | O Google ignora `changefreq`/`priority`; `lastmod` falso é pior que nenhum. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Páginas internas fora do índice ⭐ MVP

**User Story**: Como dono do Diagnos, quero que o painel, o brandkit e o questionário fiquem fora do Google, para que a busca mostre só a landing e as páginas institucionais.

**Why P1**: Hoje as três páginas são indexáveis e competem com a landing usando o mesmo título.

**Acceptance Criteria**:

1. WHEN o HTML de qualquer página sob `/admin` é gerado THEN o sistema SHALL incluir `<meta name="robots" content="noindex, nofollow">` e nenhum `<link rel="canonical">` (IDX-01).
2. WHEN o HTML de `/diagnostico` é gerado THEN o sistema SHALL incluir `<meta name="robots" content="noindex, nofollow">` e nenhum `<link rel="canonical">` (IDX-02).
3. WHEN o HTML de `/brandkit` é gerado THEN o sistema SHALL incluir `<meta name="robots" content="noindex, nofollow">` e nenhum `<link rel="canonical">` (IDX-03).
4. WHEN um caminho que casa com `/admin/:path*`, `/diagnostico`, `/brandkit` ou `/api/:path*` é requisitado THEN o sistema SHALL responder com `X-Robots-Tag: noindex, nofollow` (IDX-04).
5. The system SHALL NOT enviar `X-Robots-Tag` nem meta robots em `/`, `/creditos` e `/privacidade` (IDX-05).

**Independent Test**: `curl -sI` em `/admin`, `/diagnostico`, `/brandkit`, `/api/leads` mostra o `X-Robots-Tag`; em `/` não mostra.

---

### P1: robots.txt e sitemap.xml ⭐ MVP

**User Story**: Como buscador ou assistente de IA, quero um `robots.txt` e um `sitemap.xml` válidos, para saber o que rastrear e quais páginas são públicas.

**Why P1**: Os dois respondem 404 hoje.

**Acceptance Criteria**:

1. WHEN `/robots.txt` é requisitado THEN o sistema SHALL responder 200 com um único grupo `User-agent: *`, `Allow: /`, `Disallow: /api/` e a linha `Sitemap: <origem>/sitemap.xml` (IDX-06).
2. The system SHALL NOT listar `/r`, `/admin`, `/brandkit` nem `/diagnostico` como `Disallow` no `robots.txt` (IDX-07).
3. WHEN `/sitemap.xml` é requisitado THEN o sistema SHALL responder 200 com exatamente as URLs `<origem>/`, `<origem>/creditos` e `<origem>/privacidade` (IDX-08).
4. WHEN `NEXT_PUBLIC_APP_URL` é uma URL http(s) válida THEN o sistema SHALL usar essa origem, sem barra final, em `robots`, `sitemap` e `metadataBase` (IDX-09).
5. IF `NEXT_PUBLIC_APP_URL` está ausente, vazia ou não é uma URL http(s) THEN o sistema SHALL usar `https://diagnosdata.rhemadata.com` (IDX-10).

**Independent Test**: `curl <app>/robots.txt` e `curl <app>/sitemap.xml` com e sem a variável definida no build.

---

### P1: Canonical e favicon ⭐ MVP

**User Story**: Como buscador, quero a URL canônica de cada página pública e um favicon, para consolidar sinais na URL certa e mostrar a marca nos resultados.

**Why P1**: Sem `canonical` e `metadataBase`, variações de URL (parâmetros de campanha) disputam entre si; o favicon 404 aparece como erro no console e o Google mostra um ícone genérico.

**Acceptance Criteria**:

1. WHEN o HTML de `/` é gerado THEN o sistema SHALL incluir `<link rel="canonical" href="<origem>">` (com ou sem barra final, conforme o Next serializa a raiz) (IDX-11).
2. WHEN o HTML de `/creditos` é gerado THEN o sistema SHALL incluir `<link rel="canonical" href="<origem>/creditos">` (IDX-12).
3. WHEN o HTML de `/privacidade` é gerado THEN o sistema SHALL incluir `<link rel="canonical" href="<origem>/privacidade">` (IDX-13).
4. WHEN qualquer página é gerada THEN o sistema SHALL incluir um `<link rel="icon">` que aponta para um SVG servido com status 200 (IDX-14).

**Independent Test**: `curl` do HTML de cada página pública mostra o canonical; o `href` do ícone responde 200 com `image/svg+xml`.

---

## Edge Cases

- IF `NEXT_PUBLIC_APP_URL` termina com `/` THEN o sistema SHALL remover a barra antes de montar URLs (coberto por IDX-09).
- IF `NEXT_PUBLIC_APP_URL` usa outro protocolo (ex.: `ftp://`) THEN o sistema SHALL usar o fallback (coberto por IDX-10).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| IDX-01 | P1: Internas fora do índice | Execute | Implementing |
| IDX-02 | P1: Internas fora do índice | Execute | Implementing |
| IDX-03 | P1: Internas fora do índice | Execute | Implementing |
| IDX-04 | P1: Internas fora do índice | Execute | Implementing |
| IDX-05 | P1: Internas fora do índice | Execute | Implementing |
| IDX-06 | P1: robots e sitemap | Execute | Implementing |
| IDX-07 | P1: robots e sitemap | Execute | Implementing |
| IDX-08 | P1: robots e sitemap | Execute | Implementing |
| IDX-09 | P1: robots e sitemap | Execute | Implementing |
| IDX-10 | P1: robots e sitemap | Execute | Implementing |
| IDX-11 | P1: Canonical e favicon | Execute | Implementing |
| IDX-12 | P1: Canonical e favicon | Execute | Implementing |
| IDX-13 | P1: Canonical e favicon | Execute | Implementing |
| IDX-14 | P1: Canonical e favicon | Execute | Implementing |

**Coverage:** 14 total, 14 mapped to tasks, 0 unmapped

---

## Success Criteria

- [ ] Em produção, `/robots.txt`, `/sitemap.xml` e o favicon respondem 200.
- [ ] O sitemap é enviado no Search Console e as três URLs públicas aparecem como "Enviadas e indexadas" após o rastreio.
- [ ] O Lighthouse deixa de registrar o erro de console do favicon.
