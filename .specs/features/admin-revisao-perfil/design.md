# Revisão do perfil no admin — Design

**Spec**: `.specs/features/admin-revisao-perfil/spec.md`
**Contrato**: `execution-plan.md` §1.1 (tabela/status), §1.2 (schemas), §1.11 (rotas e DTO). Geração: `perfil-negocio/design.md`.

## Estados do perfil

```
 (sem linha) ──generate──► gerando ──ok──► gerado ──confirm──► confirmado
                              │                ▲  │                 │
                              └──falha──► falha │  └─saveEdits─┐    │
                                          │     │              ▼    │
                                          │     └──────── gerado ◄──┘ saveEdits
                                          ├──generate(regenerate)──► gerando
                                          └──saveEdits / confirm(semPerfil)
 gerado|confirmado|falha ──generate(regenerate)──► gerando
```

| De → Para | Operação | Guarda |
| --- | --- | --- |
| nada/gerado/confirmado/falha → gerando | `generate` | RPC atômica; `gerando` há < 3 min → 409 |
| gerando → gerado/falha | fim da geração | só o service |
| gerado/confirmado/falha → gerado | `saveEdits` | não `gerando` (409); existe (404) |
| gerado/confirmado/falha → confirmado | `confirm` | não `gerando` (409); precisa de perfil (gerado, editado ou enviado) ou `semPerfil` |

O status do relatório continua em `market_insights.status` (pendente/processando/analisado/falha). O status do lead não muda (ver nota do `leads_status_check` no contrato).

## Sequência "Confirmar e gerar"

```
page ──POST /api/admin-proxy/business-profile/confirm {leadId, perfil}──► proxy (injeta chave)
  ──► /api/admin/business-profile/confirm
        verifyInternalApiKey → requireManager → confirmSchema.safeParse
        businessProfileService.confirm(leadId, { perfil? , semPerfil? }, manager)
            ├─ saveEdited (se perfil ≠ perfil_gerado)
            ├─ profileRepo.confirm(...)
            └─ logEvent("perfil_confirmado")
        adminService.generateReport(leadId)   ← agora checa perfil confirmado
        dispatchWorker(req)                   ← extraído para src/lib/http/dispatch-worker.ts
  ◄── { ok: true, queued: true }
```

Confirm e enfileiramento ficam na rota (orquestração de dois services já existentes, sem lógica nova), como a rota `reprocess` faz hoje com `generateReport` + `dispatchWorker`.

## Componentes

### `src/lib/schemas/business-profile-admin.ts` (lane H)

```ts
export const leadIdParamSchema = z.string().uuid();
export const generateProfileSchema = z.object({ leadId: z.string().uuid(), regenerate: z.boolean().optional() }).strict();
export const saveProfileSchema = z.object({ perfil: businessProfileSchema }).strict();
export const confirmProfileSchema = z.object({
  leadId: z.string().uuid(),
  perfil: businessProfileSchema.optional(),
  semPerfil: z.literal(true).optional(),
}).strict().refine((v) => !(v.perfil && v.semPerfil), { message: "Use perfil ou semPerfil, não os dois" });
```

### `src/lib/service/business-profile-service.ts` (lane H) — métodos de revisão

```ts
get(leadId: string): Promise<BusinessProfileDTO | null>;
saveEdits(leadId: string, perfil: BusinessProfile, manager: { id: string; email?: string }): Promise<BusinessProfileDTO>;
confirm(leadId: string, input: { perfil?: BusinessProfile; semPerfil?: true }, manager: { id: string; email?: string }): Promise<void>;
```

- `get`: lead inexistente/sem diagnóstico → 404 "Lead sem diagnóstico"; sem linha → `null`.
- `confirm` sem `perfil` e sem `semPerfil`: usa `perfil_editado ?? perfil_gerado`; ambos nulos → 400 "Preencha o perfil ou gere sem perfil".
- `confirm` grava região a partir do lead: `pais = lead.pais`, `uf = lead.state`, `municipio = lead.city`; `modeloNegocio = perfil.modelo_negocio` ou `null` com `semPerfil`.
- `entradas` do DTO: do `agent_payload.empresa` (`descricao_negocio`, `site`, `cnpj`).

