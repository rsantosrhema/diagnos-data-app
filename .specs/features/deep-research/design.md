# Deep Research do Agente Pesquisador Design

**Spec**: `.specs/features/deep-research/spec.md`
**Status**: Draft

---

## Diagnóstico do código atual (base: `origin/dev` @ 7b26653)

| Ponto | Onde | O que acontece hoje |
| --- | --- | --- |
| Domínio do e-mail | — | Não é usado. `AgentPayload` (`src/lib/screener/agent-payload.ts:19-46`) não tem e-mail; `researcher.ts` e `analyst.ts` não leem nada derivado dele. |
| Query com o nome | `src/lib/agents/researcher.ts:43-53` | `"{nome} concorrentes [em {cidade} {estado}] análise de dados — {nome} competitors ... data analytics"`. Sem segmento, com viés para empresas de dados/tecnologia. `nome` não passa por `sanitizeUntrusted`. |
| Buscas | `researcher.ts:85-92` | 3–4 `exa.search(query, { type: "auto", numResults: 5, contents: { highlights: true } })` em paralelo, uma rodada, sem leitura de texto. |
| Identidade | — | Nenhuma checagem. O analista recebe os resultados como "evidências de mercado" (`analyst.ts:207-221`) e o exemplo de saída pede concorrentes com URL tirada da seção `concorrentes`. |
| Skills | `src/lib/agents/segment-skills.ts` | `readFileSync` de `docs/agents/skills/segmentos/{slug}.md` via `process.cwd()`, com fallback textual. Só o analista usa. |
| LLM | `src/lib/agents/llm-json.ts` | `generateValidatedJson` (3 tentativas, feedback de schema). Pesquisador não usa LLM. |
| Fila | AD-008 | pgmq com VT 600 s. Pipeline atual ~50 s. |

Conclusão: o caso "Grupo Silva" vem da query de concorrentes + ausência de desambiguação. A feature corrige isso e formaliza o domínio como sinal fraco.

---

## Architecture Overview

O pesquisador vira um pipeline de 4 fases com orçamento único (buscas, chamadas LLM, prazo). Toda decisão de identidade tem teto determinístico; o LLM planeja, encontra lacunas e sintetiza, mas não confirma identidade sozinho nem inventa fontes (citações são filtradas contra as URLs realmente devolvidas pelo Exa).

```mermaid
graph TD
    P[AgentPayload + options.feedback] --> L[resolveResearchLocale F1]
    P --> A1
    subgraph A[Fase A - base e identidade, paralela, ate 5 buscas]
      A1[busca de identidade category=company]
      A2[busca de dominio includeDomains, opcional]
      A3[segmento / faturamento / porte]
    end
    A1 --> ID[identity.ts: pontuacao deterministica -> teto de status]
    A2 --> ID
    ID --> B[LLM 1 planejador: identidade_confere + 3-5 perguntas]
    SK[docs/agents/skills/deep-research.md] --> B
    SEG[skill de segmento] --> B
    B --> IDF[status final: LLM so rebaixa]
    IDF --> C1[concorrentes: query sem vies, sem nome se nao_encontrada]
    B --> R1[Rodada 1: ate 5 buscas com contents.text]
    R1 --> G[LLM 2 lacunas: achados + lacunas + ate 3 novas buscas]
    G --> R2[Rodada 2: ate 3 buscas]
    R2 --> S[LLM 3 sintese final]
    S --> CF[citations.ts: descarta URL nao vista]
    G --> CF
    CF --> OUT[MarketResearch + identidade + aprofundamento]
    C1 --> OUT
    A3 --> OUT
```

Sequência e orçamento (padrão):

| Etapa | Buscas | LLM | Paralelo |
| --- | --- | --- | --- |
| A: identidade (1) + domínio (0–1) + segmento/faturamento/porte (3) | ≤ 5 | 0 | sim |
| B: planejador | 0 | 1 | — |
| C: concorrentes (1) + rodada 1 (≤ 5) | ≤ 6 | 0 | sim |
| D: lacunas | 0 | 1 | — |
| E: rodada 2 (≤ 3) | ≤ 3 | 0 | sim |
| F: síntese (só se E rodou) | 0 | 1 | — |
| **Total** | **≤ 14** | **≤ 3** | prazo 120 s |

Estimativa: A 5–10 s, B 10–20 s, C 5–10 s, D 15–25 s, E 5–10 s, F 15–25 s → 55–100 s. Com retry da F3 (até 2 reexecuções), 3 × 120 s = 360 s < VT 600 s.

### Abordagens avaliadas (APIs do `exa-js` 2.19.0, lidas em `node_modules/exa-js/dist/index.d.ts`)

