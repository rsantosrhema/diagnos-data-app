# Conteúdo encontrável e citável (SEO + IA) Design

**Spec**: `.specs/features/seo-conteudo/spec.md`
**Status**: Approved

---

## Architecture Overview

Todo texto novo nasce em módulos de dados puros em `src/lib/seo/`, que leem o contrato quando o assunto é método. Páginas e rotas só renderizam esses dados. Assim a landing, `/metodologia`, o `llms.txt` e o JSON-LD nunca divergem entre si nem do contrato.

```mermaid
graph TD
    C[SCREENER_CONTRACT<br/>docs/snapshot-maturidade-dados.json] --> M[src/lib/seo/methodology-content.ts]
    U[getSiteUrl AD-042] --> J[src/lib/seo/structured-data.ts]
    U --> L[src/lib/seo/llms-txt.ts]
    F[src/lib/seo/faq.ts] --> LP[src/app/page.tsx<br/>rótulo, definição, FAQ, JSON-LD]
    J --> LP
    M --> MP[src/app/metodologia/page.tsx]
    L --> LR[src/app/llms.txt/route.ts]
    OG[src/app/opengraph-image.tsx] --> META[metadata openGraph/twitter<br/>src/app/layout.tsx]
    SM[src/app/sitemap.ts] --> MP
    FT[SiteFooter] --> MP
```

Abordagem escolhida: módulos de conteúdo em `src/lib/seo/` + renderização nas páginas. Alternativa descartada: texto embutido direto em cada página (mais rápido de escrever, mas FAQ e `llms.txt` repetiriam o mesmo texto e o JSON-LD ficaria sem teste isolado).

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --------- | -------- | ---------- |
| `getSiteUrl` | `src/lib/seo/site-url.ts` | Origem para `og:url`, JSON-LD, `llms.txt` (AD-042) |
| `SCREENER_CONTRACT` | `src/lib/screener/contract.ts` | Dimensões (`nome`, `area_dmbok`), `meta.escala_niveis`, `scoring.faixas` (`rotulo`, `descricao`), `meta.referencia`, `meta.aviso_metodologico` |
| `METHOD_NOTE` | `src/lib/maturity/methodology.ts` | Já expõe `meta.referencia`; reutilizar em vez de reler o contrato |
| `PageShell`, `Toolbar`, `SiteFooter` | `src/app/components/PageShell.tsx` | Moldura de `/metodologia`; link novo no rodapé |
| Padrão de página estática com `metadata` | `src/app/privacidade/page.tsx`, `src/app/creditos/page.tsx` | Estrutura e teste de `/metodologia` |
| `Mark` do logo | `src/app/components/DiagnosLogo.tsx`, `src/app/icon.svg` | Geometria das barras na imagem OG |
| `sitemap.ts` | `src/app/sitemap.ts` | Acrescentar `/metodologia` |

### Integration Points

| System | Integration Method |
| ------ | ------------------ |
| Next metadata | `openGraph`/`twitter` no `layout.tsx`; `opengraph-image.tsx` por convenção de arquivo (Next 14.2) |
| Route handler | `src/app/llms.txt/route.ts` com `export const dynamic = "force-static"` |
| Middleware | Sem impacto: `/llms.txt` e `/metodologia` não estão em `RATE_LIMITED_PATHS`; `X-Robots-Tag` não casa (lista fixa da AD-042) |

---

## Components

### FAQ content

- **Purpose**: As seis perguntas e respostas da landing.
- **Location**: `src/lib/seo/faq.ts`
- **Interfaces**: `export const LANDING_FAQ: readonly { id: string; question: string; answer: readonly FaqPart[] }[]`, onde `FaqPart = string | { href: "/metodologia" | "/privacidade"; label: string }`
- **Dependencies**: nenhuma
- **Reuses**: textos já prometidos na landing ("menos de 10 minutos", "10 dimensões do DAMA-DMBOK")

### Methodology content

- **Purpose**: Dados públicos do método, derivados do contrato, sem pesos nem limites.
- **Location**: `src/lib/seo/methodology-content.ts`
- **Interfaces**: `getPublicMethodology(): { dimensions: { id; nome; areaDmbok }[]; levels: { nivel; rotulo }[]; bands: { rotulo; descricao }[]; reference: string; disclaimer: string }`
- **Dependencies**: `SCREENER_CONTRACT`
- **Reuses**: `METHOD_NOTE`

