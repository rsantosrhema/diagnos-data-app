# Agente Juiz da Pesquisa de Mercado Design

**Spec**: `.specs/features/agente-juiz/spec.md`
**Status**: Draft

---

## Architecture Overview

O juiz entra entre o pesquisador e o analista, dentro de um loop pequeno e puro (`runResearchWithReview`) que mora em `orchestrator.ts`. O `analysis-service` chama esse loop no lugar da chamada direta ao pesquisador, transforma os eventos do loop em linhas de `analysis_job_logs` e persiste o veredito final em `market_insights.research_review`. O worker (`/api/analysis-worker`) só monta as dependências: pesquisador (Exa), juiz (LLM com modelo e esforço próprios) e o limite de refações vindo do env.

```mermaid
graph TD
    W[analysis-worker route] -->|deps| S[analysis-service.processNext]
    S --> L[runResearchWithReview<br/>orchestrator.ts]
    L -->|tentativa 1: run(payload)| R[researcher.ts]
    L -->|julga| J[judge.ts]
    J --> RB[judge-rubric.ts<br/>score + gates]
    J --> SK[docs/agents/skills/juiz-mercado.md]
    J --> LLM[generateValidatedJson<br/>reasoning + abortSignal]
    L -->|reprovada e há tentativas:<br/>run(payload, {feedback})| R
    L -->|onEvent| LOG[(analysis_job_logs:<br/>researcher, judge, research_retry)]
    L -->|research + review| S
    S -->|review baixa_confianca| A[analyst.ts]
    S --> WR[writer.ts]
    S -->|upsert research_review| MI[(market_insights)]
```

Fluxo do loop (máximo `1 + maxRetries` voltas):

```
tentativa = 1
research = researcher(payload)                    -> evento research
loop:
  se não há juiz: status nao_avaliado, sai
  assessment = judge(research, payload, tentativa) -> evento judge | judge_error (sai)
  se aprovado: status aprovado, sai
  se tentativa > maxRetries: status baixa_confianca com a melhor, sai
  feedback = buildResearchFeedback(assessment, research, tentativa+1) -> evento retry
  research = researcher(payload, { feedback })     -> se lançar: baixa_confianca com a melhor, sai
  tentativa++
```

**Fato que muda o desenho:** `createAgentOrchestrator` existe e tem teste, mas o worker não o usa. O worker passa a `createAnalysisService` um objeto `{ research, analyst, writer }` e o serviço encadeia as etapas em `runPipelineWithLogs` (para logar a duração de cada uma). Por isso o loop é uma função pura exportada de `orchestrator.ts`, consumida pelo serviço (com log) e por `createAgentOrchestrator` (sem log), em vez de lógica nova só dentro do orquestrador não usado.

---

## Decisions