| Opção | API | Veredito |
| --- | --- | --- |
| **Escolhida**: laço próprio com `exa.search` + `contents.text` + LLM do projeto | `search(query, { type: "auto", category?, includeDomains?, userLocation?, numResults, contents: { text: { maxCharacters }, highlights } })` | Controle total de desambiguação, orçamento e citações; leitura do conteúdo no mesmo round-trip; testável com mocks como hoje. |
| `exa.research.create` + `pollUntilFinished` | Research API assíncrona | Rejeitada: latência de minutos, custo por tarefa maior, saída opaca; não dá para impor a regra de identidade nem o filtro de citações. |
| `exa.answer` | resposta sintetizada com citações | Rejeitada: uma resposta por pergunta, sem leitura cruzada nem controle de identidade. |
| `search` com `type: "deep" \| "deep-reasoning"` + `outputSchema` | busca profunda do Exa | Rejeitada para v1: custo e latência maiores e schema limitado (profundidade 2, 10 propriedades). Candidata a experimento futuro na rodada 2. |
| `findSimilar` | similaridade por URL | Rejeitada: marcada `@deprecated` no 2.19.0. |
| `getContents` separado | leitura posterior | Desnecessária: `contents.text` no `search` já entrega o texto. |
| `exa.agent` | Agent API beta | Rejeitada: beta, sem controle de orçamento por etapa. |

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `generateValidatedJson` | `src/lib/agents/llm-json.ts` | Todas as 3 chamadas LLM do pesquisador, com `attempts: 2` e `generate` injetável nos testes. |
| `sanitizeUntrusted` | `src/lib/agents/sanitize.ts` | Nome, cidade, estado, queries do LLM, feedback, texto web antes de prompt. |
| `loadSegmentSkill` | `src/lib/agents/segment-skills.ts` | Contexto setorial no prompt do planejador. |
| Padrão de loader de skill | `src/lib/agents/segment-skills.ts` | `loadDeepResearchSkill` segue o mesmo padrão (`process.cwd()/docs/agents/skills`, fallback). |
| `ESTADOS` | `src/lib/localidades/estados.ts:90` | Nome do estado a partir da UF para casar localização. |
| `getLlmModel` | `src/lib/agents/llm.ts` | Injetado no pesquisador pelo worker. |
| `mapResult` / `buildSection` | `src/lib/agents/researcher.ts:58-77` | Mantidos para as 4 seções e para `consultas`. |

### Integration Points

| System | Integration Method |
| --- | --- |
| F1 `research-locale.ts` | `resolveResearchLocale(payload)` → `{ pais, paisNome, idioma, idiomaNome }`, injetável via `deps.resolveLocale`. |
| F3 orchestrator / juiz | `run(payload, options?: { feedback?: unknown })`; campos novos `identidade` e `aprofundamento` disponíveis para o juiz. |
| Screener submit | `screen-service.ts` passa o domínio corporativo ao `buildAgentPayload`. |
| Worker | `src/app/api/analysis-worker/route.ts` injeta `llm: getLlmModel()` em `createResearcherAgent`. |
| Banco | `market_insights.research` (`jsonb`) recebe os campos novos sem migration. `assessment_responses.agent_payload` ganha `empresa.dominio_email`. |

---

## Components

### 1. `email-domain` (novo)

- **Purpose**: Extrair o domínio do e-mail e filtrar provedores genéricos.
- **Location**: `src/lib/agents/email-domain.ts`
- **Interfaces**:
  - `GENERIC_EMAIL_PROVIDERS: ReadonlySet<string>` — a lista do spec (DR-07 AC2).
  - `extractEmailDomain(email: string): string | null` — parte após o último `@`, `trim().toLowerCase()`, sem ponto final; `null` se vazio ou sem `.`.
  - `isGenericEmailProvider(domain: string): boolean`
  - `corporateEmailDomain(email: string): string | null` — `null` quando genérico ou inválido.
- **Dependencies**: nenhuma (puro, sem `server-only`, usado por service e agente).

### 2. `AgentPayload.empresa.dominio_email` (alteração)

- **Location**: `src/lib/screener/agent-payload.ts`, `src/lib/schemas/agent-payload.ts`, `src/lib/service/screen-service.ts`
- **Interfaces**:
  - `AgentPayload.empresa.dominio_email?: string | null`
  - `AgentPayloadInput.emailDomain?: string | null` → `empresa.dominio_email: input.emailDomain ?? null`
  - Schema: `dominio_email: z.string().max(253).nullable().optional()` dentro de `empresa`. **Obrigatório**: o `empresa` do schema é `z.object` sem `.strict()` e descarta chaves desconhecidas; sem o campo no schema o `payloadLoader` do worker apaga o domínio.
  - `screen-service.ts`: `emailDomain: corporateEmailDomain(email)` na chamada de `buildAgentPayload`.
- **Semântica**: `undefined` = lead antigo (uso `ausente`); `null` = genérico (uso `ignorado_generico`); string = domínio corporativo.

### 3. Skill de deep-research (novo documento)