### Structured data

- **Purpose**: Montar e serializar com segurança o `@graph` do JSON-LD.
- **Location**: `src/lib/seo/structured-data.ts`
- **Interfaces**: `buildLandingJsonLd(origin: string): object`; `serializeJsonLd(data: object): string` (troca `<` por `\u003c`)
- **Dependencies**: nenhuma (recebe a origem)

### llms.txt content

- **Purpose**: Gerar o Markdown do `llms.txt`.
- **Location**: `src/lib/seo/llms-txt.ts`
- **Interfaces**: `buildLlmsTxt(origin: string): string`
- **Reuses**: `getSiteUrl` na rota

### Páginas e rotas

- `src/app/page.tsx` (modify): rótulo acima do H1, definição no parágrafo, seção FAQ antes do rodapé, `<script type="application/ld+json">`.
- `src/app/metodologia/page.tsx` (new, server component): `metadata` com `title`, `description`, `alternates.canonical`, `openGraph` próprio.
- `src/app/opengraph-image.tsx` (new): `ImageResponse` 1200×630, `runtime` padrão (Node), fontes do sistema do `next/og`.
- `src/app/llms.txt/route.ts` (new): `GET` estático.
- `src/app/layout.tsx` (modify): `openGraph` e `twitter`.
- `src/app/components/PageShell.tsx` (modify): link "Metodologia" no `SiteFooter`.
- `src/app/sitemap.ts` (modify): `/metodologia`.
- `src/app/globals.css` (modify): `hero-rise` sem `opacity`; cor dos números do "Como funciona".

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| -------------- | -------- | ----------- |
| `NEXT_PUBLIC_APP_URL` ausente no build | `getSiteUrl` cai em produção (AD-042) | Nenhum; URLs absolutas continuam corretas |
| Texto com `<` no JSON-LD | `serializeJsonLd` escapa | Nenhum; a tag `<script>` não é fechada |
| Contrato muda número de dimensões | `/metodologia` itera o contrato | Página acompanha sem código novo |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| ------- | -------------------- | ------ | ---------- |
| LCP atrasado pela entrada do hero: `hero-rise` começa com `opacity: 0` e delay, e o parágrafo do hero é o elemento de LCP (1,27 s de render delay no Lighthouse mobile) | `src/app/globals.css:156-170` | LCP 3,2 s no mobile | Tirar `opacity` do keyframe `hero-rise` (texto visível no 1º quadro, ainda sobe 20 px). Motion continua em CSS, conforme AD-035 |
| `--voice-tip` `#c9bfe0` nos números "01/02/03" tem contraste < 3:1 | `src/app/globals.css:72`, `src/app/page.tsx` (lista "Como funciona") | Falha de acessibilidade no Lighthouse | Trocar a cor desses números por um token com ≥ 3:1 (teste calcula a razão); `--voice-tip` continua nas ondas |
| `src/app/page.tsx` é client component de ~500 linhas | `src/app/page.tsx:1` | Edição arriscada; JSON-LD e FAQ em client component | FAQ e JSON-LD vêm de módulos puros testados à parte; na página só há renderização. JSON-LD sai no HTML do SSR igual |
| `design-system.test.ts` tem guardas (caixa-alta, cores, sombras) | `src/app/design-system.test.ts` | Teste quebra se o rótulo usar `uppercase` ou cor fora do papel | Rótulo em caixa normal com `text-action`/`text-heading`; rodar a suíte inteira no gate |
| `next/og` sem fonte customizada usa fonte padrão (não Poppins) | `src/app/opengraph-image.tsx` | Imagem com tipografia diferente da marca | Aceito nesta spec; carregar Poppins do `next/font` não é suportado pelo `ImageResponse` sem ler o arquivo TTF; fica como melhoria |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| -------- | ------ | --------- |
| FAQ visível vs. acordeão | Perguntas em H3 com resposta sempre visível | Conteúdo extraível sem JavaScript; acordeão fechado esconde texto do primeiro render |
| JSON-LD só na landing | Sim | A entidade e o serviço são da landing; `/metodologia` não precisa repetir |
| `llms.txt` como rota, não arquivo em `public/` | Rota com `getSiteUrl` | URLs absolutas seguem a origem do ambiente, como robots e sitemap |