### Correção de site/CNPJ (lanes A, E, H, I)

- `leadRepo.updateCompanyIdentifiers(id, { companySite, cnpj })` (lane A, `REV/T14`): `update({ company_site, cnpj })`.
- `profileRepo.markInputsEdited(leadId, { managerId, managerEmail })` (lane E, `REV/T15`): grava `entradas_editadas_por`, `_email`, `_em`, `updated_at`; DTO ganha `entradasEditadasEm`/`entradasEditadasPorEmail`.
- `service.updateInputs(leadId, { companySite, cnpj }, manager)` (lane H, `REV/T16`): lead/diagnóstico (404); perfil `gerando` (409); `cnpj` com lead não BR (400); normaliza com `normalizeCompanySite`/`normalizeCnpj`; grava no lead e marca autoria; devolve o DTO (sem gerar). Schema `updateInputsSchema = z.object({ companySite: z.string().trim().min(1).max(300), cnpj: z.string().trim().max(32).nullable().optional() }).strict()` com `superRefine` igual ao do screener.
- Rota `PUT /api/admin/business-profile/[leadId]/inputs` + proxy (lane H, `REV/T17`); limite pelo prefixo genérico (60/min).
- UI (lane I, `REV/T18`): bloco "Site e CNPJ do lead" na página de perfil, com máscara de CNPJ (mesma regra do `/diagnostico`), botão "Salvar" e, depois, "Regerar perfil com os novos dados". Cliente: `updateBusinessProfileInputs(leadId, { companySite, cnpj })`.

### `src/lib/service/admin-service.ts` (lane H)

- Nova dependência opcional `businessProfileRepo?: Pick<BusinessProfileRepository, "findByLeadId">`.
- `generateReport`: depois das checagens atuais, `if (!deps.businessProfileRepo) throw new AdminServiceError("Erro interno", 500)`; perfil ausente ou `status !== "confirmado"` → 409 "Confirme o perfil do negócio antes de gerar o relatório".
- `getDashboard`, `cancelReport`, `getReportPdf` não mudam e não exigem o repo (rotas atuais continuam compilando).

### `src/lib/http/dispatch-worker.ts` (lane H)

Mover `getWorkerBaseUrl` e `dispatchWorker` de `src/app/api/admin/analysis/reprocess/route.ts` sem mudar comportamento (`import "server-only"`). A rota `reprocess` passa a importar daqui e a injetar `businessProfileRepo` no `createAdminService`.

### Rotas internas (lane H)

| Arquivo | Handler |
| --- | --- |
| `src/app/api/admin/business-profile/[leadId]/route.ts` | `GET` (get), `PUT` (saveEdits) |
| `src/app/api/admin/business-profile/generate/route.ts` | `POST` (generate) |
| `src/app/api/admin/business-profile/confirm/route.ts` | `POST` (confirm → generateReport → dispatchWorker) |

Padrão de cada rota (igual a `reprocess/route.ts`): `verifyInternalApiKey` → 401 "Chave interna inválida"; `requireManager` → `unauthorized()`; JSON inválido → 400; `safeParse` → 400 `{ error: "Dados inválidos", issues: error.flatten().fieldErrors }`; `BusinessProfileServiceError`/`AdminServiceError` → `{ error: message }` com o status; demais → 500 "Erro interno" + `console.error` com `leadId`.

A rota `generate` monta as dependências do service:

```ts
const exa = new Exa(getEnv().EXA_API_KEY);
createBusinessProfileService({
  leadRepo, assessmentRepo, profileRepo,
  logEvent: (id, step, msg, ms) => insightsRepo.logEvent(id, step, msg, ms),
  fetchCnpj: (cnpj, signal) => fetchCnpjData(cnpj, { signal }),
  fetchSite: (url, signal) => fetchSiteContent(url, { exa, signal }),
  agent: createBusinessProfileAgent({ llm: getStageLlmModel("profile") }),
  modelId: getStageModelId("profile"),
});
```

