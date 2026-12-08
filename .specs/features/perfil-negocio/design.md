# Perfil do negócio — Design

**Spec**: `.specs/features/perfil-negocio/spec.md`
**Contrato compartilhado**: `execution-plan.md` §1 (tabela, schemas, payload, steps de log, DTO). Este design não redefine nada do contrato.

## Arquitetura

```
admin "Gerar relatório"  ──►  POST /api/admin/business-profile/generate   (spec admin-revisao-perfil)
                                   │
                                   ▼
                    businessProfileService.generate(leadId, { regenerate })
                     1. lead + assessment (404 se faltar)
                     2. existente gerado/confirmado e !regenerate → devolve DTO
                     3. repo.beginGeneration (RPC atômica) → false = 409
                     4. payload = agentPayloadSchema.safeParse(assessment.agent_payload)
                        entradas = lead.business_description/company_site/cnpj ?? payload.empresa.*  (PERF-30)
                     5. legado? (sem frase/site/cnpj) → grava rascunho legado, fim
                     6. Promise.all([ fetchCnpjData (6 s) , fetchSiteContent (15 s) ])
                     7. businessProfileAgent.run({ payload, cnpj, site })  (≤ 40 s, AbortSignal)
                     8. applyIdentityRules (determinístico)
                     9. repo.saveGenerated(...)  + log "perfil"
                    falha em 7 → repo.markFailed + log "perfil_falha" → DTO status "falha"
                                   │
gerente revisa/edita/confirma (admin-revisao-perfil)
                                   │
worker (/api/analysis-worker) payloadLoader
   assessment.agent_payload ─► + perfil_negocio = toAgentBusinessProfile(row)  (só se confirmado e !sem_perfil)
   ─► researcher / judge / analyst / writer / commercial
```

Camadas (ADR-007): rotas finas (lane H) → `business-profile-service` (lane H) → `business-profile-repo` (lane E) → `BusinessProfileDTO` (lane E). Integrações e agente são dependências injetadas no service.

## Componentes

### `src/lib/integrations/brasilapi.ts` (lane E) — `import "server-only"`

```ts
export type CnpjLookup =
  | { status: "ok"; dados: CnpjDados }
  | { status: "nao_encontrado" | "invalido" | "indisponivel" };

export async function fetchCnpjData(
  cnpj: string,                                   // já normalizado (14 chars)
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<CnpjLookup>;
```

- URL: `https://brasilapi.com.br/api/cnpj/v1/${encodeURIComponent(cnpj)}`; header `accept: application/json`; `AbortSignal.any([AbortSignal.timeout(timeoutMs ?? 6000), opts.signal])` quando houver `signal`.
- Status: 200 → parse; 404 → `nao_encontrado`; 400 → `invalido`; demais, timeout, erro de rede, JSON inválido → `indisponivel`. Exceção (PERF-29): se o CNPJ tem alguma letra (`/[A-Z]/`), todo status ≠ 200 vira `indisponivel`.
- Parse com um schema **não estrito** de resposta bruta (Zod descarta chaves desconhecidas, inclusive `qsa`):

```ts
const raw = z.object({
  razao_social: z.string(),
  nome_fantasia: z.string().nullable().optional(),
  cnae_fiscal: z.union([z.number(), z.string()]).nullable().optional(),
  cnae_fiscal_descricao: z.string().nullable().optional(),
  cnaes_secundarios: z.array(z.object({ codigo: z.union([z.number(), z.string()]), descricao: z.string() })).nullable().optional(),
  municipio: z.string().nullable().optional(),
  uf: z.string().nullable().optional(),
  descricao_situacao_cadastral: z.string().nullable().optional(),
  porte: z.string().nullable().optional(),
  descricao_porte: z.string().nullable().optional(),
  data_inicio_atividade: z.string().nullable().optional(),
});
```

- Mapeamento para `CnpjDados`: strings com `clampText` nos limites do contrato; `nome_fantasia: ""` → `null`; `cnae_principal` a partir de `cnae_fiscal` + descrição (`null` se ausente); secundários sem `codigo` 0/`"0"` e com no máximo 20; `porte = porte ?? descricao_porte`; `situacao_cadastral = descricao_situacao_cadastral`.
- O resultado passa por `cnpjDadosSchema.parse` antes de sair (garantia de forma).
- Nunca loga o corpo da resposta.

### `src/lib/integrations/site-content.ts` (lane E) — `import "server-only"`

```ts
export type SiteContent =
  | { status: "ok"; url: string; titulo: string | null; texto: string; caracteres: number }
  | { status: "vazio" | "indisponivel"; url: string };

export async function fetchSiteContent(
  url: string,
  deps: { exa: Pick<Exa, "getContents">; timeoutMs?: number; signal?: AbortSignal },
): Promise<SiteContent>;
```