| ID | Decisão | Alternativa descartada | Motivo |
| --- | --- | --- | --- |
| D1 | Loop do juiz é a função pura `runResearchWithReview` em `orchestrator.ts`, com callback `onEvent` | Loop dentro de `analysis-service.runPipelineWithLogs` | Testável sem Supabase; F3 é dona de `orchestrator.ts`; o serviço continua dono do log. |
| D2 | Aprovação decidida por código (`computeJudgeDecision`) sobre as notas; o LLM só dá notas, justificativas e `veredito_sugerido` (registrado, não decisivo) | Confiar no `veredito` do LLM | Reprodutível, testável, resistente a prompt injection que peça "aprove". |
| D3 | Rubrica: 6 critérios, nota 0-5, pesos 25/15/15/10/15/20, limiar 70, eliminatórios `identidade_empresa` ≥ 3 e `relevancia_diagnostico` ≥ 3 | Média simples; limiar 60 | Empresa errada (caso "Grupo Silva") tem de reprovar mesmo com o resto bom; 70 exige "bom" (4) na maioria dos critérios. |
| D4 | Rubrica versionada em código (`JUDGE_RUBRIC_VERSION = "juiz-mercado@1"`) + doc de skill com cabeçalho `versao: juiz-mercado@1`; teste de sincronia | Rubrica só no doc, parseada em runtime | O score não pode depender de parsing de markdown; o doc continua sendo o guia do LLM e o registro humano. Mudança de peso/limiar = bump de versão nos dois lugares. |
| D5 | Persistir o veredito em `market_insights.research_review jsonb` (migration) e logar cada tentativa em `analysis_job_logs` | Só log | Log é texto; a coluna permite auditar o juiz por relatório e alimentar o painel no futuro. |
| D6 | Novos steps de log: `judge`, `research_retry`. Erro do juiz usa `judge` com mensagem `erro: ...` | Step `judge_failed` | Falha do juiz não é falha do pipeline; não deve pintar de vermelho no painel (`LOG_ERROR_STEPS`). |
| D7 | Juiz é opcional nas deps do serviço (`orchestrator.judge?`). O worker só o injeta se `LLM_JUDGE_ENABLED` | Flag lida dentro do serviço | Kill switch sem `process.env` no serviço; testes existentes do serviço (sem juiz) seguem válidos. |
| D8 | `generateValidatedJson` ganha `reasoning?` e `abortSignal?` repassados ao `generateText` | Chamar `generateText` direto no juiz | Reaproveita extração de JSON e re-prompt de schema; mudança aditiva, sem efeito em analista/escritor. |
| D9 | Esforço padrão `high`; `xhigh` aceito por env | Padrão `xhigh` | `xhigh` é rejeitado por parte dos provedores OpenAI-compatible; o dono pode subir por env no Coolify. |
| D10 | Timeout de 120 s por julgamento (um `AbortSignal.timeout(120_000)` compartilhado pelos re-prompts de JSON) | Sem timeout | Pior caso: 3 × (pesquisa ~15 s + juiz ≤ 120 s) + analista + escritor ≈ 480 s < VT de 600 s da fila (migration 0009). |
| D11 | Feedback é sanitizado no lado do juiz (`buildResearchFeedback`): textos de uma linha, cortados; `descartar_fontes` ∩ `research.sources`; `key` duplicada → fica a primeira | Confiar no pesquisador para sanitizar | O feedback nasce de LLM que leu conteúdo web não confiável (OWASP LLM01). O pesquisador (F2) também deve tratar como não confiável. |
| D12 | Primeira tentativa chama `researcher.run(payload)` sem 2º argumento | Sempre passar `{}` | Mantém `toHaveBeenCalledWith(payload)` dos testes atuais e a assinatura antiga válida. |
| D13 | Esgotou: escolhe a tentativa de maior score (empate: mais recente). Erro do juiz: usa a pesquisa mais recente | Sempre a última | A última pode ter piorado; o score é a melhor medida disponível. Sem score (erro), a mais recente foi feita com feedback. |
| D14 | Analista só recebe `review` quando `status = baixa_confianca` | Sempre passar `review` | Mantém `analyst` chamado com `{ research, payload }` nos demais casos (teste atual) e evita ruído no prompt. |
| D15 | Locale (país/idioma) entra no juiz por parâmetro opcional; ligação com `resolveResearchLocale` de F1 numa task pós-mescla | Ler `payload.empresa.pais` agora | O campo não existe na base `dev` até F1 mesclar; ler agora quebraria o typecheck. |
| D16 | Migration nova `0020_agent_judge.sql` | `0019` | F1 provavelmente usa `0019` (país no lead). Na mescla, renumerar para o próximo número livre se houver colisão. |