- **Location**: `docs/agents/skills/deep-research.md`
- **Formato**: primeira linha `<!-- versao: 1 -->`, depois markdown em pt-BR. Seções obrigatórias (o conteúdo é escrito na task T2):
  1. **Objetivo** — pesquisa de mercado para diagnóstico de maturidade de dados DAMA-DMBOK2; entregar fatos verificáveis, especializados por segmento, porte e região.
  2. **Regra de identidade** — nunca atribuir fato à empresa sem identidade `confirmada` ou `provavel`; homônimos são o erro mais comum; o domínio do e-mail é sinal fraco.
  3. **Eixos de perguntas** (o planejador escolhe 3–5): (a) regulação e compliance de dados do setor no país (ex.: LGPD, ANVISA, BACEN, ANS); (b) tendências de dados/IA e casos do segmento no porte da empresa; (c) cadeia de valor e indicadores típicos do segmento que dependem de dados; (d) concorrentes regionais e como usam dados; (e) sinais públicos da empresa (notícias, expansão, vagas de dados) — só com identidade `confirmada`/`provavel`; (f) benchmarks de maturidade/investimento em dados do setor.
  4. **Como escrever queries** — específicas, com setor + país/região + ano recente; no idioma do país; sem o domínio do e-mail; sem termos genéricos "análise de dados" isolados.
  5. **Fontes** — preferir reguladores, associações setoriais, imprensa especializada, relatórios de consultorias, sites oficiais; desconfiar de agregadores de SEO e conteúdo de fornecedores de software vendendo produto.
  6. **Lacunas** — o que não foi encontrado vira lacuna explícita; nunca preencher com suposição.
  7. **Citação** — todo achado cita 1+ URL vinda dos resultados; 1–3 frases por achado, em pt-BR.

### 4. `research-skill` (novo loader)

- **Location**: `src/lib/agents/research-skill.ts`
- **Interfaces**:
  - `DEEP_RESEARCH_FALLBACK: string` — versão curta embutida dos itens 2, 3, 6 e 7 acima.
  - `loadDeepResearchSkill(dir?: string): { metodologia: string; conteudo: string }` — `dir` padrão `path.resolve(process.cwd(), "docs/agents/skills")`; lê `deep-research.md`; `metodologia = "deep-research@<versao>"` (versão da linha `<!-- versao: N -->`, `"deep-research@?"` se ausente); em erro/ausência devolve `{ metodologia: "fallback", conteudo: DEEP_RESEARCH_FALLBACK }` e faz `console.warn("[researcher] skill deep-research indisponível, usando fallback")`.
- **Reuses**: padrão de `segment-skills.ts`.

### 5. `research-locale` (contrato F1, stub condicional)

- **Location**: `src/lib/agents/research-locale.ts`
- **Interface**: `export interface ResearchLocale { pais: string; paisNome: string; idioma: string; idiomaNome: string }` e `export function resolveResearchLocale(payload: AgentPayload): ResearchLocale`.
- **Regra**: se o arquivo já existe na base (F1 mesclada), **não tocar**. Se não existe, criar stub que devolve sempre `{ pais: "BR", paisNome: "Brasil", idioma: "pt-BR", idiomaNome: "português" }`. Na mescla, a versão da F1 vence.

### 6. `research-budget` (novo)

- **Location**: `src/lib/agents/research-budget.ts`
- **Interfaces**:
  - `export const DEFAULT_RESEARCH_LIMITS = { maxSearches: 14, maxLlmCalls: 3, deadlineMs: 120_000, round1Queries: 5, round2Queries: 3, textMaxCharacters: 2500, identityTextMaxCharacters: 1500 } as const;`
  - `export type ResearchLimits = { -readonly [K in keyof typeof DEFAULT_RESEARCH_LIMITS]: number }`
  - `createResearchBudget(limits: ResearchLimits, now: () => number = Date.now)` → `{ takeSearch(): boolean; takeLlm(): boolean; remainingMs(): number; expired(): boolean; stats(): { searches: number; llmCalls: number; elapsedMs: number } }`. `takeSearch`/`takeLlm` incrementam e devolvem `false` sem incrementar quando o limite já foi atingido.
  - `withDeadline<T>(promise: Promise<T>, ms: number): Promise<T>` — rejeita com `ResearchDeadlineError` ao estourar (`setTimeout` limpo no `finally`).
  - `export class ResearchDeadlineError extends Error`.

### 7. Tipos novos em `MarketResearch` (alteração aditiva)

- **Location**: `src/lib/agents/types.ts` (só adiciona; F3 também adiciona `ResearchFeedback` neste arquivo, em outro bloco).