Rotas `GET`/`PUT`/`confirm` constroem o service com `fetchCnpj`/`fetchSite`/`agent` que lançam se chamados (não são usados nesses métodos) — use um helper `notUsed()` no próprio arquivo de rota.

`export const maxDuration = 90;` na rota `generate` (inofensivo no Coolify, protege em plataformas com limite).

### Proxies (lane H)

`src/app/api/admin-proxy/business-profile/[leadId]/route.ts` (`GET`, `PUT` → `admin/business-profile/${leadId}`), `.../generate/route.ts`, `.../confirm/route.ts` — todos `proxyToInternal`. O `leadId` do path é validado como UUID no proxy antes de montar o target (evita path traversal no target).

### Middleware (lane H)

Acrescentar, nesta ordem, antes de qualquer prefixo mais curto:

```ts
"/api/admin-proxy/business-profile/generate": { limit: 10, windowMs: 60_000 },
"/api/admin-proxy/business-profile/confirm":  { limit: 10, windowMs: 60_000 },
"/api/admin-proxy/business-profile":          { limit: 60, windowMs: 60_000 },
```

### Cliente (lane I) — `src/lib/api/business-profile-client.ts`

```ts
export function getBusinessProfile(leadId: string): Promise<{ profile: BusinessProfileDTO | null }>;
export function generateBusinessProfile(leadId: string, regenerate?: boolean): Promise<{ profile: BusinessProfileDTO }>;
export function saveBusinessProfile(leadId: string, perfil: BusinessProfile): Promise<{ profile: BusinessProfileDTO }>;
export function confirmBusinessProfile(input: { leadId: string; perfil?: BusinessProfile; semPerfil?: true }): Promise<{ ok: true; queued: true }>;
```

Todos via `apiFetch` exportado de `src/lib/api/client.ts`.

### UI (lane I)

- `src/components/admin/BusinessProfileEditor.tsx` (client): props `{ value: BusinessProfile | null; segmento: string | null; disabled: boolean; onChange(p: BusinessProfile | null, errors: Record<string, string>): void }`. Selects com rótulos PT: `MODELO_NEGOCIO_LABEL` (ex.: `holding_grupo` → "Holding / grupo empresarial", `distribuicao_atacado` → "Distribuição / atacado") definido no próprio componente. Listas: um input por item + "Adicionar" (respeita máximo) + "Remover". Validação com `businessProfileSchema.safeParse` a cada mudança; mensagens por caminho (`o_que_vende.2`).
- `src/app/admin/leads/[leadId]/perfil/page.tsx` (client): estados `carregando | gerando | pronto | erro`; blocos "Entradas do lead", "Fontes", "Identidade" (badge: confirmada verde, provável âmbar, divergente/insuficiente vermelho), editor, ações "Salvar edição", "Regerar perfil", "Confirmar e gerar", "Gerar sem perfil" (este só com status `falha` ou origem `legado`, com confirmação). Reaproveita o padrão de toast de `leads/[leadId]/page.tsx` (copiar o componente local; não extrair, para não tocar arquivo de outra lane na mesma onda).
- `src/app/admin/page.tsx`: `onGenerateReport` vira `router.push(/admin/leads/${leadId}/perfil)`.
- `src/app/admin/leads/[leadId]/page.tsx`: `handleReprocess` vira navegação para a página de perfil; rótulo do botão "Gerar relatório".
- `src/app/admin/components.tsx`: rótulos dos 3 steps novos; `isLogInfoStep` trata `perfil` e `perfil_confirmado` como info e `perfil_falha` como erro.

## Segurança

- `editado_por`/`confirmado_por` vêm de `requireManager(req).id`, nunca do corpo (AGENTS.md §8.6).
- Corpo limitado a 256 KB pelo proxy existente; o perfil tem no máximo ~6 KB.
- Nenhuma rota pública nova; o perfil não aparece em `/r`.