Restrições de AD vigentes: AD-005 (credenciais do LLM só no servidor) mantida, o juiz usa o mesmo `getEnv()`. AD-008 (log por etapa em `analysis_job_logs`) estendida com dois steps novos. Nenhuma AD é substituída; registrar **AD-013** em `.specs/STATE.md` (task T21).

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `generateValidatedJson` | `src/lib/agents/llm-json.ts` | Chamada do juiz com schema Zod, re-prompt de JSON; ganha `reasoning` e `abortSignal` |
| `getLlmModel` | `src/lib/agents/llm.ts` | Base para `getJudgeLlmModel()` (mesmo provider, modelo `LLM_JUDGE_MODEL ?? LLM_MODEL`) |
| `sanitizeUntrusted` | `src/lib/agents/sanitize.ts` | Dados da empresa, snippets, títulos e todo texto do feedback |
| `loadSegmentSkill` (padrão) | `src/lib/agents/segment-skills.ts` | Mesmo padrão de leitura de `docs/agents/skills/*.md` com fallback |
| Prompt de segurança do analista | `src/lib/agents/analyst.ts` (`ANALYST_SYSTEM_PROMPT`) | Mesmas regras `<dados_empresa>` / `<evidencias_web>` no juiz |
| `EnvSchema` / `ENV_KEYS` | `src/lib/env.ts` | 4 variáveis novas |
| `insightsRepo.logEvent` / `upsert` | `src/lib/repository/market-insights-repo.ts` | Steps novos; campo `researchReview` |
| `LOG_STEP_LABELS` | `src/app/admin/components.tsx` | Rótulos de `judge` e `research_retry` |
| Migration de steps | `supabase/migrations/0011_report_log_email_pdf.sql` | Mesmo padrão `drop constraint if exists` + `add constraint` |

### Integration Points

| System | Integration Method |
| --- | --- |
| LLM OpenAI-compatible | `generateText({ model, system, prompt, maxOutputTokens, reasoning, abortSignal })`. Verificado em `node_modules/@ai-sdk/openai-compatible/dist/index.js`: `reasoning` diferente de `provider-default` vira `reasoning_effort` no corpo da requisição. |
| Supabase `analysis_job_logs` | `check` de `step` ampliado com `judge`, `research_retry` |
| Supabase `market_insights` | Coluna `research_review jsonb` nullable |
| F2 `researcher.ts` | Contrato `run(payload, options?: { feedback?: ResearchFeedback })` + arquivo de teste de contrato `researcher.feedback.test.ts` |
| F1 `research-locale.ts` | Task pós-mescla T22: `resolveResearchLocale(payload)` → parâmetro `locale` do juiz |

---

## Components

### `judge-rubric.ts` (novo, puro, sem imports do projeto)

- **Purpose**: Fonte da verdade da rubrica e da decisão.
- **Location**: `src/lib/agents/judge-rubric.ts`
- **Interfaces**:

```ts
export const JUDGE_RUBRIC_VERSION = "juiz-mercado@1";
export const JUDGE_CRITERION_IDS = [
  "identidade_empresa",
  "aderencia_segmento_pais",
  "coerencia",
  "clareza",
  "fontes_verificaveis",
  "relevancia_diagnostico",
] as const;
export type JudgeCriterionId = (typeof JUDGE_CRITERION_IDS)[number];

export interface JudgeCriterion {
  id: JudgeCriterionId;
  nome: string;          // rótulo pt-BR
  peso: number;          // soma 100
  eliminatorio: boolean; // gate: nota mínima JUDGE_GATE_MIN_NOTA
  pergunta: string;      // o que o juiz verifica (1 frase)
}
export const JUDGE_RUBRIC: readonly JudgeCriterion[];
export const JUDGE_APPROVAL_THRESHOLD = 70;
export const JUDGE_GATE_MIN_NOTA = 3;
export const JUDGE_MAX_NOTA = 5;

export interface JudgeDecision {
  score: number;                         // inteiro 0-100
  aprovado: boolean;
  gatesReprovados: JudgeCriterionId[];   // eliminatórios com nota < 3, na ordem da rubrica
}
export function computeJudgeDecision(
  notas: ReadonlyArray<{ criterio: JudgeCriterionId; nota: number }>,
): JudgeDecision;
// score = Math.round(Σ(nota × peso) / JUDGE_MAX_NOTA); critério ausente conta 0
// aprovado = score >= 70 && gatesReprovados.length === 0

export function selectBestAttempt<T extends { tentativa: number; score: number | null }>(
  attempts: readonly T[],
): T | null; // maior score; empate -> maior tentativa; score null perde de qualquer número

export function renderRubricText(): string; // fallback do doc de skill
```