```typescript
export const identidadeStatusSchema = z.enum(["confirmada", "provavel", "nao_encontrada"]);

export const identidadeEmpresaSchema = z
  .object({
    status: identidadeStatusSchema,
    nome_pesquisado: z.string(),
    pontuacao: z.number().min(0).max(1),
    sinais: z.array(z.enum(["nome", "nome_parcial", "segmento", "cidade", "estado", "dominio_email"])),
    site: z.string().optional(),
    descricao: z.string().optional(),              // título/trecho do candidato, ≤ 300
    fontes: z.array(z.string()),
    verificacao_llm: z.enum(["sim", "nao", "incerto", "nao_executada"]),
    dominio_email: z
      .object({
        uso: z.enum(["ausente", "ignorado_generico", "ignorado_divergente", "sem_resultado", "confirmou"]),
        dominio: z.string().optional(),
      })
      .strict(),
  })
  .strict();
export type IdentidadeEmpresa = z.infer<typeof identidadeEmpresaSchema>;

export const achadoPesquisaSchema = z
  .object({ tema: z.string(), pergunta: z.string(), achado: z.string(), fontes: z.array(z.string()).min(1) })
  .strict();
export type AchadoPesquisa = z.infer<typeof achadoPesquisaSchema>;

export const consultaPesquisaSchema = z
  .object({
    rodada: z.union([z.literal(1), z.literal(2)]),
    tema: z.string(),
    query: z.string(),
    status: z.enum(["ok", "erro"]),
    resultados: z.array(researchResultSchema),
    error: z.string().optional(),
  })
  .strict();
export type ConsultaPesquisa = z.infer<typeof consultaPesquisaSchema>;

export const aprofundamentoSchema = z
  .object({
    metodologia: z.string(),                       // "deep-research@1" | "fallback"
    rodadas: z.number().int().min(0).max(2),
    consultas: z.array(consultaPesquisaSchema),
    achados: z.array(achadoPesquisaSchema),
    lacunas: z.array(z.string()),
    encerramento: z.enum(["completo", "orcamento_esgotado", "tempo_esgotado", "falha_llm"]),
    feedback_aplicado: z.boolean(),
    idioma: z.string(),
  })
  .strict();
export type Aprofundamento = z.infer<typeof aprofundamentoSchema>;

// marketResearchSchema ganha, sem tocar nos campos existentes:
//   identidade: identidadeEmpresaSchema.optional(),
//   aprofundamento: aprofundamentoSchema.optional(),
```

### 8. `identity` (novo, puro)

- **Location**: `src/lib/agents/identity.ts`
- **Interfaces**:
  - `normalizeForMatch(text: string): string` — NFD sem acentos, minúsculas, não alfanumérico → espaço, espaços colapsados.
  - `companyNameTokens(nome: string): string[]` — tokens de `normalizeForMatch(nome)` sem stopwords `{ltda, sa, s, a, me, epp, eireli, cia, e, de, da, do, das, dos, the, inc, llc}` e com tamanho ≥ 2.
  - `SEGMENT_KEYWORDS: Record<string, string[]>` — chaves = opções de `perfil_01` exceto "Outro"; termos normalizados pt + en:
    - Indústria: industria, industrial, fabrica, fabricante, manufatura, producao, industry, manufacturing, factory
    - Varejo: varejo, varejista, loja, lojas, supermercado, atacado, atacadista, comercio, ecommerce, retail, store
    - Serviços: servicos, consultoria, prestadora, terceirizacao, services, consulting
    - Saúde: saude, hospital, clinica, laboratorio, medico, farmacia, health, healthcare, clinic
    - Finanças/Fintech: banco, financeira, credito, pagamentos, fintech, seguros, investimentos, bank, finance, payments, insurance
    - Educação: educacao, escola, faculdade, universidade, ensino, cursos, education, school, university
    - Governo: prefeitura, governo, secretaria, municipal, autarquia, government
    - Agronegócio: agronegocio, agro, agricola, fazenda, pecuaria, cooperativa, graos, agribusiness, farm
  - `export type IdentityCandidate = { url: string; title: string; text: string; origem: "identidade" | "dominio" }`
  - `export type IdentityContext = { nome: string | null; segmento: string | null; cidade: string | null; estado: string | null; dominioEmail: string | null | undefined; dominioUso: IdentidadeEmpresa["dominio_email"]["uso"] }`
  - `scoreCandidate(c: IdentityCandidate, ctx: IdentityContext): { pontuacao: number; sinais: IdentidadeEmpresa["sinais"]; nomeCompleto: boolean }` — regras:
    - texto = `normalizeForMatch(title + " " + text)`; nome completo = todos os tokens presentes como palavra → +0.40 e sinal `nome`; senão, ≥ 50% dos tokens → +0.20 e `nome_parcial`.
    - segmento: alguma palavra de `SEGMENT_KEYWORDS[segmento]` presente → +0.25 e `segmento`.
    - cidade normalizada presente como frase → +0.20 e `cidade`; senão estado (nome via `ESTADOS` ou sigla como palavra isolada no texto original, case-sensitive) → +0.10 e `estado`.
    - domínio: só se `nomeCompleto` e `ctx.dominioUso === "confirmou"` e host da URL (sem `www.`) é igual ao domínio ou termina com `.` + domínio → +0.15 e `dominio_email`.
    - `pontuacao` arredondada a 2 casas, máximo 1.
  - `statusCeiling(score: { pontuacao: number; sinais; nomeCompleto }): IdentidadeStatus` — `confirmada` se ≥ 0.75, nome completo e (`segmento` ou `cidade` ou `estado`); `provavel` se ≥ 0.50 e nome completo; senão `nao_encontrada`.
  - `resolveDomainUse(dominio: string | null | undefined, domainResults: IdentityCandidate[], nome: string | null): IdentidadeEmpresa["dominio_email"]["uso"]` — `undefined` → `ausente`; `null` ou genérico → `ignorado_generico`; sem resultados → `sem_resultado`; algum resultado com nome completo → `confirmou`; senão `ignorado_divergente`.
  - `decideIdentity(candidates: IdentityCandidate[], ctx: IdentityContext): IdentidadeEmpresa` — melhor candidato por pontuação (desempate: origem `dominio` primeiro, depois ordem de entrada); preenche `site` e `descricao` só se status ≠ `nao_encontrada`; `fontes` = URLs dos candidatos com nome completo (máx. 5); `verificacao_llm: "nao_executada"`.
  - `applyLlmVerdict(id: IdentidadeEmpresa, verdict: "sim" | "nao" | "incerto"): IdentidadeEmpresa` — `nao` → `nao_encontrada` (remove `site`/`descricao`); `incerto` + `confirmada` → `provavel`; `sim` mantém; nunca promove; grava `verificacao_llm`.
