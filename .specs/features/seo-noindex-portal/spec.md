# Portal /r fora dos buscadores — Specification

## Problem Statement

O portal `/r/{token}` mostra o diagnóstico sanitizado de um lead e o token na URL dá acesso a ele. Em produção a rota responde 200 sem `noindex`, sem `X-Robots-Tag` e sem `robots.txt`; um token inválido também responde 200. Se um link vazar (post, documento público, e-mail encaminhado), o Google pode rastrear e indexar o resultado da empresa e a própria URL com o token.

## Goals

- [ ] Toda resposta HTML de `/r/*` declara `noindex, nofollow` no `<head>`.
- [ ] Toda resposta de `/r/*` carrega o cabeçalho `X-Robots-Tag: noindex, nofollow`, inclusive token inválido.

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| `robots.txt` / `sitemap.xml` | Item 3 da auditoria de SEO (spec própria). |
| `noindex` em `/admin`, `/brandkit`, `/diagnostico` | Item 2 da auditoria; esta spec trata só do portal com dados de lead. |
| Responder 404 para token inválido | O portal é client component; mudar o status exige renderizar no servidor. O `noindex` já cobre a indexação. |
| Remover URLs `/r/` já indexadas | Ação manual no Search Console (ferramenta de remoção), fora do código. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Bloquear `/r/` no `robots.txt` | Não bloquear | Com `Disallow`, o Google não rastreia a página, não vê o `noindex` e pode indexar só a URL (com o token) a partir de links externos. `noindex` exige rastreio permitido. | y |
| Onde declarar o meta robots | `src/app/r/layout.tsx` (server component) com `metadata.robots` | `page.tsx` é client component e não pode exportar `metadata`; o layout cobre toda a subárvore `/r`. | y |
| Onde declarar o cabeçalho | Regra `headers()` em `next.config.mjs` para `/r/:path*` | Vale para qualquer resposta da rota, inclusive token inválido, sem depender do HTML. | y |
| Valor da diretiva | `noindex, nofollow` | O portal não tem links que devam ser seguidos por buscadores. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Portal do lead não indexável ⭐ MVP

**User Story**: Como lead que recebeu o link do diagnóstico, quero que meu resultado nunca apareça no Google, para que dados da minha empresa não fiquem públicos mesmo se o link vazar.

**Why P1**: Risco de exposição de dados de cliente.

**Acceptance Criteria**:

1. WHEN o HTML de qualquer página sob `/r` é gerado THEN o sistema SHALL incluir `<meta name="robots" content="noindex, nofollow">` no `<head>` (NOIDX-01).
2. WHEN qualquer caminho que casa com `/r/:path*` é requisitado THEN o sistema SHALL responder com o cabeçalho `X-Robots-Tag: noindex, nofollow` (NOIDX-02).
3. The system SHALL manter os cabeçalhos de segurança existentes (`/:path*`) também nas respostas de `/r/*` (NOIDX-03).
4. The system SHALL NOT aplicar `X-Robots-Tag` a caminhos fora de `/r`, como `/` e `/creditos` (NOIDX-04).

**Independent Test**: `curl -sI <app>/r/qualquer` mostra `X-Robots-Tag: noindex, nofollow`; o HTML contém o meta robots; `curl -sI <app>/` não mostra `X-Robots-Tag`.

---

## Edge Cases

- IF o token é inválido ou expirado THEN o sistema SHALL responder com os mesmos `X-Robots-Tag` e meta robots (cobertos por NOIDX-01 e NOIDX-02, que independem do token).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| NOIDX-01 | P1: Portal não indexável | Execute | Implementing |
| NOIDX-02 | P1: Portal não indexável | Execute | Implementing |
| NOIDX-03 | P1: Portal não indexável | Execute | Implementing |
| NOIDX-04 | P1: Portal não indexável | Execute | Implementing |

**Coverage:** 4 total, 4 mapped, 0 unmapped

---

## Success Criteria

- [ ] Em produção, `curl -sI https://diagnosdata.rhemadata.com/r/abc123` retorna `X-Robots-Tag: noindex, nofollow`.
- [ ] O Search Console não lista nenhuma URL `/r/` como indexada após o rastreio seguinte.