Tabela da rubrica (`JUDGE_RUBRIC`):

| id | nome | peso | eliminatório | pergunta |
| --- | --- | --- | --- | --- |
| `identidade_empresa` | Identidade da empresa | 25 | sim | Os resultados falam da empresa do lead (nome, segmento, cidade/UF, país), e não de homônima ou de outra empresa? |
| `aderencia_segmento_pais` | Aderência a segmento e país | 15 | não | As evidências tratam do segmento, porte e país do lead? |
| `coerencia` | Coerência interna | 15 | não | Os dados se sustentam entre si (faturamento, porte, segmento, concorrentes) sem contradição? |
| `clareza` | Clareza | 10 | não | Os trechos são objetivos e interpretáveis, sem ruído, spam ou texto truncado que impeça a leitura? |
| `fontes_verificaveis` | Fontes verificáveis | 15 | não | Há URLs de fontes identificáveis e confiáveis que sustentam as afirmações? |
| `relevancia_diagnostico` | Relevância para o diagnóstico de dados | 20 | sim | As evidências ajudam a explicar dores de maturidade de dados do lead (DAMA-DMBOK2)? |

Exemplos de decisão (vão para os testes): todas 5 → 100, aprovado. Todas 4 → 80, aprovado. Todas 3 → 60, reprovado (limiar). Todas 5 exceto `identidade_empresa` = 2 → 85, reprovado (gate). Todas 4 exceto `clareza` = 0 → 72, aprovado.

### `types.ts` (alterado, aditivo)

- **Location**: `src/lib/agents/types.ts`
- **Adições** (nenhum campo existente muda):

```ts
import { JUDGE_CRITERION_IDS } from "./judge-rubric";

export const judgeCriterionIdSchema = z.enum(JUDGE_CRITERION_IDS);

// Saída crua do LLM do juiz
export const judgeLlmOutputSchema = z.object({
  empresa_identificada: z.string().max(200).nullable(),
  notas: z.array(z.object({
    criterio: judgeCriterionIdSchema,
    nota: z.number().int().min(0).max(5),
    justificativa: clampedString(300),
  }).strict()).length(6)
    .superRefine(/* cada um dos 6 critérios exatamente uma vez */),
  problemas: z.array(z.object({
    criterio: judgeCriterionIdSchema,
    descricao: clampedString(300),
    fonte_url: z.string().optional(),
  }).strict()).max(10),
  feedback_pesquisador: z.object({
    instrucoes: clampedString(1000),
    queries_sugeridas: z.array(z.object({
      key: researchSectionSchema.shape.key,
      query: clampedString(200),
    }).strict()).max(4),
    descartar_fontes: z.array(z.string()).max(20),
  }).strict(),
  veredito_sugerido: z.enum(["aprovado", "reprovado"]),
}).strict();
export type JudgeLlmOutput = z.infer<typeof judgeLlmOutputSchema>;

// Contrato com o pesquisador (F2 consome)
export const researchFeedbackSchema = z.object({
  tentativa: z.number().int().min(2),
  instrucoes: z.string().max(1000),
  problemas: z.array(z.string().max(300)).max(10),
  criterios_reprovados: z.array(judgeCriterionIdSchema),
  queries_sugeridas: z.array(z.object({
    key: researchSectionSchema.shape.key,
    query: z.string().min(1).max(200),
  }).strict()).max(4),
  descartar_fontes: z.array(z.string().max(500)).max(20),
}).strict();
export type ResearchFeedback = z.infer<typeof researchFeedbackSchema>;

// Julgamento de uma tentativa (LLM + decisão do código)
export interface JudgeAssessment {
  tentativa: number;
  output: JudgeLlmOutput;
  decision: JudgeDecision; // de judge-rubric.ts
}

// Veredito final persistido em market_insights.research_review
export const researchReviewSchema = z.object({
  versao_rubrica: z.string(),
  status: z.enum(["aprovado", "baixa_confianca", "nao_avaliado"]),
  tentativas: z.number().int().min(1),          // pesquisas executadas
  tentativa_escolhida: z.number().int().min(1),
  score: z.number().int().min(0).max(100).nullable(),
  limiar: z.number().int(),
  notas: z.array(z.object({
    criterio: judgeCriterionIdSchema,
    nota: z.number().int().min(0).max(5),
    justificativa: z.string(),
  }).strict()),                                  // [] quando nao_avaliado
  problemas: z.array(z.string()).max(10),
  historico: z.array(z.object({
    tentativa: z.number().int().min(1),
    score: z.number().int().nullable(),
    aprovado: z.boolean().nullable(),
    erro: z.string().max(200).optional(),
  }).strict()),
  modelo: z.string().nullable(),
  esforco: z.string().nullable(),
}).strict();
export type ResearchReview = z.infer<typeof researchReviewSchema>;
```