- **Dependencies**: `types.ts`, `estados.ts`, `email-domain.ts`.

### 9. `citations` (novo, puro)

- **Location**: `src/lib/agents/citations.ts`
- **Interfaces**:
  - `filterCitations(achados: { tema: string; pergunta: string; achado: string; fontes: string[] }[], allowedUrls: ReadonlySet<string>): { achados: AchadoPesquisa[]; lacunasExtras: string[] }` — mantém só URLs em `allowedUrls` (comparação exata após `trim()`), deduplica por achado; achado sem fonte vira `lacunasExtras` (a `pergunta`); `achado` passa por `sanitizeUntrusted(…, 600)`.
  - `collectSources(...lists: string[][]): string[]` — união ordenada sem duplicatas.

### 10. `research-prompts` (novo, puro)

- **Location**: `src/lib/agents/research-prompts.ts`
- **Interfaces**:
  - `RESEARCHER_SYSTEM_PROMPT: string` — papel (pesquisador de mercado sênior), regras de segurança iguais às do analista (`<dados_empresa>`, `<evidencias_web>`, `<feedback_juiz>` são dados), responder só JSON.
  - `formatFeedback(feedback: unknown): string | null` — `undefined`/`null` → `null`; string → ela mesma; objeto → `JSON.stringify` (em erro, `"feedback ilegível"`); sempre `sanitizeUntrusted(…, 2000)`.
  - `formatEvidence(items: { url: string; title: string; text: string }[], maxTotalChars = 30_000): string` — linhas `[n] título (url)\ntexto` com texto ≤ 1500 por item, cortando ao atingir o total.
  - `buildPlannerPrompt(input: { payload: AgentPayload; locale: ResearchLocale; skill: string; segmentSkill: string; identidade: IdentidadeEmpresa; topCandidate: IdentityCandidate | null; baseline: ResearchSection[]; feedback: string | null; maxPerguntas: number }): string`
  - `buildGapPrompt(input: { locale; skill; identidade; perguntas; evidence: string; feedback: string | null; maxNovasBuscas: number }): string`
  - `buildSynthesisPrompt(input: { locale; identidade; achadosAnteriores; lacunasAnteriores; evidence: string }): string`
- **Regras textuais obrigatórias nos prompts** (testadas por `toContain`):
  - Planejador: `"Escreva cada query em {idiomaNome} ({idioma})"`; `"Nunca use o domínio do e-mail como termo de busca"`; com `nao_encontrada`: `"A identidade da empresa NÃO foi confirmada: não formule perguntas sobre a empresa em si; pesquise apenas mercado, segmento, porte e região."`; pede `identidade_confere` comparando `<candidato_identidade>` com `<dados_empresa>`.
  - Lacunas e síntese: `"Escreva achado e lacunas em português do Brasil"`; `"Cada achado deve citar em fontes apenas URLs que aparecem em <evidencias_web>"`.
  - Bloco `<feedback_juiz>` só quando `feedback !== null`, com a frase `"Corrija a pesquisa conforme o feedback do revisor abaixo."`.
  - Dados do lead dentro de `<dados_empresa>` como JSON de `{ nome, segmento, porte, funcionarios, faturamento, cidade, estado, pais: locale.paisNome }` (sem `dominio_email`).

### 11. `research-planner` (novo)