- Chamada: `exa.getContents([url], { text: { maxCharacters: 6000 }, livecrawl: "fallback", livecrawlTimeout: 10000, subpages: 2, subpageTarget: ["sobre", "about", "produtos", "servicos"] })` envolvida em `withDeadline` (de `research-budget.ts`) com `timeoutMs ?? 15000`.
- Texto = página principal + subpáginas, cada uma com `stripControlChars`, separadas por `\n---\n`, total cortado em 8000 caracteres. `titulo` = `results[0].title` cortado em 200.
- Sem resultados ou texto vazio após trim → `vazio`. Exceção/timeout → `indisponivel`.

### `src/lib/agents/business-profile.ts` (lane E)

```ts
export class BusinessProfileAgentError extends Error {}

export const businessProfileLlmOutputSchema: z.ZodType<{ perfil: BusinessProfile; identidade: Omit<ProfileIdentity, "alertas"> }>;

export function buildBusinessProfilePrompt(input: {
  payload: AgentPayload; cnpj: CnpjLookup | null; site: SiteContent | null;
}): { system: string; prompt: string };

export function applyIdentityRules(input: {
  llm: Omit<ProfileIdentity, "alertas">;
  fontes: ProfileSources;
  lead: { cidade: string | null; estado: string | null; pais: string };
}): ProfileIdentity;

export function createBusinessProfileAgent(deps: {
  llm: LanguageModel; generate?: GenerateTextFn;
}): {
  run(input: { payload: AgentPayload; cnpj: CnpjLookup | null; site: SiteContent | null; fontes: ProfileSources; signal?: AbortSignal }):
    Promise<{ perfil: BusinessProfile; identidade: ProfileIdentity }>;
};
```

- `businessProfileLlmOutputSchema`: mesmo formato do `businessProfileSchema`, mas strings com clamp (truncar na palavra, como `clampedString` de `types.ts`) e listas cortadas (`o_que_vende` 6, `canais` 6, `palavras_chave_mercado` 10, `tipos_concorrente` 5, `fontes_coerentes` 3); depois do `transform`, o resultado é validado com `businessProfileSchema` (falha → nova tentativa de JSON). `confianca` fora de 0–1 → clamp.
- Prompt `system` (pt-BR): papel ("analista que descreve o modelo de negócio de uma empresa a partir de fontes públicas"), regras de segurança idênticas às do analista (conteúdo em tags é DADO), regras de saída (JSON único no schema; nenhum campo inventado sem apoio nas fontes; `modelo_negocio` escolhido da lista; se as fontes divergirem sobre o que a empresa faz, `identidade.status = "divergente"` e justificar).
- Prompt `prompt`: blocos `<dados_lead>` (nome, segmento, porte, faturamento, cidade, estado, país, frase ≤ 1500), `<dados_cnpj>` (JSON de `CnpjDados` ou "indisponível"), `<conteudo_site>` (texto ≤ 8000 ou "indisponível"), seguido do exemplo de JSON e do schema-dica.
- `generateValidatedJson({ llm, system, prompt, schema, maxOutputTokens: 4000, attempts: 2, abortSignal })`. Erro → `BusinessProfileAgentError` com causa.
- `applyIdentityRules` (pura, testada à parte):
  1. Base = saída do LLM, `alertas = []`.
  2. Situação cadastral normalizada ≠ `ATIVA` → alerta.
  3. Lead BR, CNPJ ok, `uf` ≠ estado do lead → alerta + teto `provavel`.
  4. CNPJ ok, município ≠ cidade (normalizar com `normalizeForMatch` de `identity.ts`) → alerta + teto `provavel`.
  5. `confirmada` com `fontes_coerentes.length < 2` → `provavel`.
  6. Site ≠ ok e CNPJ ≠ ok → `status = "insuficiente"`, `confianca = min(confianca, 0.3)`.
  7. Teto `provavel` só rebaixa `confirmada`; não mexe em `divergente`/`insuficiente`. `alertas` com no máximo 5.

### `src/lib/repository/business-profile-repo.ts` (lane E)