O helper `clampedOptionalString` já existe em `types.ts`; criar um `clampedString(max)` irmão (obrigatório) para os campos acima, porque LLMs passam do limite e o corte é preferível a re-prompt.

### `docs/agents/skills/juiz-mercado.md` (novo)

- **Purpose**: Guia do LLM (persona + rubrica detalhada + âncoras de nota + regras de feedback) e registro humano versionado.
- **Estrutura obrigatória**:
  1. Primeira linha: `<!-- versao: juiz-mercado@1 -->`
  2. `# Skill: Juiz de Pesquisa de Mercado`
  3. Persona: especialista de mercado e negócios B2B no Brasil e no exterior, cético, verifica antes de aceitar.
  4. Uma seção `## <id>` por critério (os 6 IDs literais), com peso, se é eliminatório, o que verificar e âncoras 0/1/2/3/4/5.
  5. `## Decisão` com a fórmula, o limiar 70 e os eliminatórios, avisando que o código decide.
  6. `## Feedback ao pesquisador` com regras: instruções acionáveis; `queries_sugeridas` com `key` de seção existente (`segmento`, `faturamento`, `porte`, `concorrentes`); `descartar_fontes` só com URLs da pesquisa; nunca inventar fatos.
  7. `## Sinais de empresa errada` com o caso "Grupo Silva" (homônimo de outro setor; resultados guiados por domínio de e-mail; outro país).
- Âncoras gerais: 0 ausente/errado; 1 grave; 2 fraco; 3 aceitável; 4 bom; 5 excelente.

### `judge-skill.ts` (novo)

- **Location**: `src/lib/agents/judge-skill.ts`
- **Interfaces**: `export const JUDGE_SKILL_PATH` (=`docs/agents/skills/juiz-mercado.md` resolvido a partir de `process.cwd()`); `export function loadJudgeSkill(): string` (lê o arquivo; se ausente ou erro de leitura → `renderRubricText()`); `export function readSkillVersion(text: string): string | null` (regex no comentário da 1ª linha).

### `judge.ts` (novo)

- **Location**: `src/lib/agents/judge.ts`
- **Interfaces**:

```ts
export class JudgeError extends Error {}
export const JUDGE_TIMEOUT_MS = 120_000;
export const JUDGE_MAX_OUTPUT_TOKENS = 4000;

export interface JudgeLocale { paisNome: string; idiomaNome: string } // F1, opcional

export function createJudgeAgent(deps: {
  llm: LanguageModel;
  reasoning?: JudgeReasoningEffort;   // tipo do env
  generate?: GenerateTextFn;          // injeção para testes
  timeoutMs?: number;                 // padrão JUDGE_TIMEOUT_MS
  skill?: string;                     // padrão loadJudgeSkill()
}): {
  run(input: {
    research: MarketResearch;
    payload: AgentPayload;
    tentativa: number;
    locale?: JudgeLocale;
  }): Promise<JudgeAssessment>;
};

export function buildJudgePrompt(input: { research; payload; tentativa; locale? }): string;
```