- **Location**: `src/lib/agents/research-planner.ts`
- **Interfaces**:
  - Schemas (`.strict()`):
    - `perguntaPlanoSchema = z.object({ tema: z.string().min(1), pergunta: z.string().min(1), query: z.string().min(1) }).strict()`
    - `researchPlanSchema = z.object({ identidade_confere: z.enum(["sim","nao","incerto"]), justificativa_identidade: z.string(), perguntas: z.array(perguntaPlanoSchema).min(1) }).strict()`
    - `achadoBrutoSchema = z.object({ tema: z.string(), pergunta: z.string(), achado: z.string(), fontes: z.array(z.string()) }).strict()`
    - `gapAnalysisSchema = z.object({ achados: z.array(achadoBrutoSchema), lacunas: z.array(z.string()), novas_buscas: z.array(perguntaPlanoSchema) }).strict()`
    - `synthesisSchema = z.object({ achados: z.array(achadoBrutoSchema), lacunas: z.array(z.string()) }).strict()`
  - `createResearchPlanner(deps: { llm: LanguageModel; generate?: GenerateFn })` → `{ plan(prompt): Promise<ResearchPlan>; gaps(prompt): Promise<GapAnalysis>; synthesize(prompt): Promise<Synthesis> }`. Cada método chama `generateValidatedJson({ llm, system: RESEARCHER_SYSTEM_PROMPT, prompt, schema, maxOutputTokens: 8_000, attempts: 2, generate })`.
  - `sanitizePlannedQueries(perguntas, max: number): PerguntaPlano[]` — corta em `max`, cada `query` por `sanitizeUntrusted(q, 300).replace(/\s+/g, " ").trim()`, descarta vazias.
  - `export type GenerateFn = NonNullable<GenerateValidatedJsonOptions<unknown>["generate"]>;` — derivado do tipo já exportado por `llm-json.ts`, sem alterar aquele arquivo.

### 12. `researcher` (reestruturado)

- **Location**: `src/lib/agents/researcher.ts`
- **Interfaces**:

```typescript
export type ResearcherDeps = {
  exa: Pick<Exa, "search">;
  llm?: LanguageModel;                         // ausente => só fase A + concorrentes, sem `aprofundamento`
  generate?: GenerateFn;                       // testes (de research-planner.ts)
  resolveLocale?: (p: AgentPayload) => ResearchLocale;   // padrão: resolveResearchLocale (F1)
  loadSkill?: () => { metodologia: string; conteudo: string };  // padrão: loadDeepResearchSkill
  loadSegmentSkill?: (segmento: string) => string;        // padrão: loadSegmentSkill
  limits?: Partial<ResearchLimits>;
  now?: () => number;
  log?: (line: string) => void;                // padrão: console.info
};
export type ResearcherRunOptions = { feedback?: unknown };
export function createResearcherAgent(deps: ResearcherDeps): {
  run(payload: AgentPayload, options?: ResearcherRunOptions): Promise<MarketResearch>;
};
// helpers exportados para teste:
export function buildIdentityQuery(payload: AgentPayload, locale: ResearchLocale): string | null;
export function buildCompetitorsQuery(payload: AgentPayload, locale: ResearchLocale, status: IdentidadeStatus): string;
export function buildBaselineQueries(payload: AgentPayload): { key: "segmento" | "faturamento" | "porte"; query: string }[];
```

- **Queries**:
  - Identidade: `"{nome}" {segmento} {cidade} {estado} {paisNome}` — partes nulas e segmento "Outro" omitidos; `nome`, `cidade`, `estado` por `sanitizeQueryPart` (= `sanitizeLocationPart` atual, renomeado, máx. 120 para nome). Opções: `{ type: "auto", category: "company", numResults: 8, userLocation: locale.pais, contents: { text: { maxCharacters: 1500 }, highlights: { maxCharacters: 400 } } }`. `null` (sem busca) quando `nome` é nulo/vazio.
  - Domínio: só quando `dominio_email` é string não genérica; query = nome da empresa (não o domínio); `{ type: "auto", includeDomains: [dominio], numResults: 3, contents: { text: { maxCharacters: 1500 } } }`.
  - Base `segmento`/`faturamento`/`porte`: textos atuais inalterados (F1 pode localizá-los; ver Riscos), mais `userLocation: locale.pais`.
  - Concorrentes, status `confirmada`/`provavel`: `principais concorrentes de {nome}, empresa de {segmentoTxt} em {local} — main competitors of {nome}, {segmentoTxt} company in {local}`.
  - Concorrentes, status `nao_encontrada`: `principais empresas de {segmentoTxt} em {local} — leading {segmentoTxt} companies in {local}`.
  - `{segmentoTxt}` = segmento ou `"mercado"` quando nulo/"Outro"; `{local}` = `"{cidade}, {estado}, {paisNome}"` com partes nulas omitidas (mínimo `paisNome`).
  - Rodadas: `query` do LLM após `sanitizePlannedQueries`; opções `{ type: "auto", numResults: 5, userLocation: locale.pais, contents: { text: { maxCharacters: limits.textMaxCharacters }, highlights: { maxCharacters: 400 } } }`.
- **Fluxo de `run`** (pseudo):