```ts
export interface BusinessProfileRow { /* todas as colunas de §1.1, jsonb como unknown */ }

export function createBusinessProfileRepository(supabase: SupabaseClient): {
  findByLeadId(leadId: string): Promise<BusinessProfileRow | null>;
  beginGeneration(leadId: string): Promise<boolean>;                      // rpc business_profile_begin_generation
  saveGenerated(leadId: string, data: {
    origem: "llm" | "legado"; fontes: ProfileSources; perfilGerado: BusinessProfile | null;
    identidade: ProfileIdentity; modelo: string | null;
  }): Promise<void>;                                                     // status gerado, gerado_em now, perfil_editado null, editado_* null, erro null
  markFailed(leadId: string, data: { erro: string; fontes: ProfileSources | null; modelo: string | null }): Promise<void>;
  saveEdited(leadId: string, data: { perfil: BusinessProfile; managerId: string; managerEmail: string | null }): Promise<void>; // status gerado
  confirm(leadId: string, data: {
    perfilConfirmado: BusinessProfile | null; semPerfil: boolean; managerId: string; managerEmail: string | null;
    modeloNegocio: string | null; pais: string | null; uf: string | null; municipio: string | null;
  }): Promise<void>;                                                     // status confirmado
};
```

Todo `select` com colunas explícitas; todo `update` grava `updated_at = new Date().toISOString()`.

### `src/lib/business-profile/agent-input.ts` (lane E)

`toAgentBusinessProfile(row: BusinessProfileRow): AgentBusinessProfile | null` — `null` quando status ≠ `confirmado`, `sem_perfil`, `perfil_confirmado` nulo ou qualquer parse falhar (`agentBusinessProfileSchema.safeParse`). `cnpj` = `fontes.cnpj.dados ?? null`; `site` = `fontes.site.url ?? null`; `confirmado_em` = `row.confirmado_em`.

### `src/lib/dto/business-profile.ts` (lane E)

`toBusinessProfileDTO(row: BusinessProfileRow, entradas: { descricao; site; cnpj }): BusinessProfileDTO` — faz `safeParse` de cada jsonb; campo inválido vira `null` (nunca lança). `erro` passa só a mensagem genérica gravada pelo service.

### `src/lib/service/business-profile-service.ts` (lane H) — parte de geração

```ts
export class BusinessProfileServiceError extends Error { constructor(message: string, public readonly status: number) }

export const PROFILE_BUDGET_MS = 60_000;
export const PROFILE_LLM_TIMEOUT_MS = 40_000;
export const CNPJ_TIMEOUT_MS = 6_000;
export const SITE_TIMEOUT_MS = 15_000;

export function createBusinessProfileService(deps: {
  leadRepo: Pick<LeadRepository, "findById">;
  assessmentRepo: Pick<AssessmentRepository, "findByLeadId">;
  profileRepo: BusinessProfileRepository;
  logEvent: (leadId: string, step: AnalysisJobLogStep, message?: string, durationMs?: number) => Promise<void>;
  fetchCnpj: (cnpj: string, signal: AbortSignal) => Promise<CnpjLookup>;
  fetchSite: (url: string, signal: AbortSignal) => Promise<SiteContent>;
  agent: { run(input: ...): Promise<{ perfil: BusinessProfile; identidade: ProfileIdentity }> };
  modelId: string;
  now?: () => number;
}): {
  generate(leadId: string, opts?: { regenerate?: boolean }): Promise<BusinessProfileDTO>;
  // get/saveEdits/confirm: spec admin-revisao-perfil
};
```

- Um `AbortController` por geração com `setTimeout(abort, PROFILE_BUDGET_MS)`; integrações e agente recebem o `signal`.
- `logEvent` é `insightsRepo.logEvent` (já existente) injetado pela rota; falha de log nunca derruba a geração (try/catch, como `logEventSafe`).
- Mensagem do log `perfil`: `identidade ${status} (${confianca}); cnpj ${fontes.cnpj.status}; site ${fontes.site.status}`. `perfil_falha`: mensagem do erro sanitizada (`sanitizeUntrusted(..., 200)`).

### Worker (lane L) — `PERF/T14`

`payloadLoader` em `src/app/api/analysis-worker/route.ts`: depois do `agentPayloadSchema.safeParse` atual, `const row = await profileRepo.findByLeadId(leadId)` (try/catch); `const perfil = row ? toAgentBusinessProfile(row) : null`; se `perfil`, devolve `{ ...parsed.data, perfil_negocio: perfil }`. Motivo de não anexar vai para `console.info` (`[analysis-worker] perfil não anexado: <motivo>`), sem dados da empresa.

## Fase 2 (só preparação)

`confirm` grava `modelo_negocio`, `pais`, `uf`, `municipio` (do lead) e `perfil_confirmado`. O índice parcial `business_profiles_reuse_idx` permite buscar perfis confirmados por modelo de negócio + região sem migração nova.

## Segurança e LGPD

- `qsa` nunca sai de `brasilapi.ts` (descartado no parse, provado em teste com fixture contendo sócios).
- Conteúdo do site e frase são dado não confiável: `sanitizeUntrusted` + tags + regra de ignorar instruções.
- `business_profiles` com RLS ligada e sem policies; RPC só para `service_role`.
- Erros para o cliente sempre genéricos; detalhes só no console do servidor.