- **Prompt**: system = persona curta + regras de segurança (iguais às do analista) + "Responda SOMENTE com JSON". Prompt = skill + exemplo JSON + `<dados_empresa>` (nome, segmento, porte, funcionários, faturamento, cidade/estado, país = `locale?.paisNome ?? "Brasil"`) + `<evidencias_web>` (por seção: key, status, query, resultados com título, URL, snippet; tudo via `sanitizeUntrusted`). O juiz não conhece o limite de tentativas; só recebe o número da tentativa atual.
- **Erros**: qualquer exceção (LlmJsonError, AbortError, rede) vira `JudgeError` com `cause`; o loop trata.
- **Dependencies**: `generateValidatedJson`, `judgeLlmOutputSchema`, `computeJudgeDecision`, `loadJudgeSkill`, `sanitizeUntrusted`.

### `research-feedback.ts` (novo, puro)

- **Location**: `src/lib/agents/research-feedback.ts`
- **Interface**: `export function buildResearchFeedback(assessment: JudgeAssessment, research: MarketResearch, proximaTentativa: number): ResearchFeedback`
- **Regras** (D11): `instrucoes` = `feedback_pesquisador.instrucoes` em uma linha (`sanitizeUntrusted` + colapsar espaços), cortada em 1000; `problemas` = `problemas[].descricao` saneadas, ≤ 300 cada, ≤ 10; `criterios_reprovados` = critérios com nota < 3 na ordem da rubrica (inclui eliminatórios); `queries_sugeridas` = uma linha, ≤ 200, vazias descartadas, `key` duplicada mantém a primeira, ≤ 4; `descartar_fontes` = só URLs presentes em `research.sources`, sem duplicatas, ≤ 20; `tentativa = proximaTentativa`. O resultado passa por `researchFeedbackSchema.parse`.
- Separado de `judge.ts` para que o loop (T12) e o juiz (T10) sejam implementados em paralelo.

### `researcher.ts` (alterado, mínimo)

- **Change**: `run(payload: AgentPayload, options?: { feedback?: ResearchFeedback })`. Se `feedback`: (a) para cada `queries_sugeridas[i]`, substitui a query da seção de mesma `key` (se a seção existe na lista base; `concorrentes` só existe com `nome`); (b) depois da busca, remove resultados cujo `url` está em `descartar_fontes` antes de montar `sources`. Sem `feedback`, comportamento idêntico.
- **Contrato com F2**: o teste `src/lib/agents/researcher.feedback.test.ts` (arquivo próprio para não colidir com a reescrita de `researcher.test.ts` por F2) fixa o contrato. F2 pode trocar a implementação, mas esse teste tem de passar.

### `orchestrator.ts` (alterado)

```ts
export type ResearchReviewEvent =
  | { type: "research"; tentativa: number; durationMs: number }
  | { type: "judge"; tentativa: number; assessment: JudgeAssessment; durationMs: number }
  | { type: "judge_error"; tentativa: number; message: string; durationMs: number }
  | { type: "retry"; proximaTentativa: number; criterios: JudgeCriterionId[] };

export interface ResearchReviewDeps {
  research(payload: AgentPayload, options?: { feedback?: ResearchFeedback }): Promise<MarketResearch>;
  judge?(input: { research: MarketResearch; payload: AgentPayload; tentativa: number }): Promise<JudgeAssessment>;
  maxRetries: number;                 // 0-3
  judgeInfo?: { modelo: string; esforco: string };
  onEvent?(event: ResearchReviewEvent): Promise<void> | void; // erros do onEvent são engolidos
  now?: () => number;                 // testes
}

export async function runResearchWithReview(
  deps: ResearchReviewDeps,
  payload: AgentPayload,
): Promise<{ research: MarketResearch; review: ResearchReview }>;
```

`createAgentOrchestrator` ganha `judge?` e `maxRetries?` (padrão 2) nas deps e usa `runResearchWithReview`; `AgentOutput` ganha `review: ResearchReview`. **Desvio registrado (iteração de validação):** no `createAgentOrchestrator` o `review` fica **opcional** (`review?: ResearchReview`) e só é incluído quando há `judge`, porque o teste antigo compara a saída inteira com `toEqual({ research, analysis, insights })` e o spec proíbe alterar asserções antigas. O `AgentOutput` interno do serviço (`analysis-service.ts`) mantém `review` obrigatório; ao ligar o orquestrador à produção, tornar o campo obrigatório e atualizar o teste antigo. Quando `review.status === "baixa_confianca"`, chama `analyst.run({ research, payload, review })`; senão `analyst.run({ research, payload })`.