```text
budget = createResearchBudget(limits, now); locale = resolveLocale(payload)
A: Promise.allSettled([identidade?, dominio?, segmento, faturamento, porte])   (takeSearch antes de cada)
   dominioUso = resolveDomainUse(...); identidade = decideIdentity(candidatos, ctx)
if !llm: concorrentes(identidade.status) -> retorna { empresa, sections, sources, identidade }
B: if budget.expired() -> encerramento tempo_esgotado
   takeLlm; plan = withDeadline(planner.plan(buildPlannerPrompt(...)), remainingMs)
   em erro: identidade mantida; concorrentes; aprofundamento { rodadas 0, encerramento "falha_llm" | "tempo_esgotado" }
   identidade = applyLlmVerdict(identidade, plan.identidade_confere)
C: Promise.allSettled([concorrentes(identidade.status), ...rodada1(sanitizePlannedQueries(plan.perguntas, 5))])
D: takeLlm; gaps = planner.gaps(...)  (erro -> achados [] , encerramento falha_llm/tempo_esgotado, rodadas 1)
   filtra citações contra URLs vistas
E: novas = sanitizePlannedQueries(gaps.novas_buscas, 3) limitado por buscas restantes
   novas vazias -> encerramento "completo", rodadas 1
   budget de buscas insuficiente para >= 1 -> "orcamento_esgotado", rodadas 1
   senão rodada 2
F: takeLlm; synth = planner.synthesize(...) (erro -> mantém achados de D, encerramento falha_llm/tempo_esgotado)
   filtra citações; lacunas = synth.lacunas + lacunasExtras; encerramento "completo"; rodadas 2
sources = collectSources(urls das seções, identidade.fontes, achados.fontes)
log("[researcher] buscas=.. llm=.. rodadas=.. identidade=.. encerramento=.. ms=..")
```

- `empresa` do retorno continua `{ ...payload.empresa }` (sem mudança de contrato). Antes de devolver, remover `dominio_email` dessa cópia para não espalhar o dado pelo `market_insights`.
- `run` nunca lança por falha de LLM ou Exa; só erros de programação propagam.

### 13. Analista (alteração)

- **Location**: `src/lib/agents/analyst.ts`
- `MarketResearchLike` ganha `identidade?: { status: string; nome_pesquisado: string; site?: string; sinais: string[] }` e `aprofundamento?: { achados: { tema: string; achado: string; fontes: string[] }[]; lacunas: string[] }`.
- `buildAnalystPrompt`: quando `identidade` existe, bloco `## Identidade da empresa` + `<identidade_empresa>` JSON; quando há achados, bloco `## Achados aprofundados` + `<achados_aprofundados>` com `- [tema] achado (fontes: url1, url2)` (achado por `sanitizeUntrusted(…, 600)`); se `status === "nao_encontrada"`, push da regra: `"REGRA: a identidade da empresa não foi confirmada na web. Não atribua à empresa fatos de páginas sobre empresas com nome igual ou parecido; use as evidências só como contexto de mercado."`.
- Regra extra quando há achados: `"Achados aprofundados contam como evidência de mercado (evidencia_mercado = true) quando sustentam a dor."`.
- Sem os campos: prompt byte a byte igual ao atual.

### 14. Worker (alteração mínima)

- **Location**: `src/app/api/analysis-worker/route.ts:55-61`
- `createResearcherAgent({ exa: new Exa(env.EXA_API_KEY), llm: getLlmModel() }).run(payload)` (importa `getLlmModel` dinamicamente como os outros agentes). Quando a F3 estiver mesclada, a chamada passa `options` conforme o contrato dela.

---

## Data Models