Montagem do `ResearchReview`:
- `status = aprovado`: tentativa aprovada; `score`/`notas` dela; `problemas` = descrições do output dela.
- `status = baixa_confianca`: tentativa = `selectBestAttempt` das julgadas (ou a mais recente se o juiz falhou depois de uma refação); `score`/`notas`/`problemas` da tentativa escolhida quando julgada, senão da melhor julgada.
- `status = nao_avaliado`: `score = null`, `notas = []`, `problemas = []`, `tentativa_escolhida = 1`.
- `historico`: uma entrada por pesquisa executada (`score`/`aprovado` null quando não julgada; `erro` = mensagem sanitizada ≤ 200 quando o juiz falhou).
- `modelo`/`esforco`: de `judgeInfo`, ou null sem juiz.

### `analysis-service.ts` (alterado)

- `AnalysisServiceDeps.orchestrator.research(payload, options?)`, `orchestrator.judge?`, `orchestrator.analyst(input: { research; payload; review? })`, e `judgeMaxRetries?: number` (padrão 2), `judgeInfo?`.
- `runPipelineWithLogs` chama `runResearchWithReview` com `onEvent` mapeando:
  - `research` → `logEvent(leadId, "researcher", "tentativa N", durationMs)`
  - `judge` → `logEvent(leadId, "judge", "tentativa N: aprovado|reprovado, score S/100[; eliminatórios: a, b]", durationMs)`
  - `judge_error` → `logEvent(leadId, "judge", "erro: <msg sanitizada ≤ 200>", durationMs)`
  - `retry` → `logEvent(leadId, "research_retry", "refazendo pesquisa (tentativa N): <critérios>")`
- `AgentOutput` interno ganha `review`; `insightsRepo.upsert({ ..., researchReview: output.review })`.

### `market-insights-repo.ts` (alterado)

- `AnalysisJobLogStep` += `"judge" | "research_retry"`.
- `UpsertMarketInsightsParams.researchReview?: unknown` → coluna `research_review` só quando definido.
- `MarketInsightsRow.research_review: unknown` e coluna no `select` de `findByLeadId`.

### `env.ts` e `llm.ts` (alterados)

```ts
// env.ts (EnvSchema, ENV_KEYS)
LLM_JUDGE_MODEL: z.string().min(1).optional(),
LLM_JUDGE_REASONING_EFFORT: z.enum(["provider-default","none","minimal","low","medium","high","xhigh"]).default("high"),
LLM_JUDGE_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(2),
LLM_JUDGE_ENABLED: z.enum(["true","false"]).default("true").transform((v) => v === "true"),
export type JudgeReasoningEffort = Env["LLM_JUDGE_REASONING_EFFORT"];

// llm.ts
export function getJudgeLlmModel(): LanguageModel;   // modelo = LLM_JUDGE_MODEL ?? LLM_MODEL
export function getJudgeSettings(): { enabled: boolean; modelo: string; esforco: JudgeReasoningEffort; maxRetries: number };
```

### Worker route (alterado)

`src/app/api/analysis-worker/route.ts`: `research: (payload, options) => createResearcherAgent(...).run(payload, options)`; `judge` presente só se `getJudgeSettings().enabled`, criando `createJudgeAgent({ llm: getJudgeLlmModel(), reasoning })`; passa `judgeMaxRetries` e `judgeInfo`. As configurações são lidas de forma lazy dentro do handler, como hoje (`getEnv()` não pode rodar no import).

### Admin UI (alterado)