- `AgentPayload.empresa.dominio_email?: string | null` (jsonb `assessment_responses.agent_payload`).
- `MarketResearch.identidade?: IdentidadeEmpresa`, `MarketResearch.aprofundamento?: Aprofundamento` (jsonb `market_insights.research`). Ver componente 7.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Busca Exa rejeitada | Seção/consulta `status: "erro"` com mensagem sanitizada (≤ 200); demais seguem | Relatório com menos evidência |
| Busca de identidade falha | Candidatos vazios → `nao_encontrada` | Concorrentes por segmento/região, sem nome |
| LLM falha após 2 tentativas | `encerramento: "falha_llm"`, mantém o que já existe | Relatório como hoje (pesquisa base) |
| Prazo de 120 s | `withDeadline` rejeita → `tempo_esgotado`; nenhuma etapa nova inicia | Relatório com o que foi coletado |
| Orçamento de buscas esgotado | Pula rodada 2, `orcamento_esgotado` | Menos achados |
| LLM cita URL não vista | Removida por `filterCitations`; achado sem fonte vira lacuna | Nenhum link inventado |
| Skill ausente no deploy | Fallback embutido + `metodologia: "fallback"` + `console.warn` | Pesquisa um pouco menos guiada |
| Conteúdo web com prompt injection | Dentro de `<evidencias_web>`, regras no system prompt | Nenhum |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| `agentPayloadSchema.empresa` não é `.strict()` e descarta chaves desconhecidas | `src/lib/schemas/agent-payload.ts:10-18` | `dominio_email` some no worker sem erro | T8 adiciona o campo ao schema com teste de round-trip. |
| Skills lidas de `docs/` via `process.cwd()`; build `standalone` não copia `docs/` por padrão | `src/lib/agents/segment-skills.ts:15`, `next.config.*:35` | Skill de deep-research (e as de segmento) podem cair no fallback em produção | Fallback embutido + `metodologia: "fallback"` visível no `research`; validação do smoke confere `metodologia = "deep-research@1"` no ambiente Docker local. Copiar `docs/agents` no deploy fica como follow-up se o smoke mostrar fallback. |
| `nome` entra na query sem sanitização | `src/lib/agents/researcher.ts:49-51` | Controle de caracteres na query | `sanitizeQueryPart` aplicado a `nome` (T15). |
| Testes atuais do pesquisador fixam strings de query e número de chamadas | `src/lib/agents/researcher.test.ts:40-45` | Quebram com a nova query de concorrentes e a busca de identidade | T15 atualiza só as asserções ligadas a DR-01/DR-05 (listadas na task); demais testes ficam. |
| Duração cresce de ~50 s para até ~170 s por pipeline | AD-009 (fire-and-forget) | Gerente espera mais pelo e-mail | Limite de 120 s no pesquisador; VT 600 s comporta retry da F3. Registrar duração no log. |
| Custo Exa: `contents.text` em até 14 buscas × 5–8 resultados | `researcher.ts` | Custo por relatório sobe | Limites fixos; `textMaxCharacters` 2500. Custo exato por requisição não verificado na documentação (**incerto**); conferir `costDollars` da resposta no smoke. |
| `category: "company"` + `userLocation` com `type: "auto"` | `exa-js` 2.19.0 | Combinação não documentada como suportada em todos os tipos (**incerto**) | Smoke verifica; se o Exa rejeitar, remover `category` da busca de identidade (ajuste de 1 linha). |
| `withDeadline` não cancela a requisição HTTP subjacente | `research-budget.ts` | Requisição órfã segue até terminar | Aceitável: worker é background; resultado tardio é descartado. |
| Conflito de mescla com F1 em `researcher.ts`, `agent-payload.ts`, `schemas/agent-payload.ts`, `research-locale.ts` | vários | Conflitos textuais | Ver "Mescla com F1/F3" abaixo. |

---

## Mescla com F1 e F3 (ordem F1 → F2 → F3)

| Arquivo | Quem mais mexe | Regra de resolução |
| --- | --- | --- |
| `src/lib/agents/research-locale.ts` | F1 (dono) | Se F1 já está em `dev`, T6 é no-op. Se F2 criou o stub, na mescla manter o arquivo da F1 e apagar o stub. |
| `src/lib/agents/researcher.ts` | F1 (mínimo: locale nas queries base) | Estrutura da F2 vence; reaplicar os textos localizados da F1 dentro de `buildBaselineQueries` e da query de concorrentes. Rodar `researcher.test.ts` das duas features. |
| `src/lib/screener/agent-payload.ts`, `src/lib/schemas/agent-payload.ts` | F1 (`pais`, `idioma`) | Campos adjacentes em `empresa`; manter os dois. |
| `src/lib/service/screen-service.ts` | F1 (país do lead no payload) | Linhas diferentes na mesma chamada `buildAgentPayload`; manter as duas. |
| `src/lib/agents/types.ts` | F3 (`ResearchFeedback`) | Blocos diferentes; manter os dois. Depois da F3, pode-se trocar `feedback?: unknown` por `feedback?: ResearchFeedback` (opcional). |
| `src/app/api/analysis-worker/route.ts` | F3 (juiz) | F2 só adiciona `llm` ao `createResearcherAgent`; F3 adiciona o juiz e o repasse de `options`. |
| `src/lib/agents/analyst.ts` | possível F1 (idioma) | Blocos novos ficam após "Evidências de mercado". |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Motor de deep research | Laço próprio (Exa `search` + LLM do projeto) em vez da Research API do Exa | Controle de identidade, orçamento e citações; latência previsível |
| Identidade | Pontuação determinística define teto; LLM só rebaixa | Evita confirmação alucinada e é testável |
| Domínio do e-mail | Gravado só se corporativo; só soma 0.15 a candidato com nome completo e quando o site do domínio cita o nome; nunca vira query | Pedido do dono; elimina o risco de viés pelo `@` |
| Leitura de conteúdo | `contents.text` dentro do `search` | Um round-trip por busca |
| Tipo do feedback | `unknown` serializado | Independe da forma final da F3 |
| Persistência | Campos opcionais no `research` jsonb; sem migration | Contrato compartilhado 4 |
| `dominio_email` fora do `research.empresa` | Remover da cópia | Minimização de dado pessoal no `market_insights` |
| Decisão de projeto a registrar | Na mescla em `dev`, acrescentar ao `.specs/STATE.md` um AD: "pesquisador com identidade determinística + deep research limitado (14 buscas, 3 LLM, 120 s); domínio do e-mail só como sinal fraco" | Não editar `STATE.md` agora evita conflito com F1/F3 que também acrescentam ADs |