- `components.tsx`: `LOG_STEP_LABELS.judge = "Avaliação da pesquisa (juiz)"`, `research_retry = "Pesquisa refeita a pedido do juiz"`; exportar `isLogInfoStep(step)` = `judge | research_retry`.
- `fila/page.tsx`: `judge` no grupo azul do `statusDot`, `research_retry` no âmbar; mostrar `log.message` também quando `isLogInfoStep`, em cinza.

---

## Data Models

Migration `supabase/migrations/0020_agent_judge.sql` (re-executável):

```sql
alter table public.analysis_job_logs drop constraint if exists analysis_job_logs_step_check;
alter table public.analysis_job_logs add constraint analysis_job_logs_step_check
  check (step in ('enqueued','started','researcher','analyst','writer','pdf','email',
                  'completed','failed','pdf_failed','email_failed','requeue',
                  'judge','research_retry'));
alter table public.market_insights add column if not exists research_review jsonb;
comment on column public.market_insights.research_review is
  'Veredito do agente juiz sobre a pesquisa de mercado (researchReviewSchema, rubrica versionada).';
```

Antes de escrever, conferir se outra migration mesclada depois de 0011 já alterou `analysis_job_logs_step_check` (`grep -rn analysis_job_logs_step_check supabase/migrations`) e partir da lista mais recente.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| LLM do juiz fora/timeout/JSON inválido | `JudgeError` → evento `judge_error` → loop encerra; status `nao_avaliado` ou `baixa_confianca` | Relatório sai normalmente; log mostra `erro:` |
| Pesquisador lança na refação | Loop encerra com a melhor julgada, `baixa_confianca` | Relatório sai |
| Pesquisador lança na 1ª tentativa | Propaga (comportamento atual) | Retry da fila; PDF básico na falha definitiva |
| `onEvent` (log) lança | Engolido com `console.error` no serviço (como `logEventSafe`) | Nenhum |
| `upsert` com coluna inexistente (migration não aplicada) | Erro do Supabase → falha do pipeline | Aplicar a migration antes do deploy (ordem no `tasks.md`) |
| Env inválida (`LLM_JUDGE_*`) | `getEnv()` lança no worker → falha do job, logada | Corrigir env no Coolify |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Reasoning no AI SDK 7 | Opção top-level `reasoning` do `generateText` | Verificado no `.d.ts` (`reasoning?: 'provider-default' | 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh'`) e no provider (vira `reasoning_effort`). |
| Timeout | `abortSignal: AbortSignal.timeout(ms)` | API padrão do `generateText`; não depende do formato `timeout` do SDK. |
| Testes | `generate` injetado no juiz; deps mockadas no loop e no serviço | Padrão já usado em `llm-json.test.ts` e `analysis-service.test.ts`; nunca chama LLM real. |

---

## Riscos de mescla com F1 e F2

| Risco | Arquivos | Mitigação |
| --- | --- | --- |
| F2 reescreve `researcher.ts` e `researcher.test.ts` | `src/lib/agents/researcher.ts` | F3 toca só a assinatura e dois pontos (troca de query por `key`, filtro de URLs). Teste de contrato em arquivo próprio. Na mescla (F3 por último), manter a implementação de F2 se ela já honra `options.feedback`; senão reaplicar a mudança de F3 sobre ela (task T23). |
| F2 muda as `key` de seção ou adiciona seções | `types.ts` `researchSectionSchema` | `queries_sugeridas.key` usa `researchSectionSchema.shape.key`; chaves novas entram automaticamente. Regra 4 das costuras: ninguém remove chaves. |
| F1 e F3 criam migration com o mesmo número | `supabase/migrations/` | F3 usa `0020`; renumerar na mescla se houver colisão. |
| F1 altera `env.ts` / `.env.example` | idem | Mudanças em linhas diferentes; conflito textual simples. |
| F1 ou F2 alteram `analyst.ts` (idioma) | `src/lib/agents/analyst.ts` | F3 só adiciona um bloco opcional ao prompt e um campo opcional no input. |
| F1 adiciona `pais` ao `AgentPayload` | `src/lib/screener/agent-payload.ts` | F3 não toca o payload; locale entra por parâmetro (T22). |
