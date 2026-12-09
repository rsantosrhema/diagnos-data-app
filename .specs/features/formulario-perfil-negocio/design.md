# Campos do negócio no formulário — Design

**Spec**: `.specs/features/formulario-perfil-negocio/spec.md`
**Contrato compartilhado**: `.specs/features/perfil-negocio/execution-plan.md` §1.1, §1.3, §1.4, §1.8, §1.10 (não redefina nada daqui).

## Fluxo

```
/diagnostico (etapa info)
  ├─ selects perfil_01..03 (contrato JSON, inalterado)
  ├─ textarea businessDescription  (30–1500, contador "N/1500")
  ├─ input companySite             (normalizeCompanySite no blur e no avançar)
  └─ input cnpj (só pais = BR)     (máscara + isValidCnpj)
        │ submitScreener({..., businessDescription, companySite, cnpj?})
        ▼
/api/public-proxy/screener → /api/screener (route inalterada: valida screenerSubmissionSchema)
        ▼
screenService.submitScreener
  1. honeypot `website`              (inalterado)
  2. resolve lead → location.pais
  3. regra do CNPJ por país          (novo: 400 antes de gravar)
  4. bloqueia reenvio                (inalterado)
  5. scores                          (inalterado)
  6. buildAgentPayload({..., business: { descricao, site, cnpj }, location: {..., estadoNome }})
  7. leadRepo.updateBusinessInfo(leadId, ...)  ← novo, ANTES de createAssessmentResponse
  8. createAssessmentResponse / createDiagnostic / updateStatus (inalterados)
```

`updateBusinessInfo` roda dentro do mesmo `try` que hoje grava a avaliação: se falhar, nada mais é gravado (FORM-16). Ele vem primeiro porque é idempotente (sobrescreve as colunas) e a avaliação é a operação que bloqueia reenvio.

## Componentes

### `src/lib/validation/cnpj.ts` (lane B)

```ts
const CNPJ_RE = /^[0-9A-Z]{12}[0-9]{2}$/;
const W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function normalizeCnpj(input: string): string {
  return input.replace(/[.\-/\s]/g, "").toUpperCase();
}

function dv(values: number[], weights: number[]): number {
  const sum = values.reduce((acc, v, i) => acc + v * weights[i], 0);
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

export function isValidCnpj(input: string): boolean {
  const c = normalizeCnpj(input);
  if (!CNPJ_RE.test(c)) return false;
  if (/^(.)\1{13}$/.test(c)) return false;
  const vals = [...c.slice(0, 12)].map((ch) => ch.charCodeAt(0) - 48);
  const d1 = dv(vals, W1);
  const d2 = dv([...vals, d1], W2);
  return c.endsWith(`${d1}${d2}`);
}

export function formatCnpj(n: string): string {
  return `${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-${n.slice(12, 14)}`;
}
```

Exemplos conferidos com a fórmula (lição L-006): `112223330001` → DV `81`; `12ABC34501DE` → DV `35`; `000000000000` → DV `00` (recusado pela regra de repetição).

### `src/lib/validation/site-url.ts` (lane B)

```ts
export function normalizeCompanySite(input: string): SiteUrlResult {
  const raw = input.trim();
  if (!raw) return { ok: false, reason: "vazio" };
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let u: URL;
  try { u = new URL(withScheme); } catch { return { ok: false, reason: "formato" }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { ok: false, reason: "protocolo" };
  if (u.username || u.password) return { ok: false, reason: "host" };
  const host = u.hostname.toLowerCase();
  if (!isPublicHostname(host)) return { ok: false, reason: "host" };
  const path = u.pathname.replace(/\/+$/, "");
  const url = `https://${host}${path}`;           // sempre https; sem porta, query, hash
  if (url.length > 300) return { ok: false, reason: "tamanho" };
  return { ok: true, url, host };
}
```

`isPublicHostname`: tem ponto; último rótulo só letras com 2+ caracteres; não é IPv4/IPv6; não termina em `.local`, `.internal`, `.localhost`; não é `localhost`. `siteHost(url)` devolve o host sem `www.` (usado por `concorrentes-modelo-negocio` para excluir o próprio domínio).

Decisão: sempre gravar `https://`. Um site só em `http` ainda é encontrado pelo Exa pelo host; o protocolo não importa para a pesquisa.

### `src/lib/schemas/screener.ts` (lane D)

Acrescentar ao objeto (antes de `.strict()`), conforme §1.10:

```ts
businessDescription: z.string().trim()
  .min(30, "Descreva em pelo menos 30 caracteres")
  .max(1500, "Use no máximo 1500 caracteres")
  .transform(sanitizeText),
companySite: z.string().trim().min(1, "Informe o site da empresa").max(300)
  .superRefine((v, ctx) => {
    if (!normalizeCompanySite(v).ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe um site válido (ex.: www.suaempresa.com.br)" });
  })
  .transform((v) => (normalizeCompanySite(v) as { ok: true; url: string }).url),
cnpj: z.string().trim().max(32).optional()
  .superRefine((v, ctx) => {
    if (v !== undefined && v !== "" && !isValidCnpj(v)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe um CNPJ válido" });
  })
  .transform((v) => (v ? normalizeCnpj(v) : undefined)),
```

O `agentPayloadSchema` "legado/duplicado" que vive nesse arquivo não muda.

### `src/lib/service/screen-service.ts` (lane D)

- Depois de resolver `location`: aplicar FORM-11/FORM-12 com `location.pais`.
- `buildAgentPayload(... business: { descricao: submission.businessDescription, site: submission.companySite, cnpj: location.pais === "BR" ? submission.cnpj ?? null : null })`.
- Dentro do `try` de persistência, primeiro `await leadRepo.updateBusinessInfo(leadId, { businessDescription, companySite, cnpj })`.
- `LOC/T15`: `location` também carrega `estadoNome` (de `lead.state_name`), repassado em `buildAgentPayload`.

### `src/app/diagnostico/page.tsx` (lane D)

- `FormState` ganha `businessDescription: string`, `companySite: string`, `cnpj: string`; o rascunho em `localStorage` passa a salvá-los (mesma chave, campos extras; rascunho antigo sem eles → string vazia).
- `pais` vem de `readStoredLead()?.pais ?? "BR"` (já existe `StoredLead.pais`).
- `validateInfo()` acrescenta as três regras com as mensagens exatas do spec.
- CNPJ: `onChange` aplica `maskCnpj(value)` local (uppercase, só `[0-9A-Z]`, insere `.`, `/`, `-` nas posições 2, 5, 8, 12) e limita a 18 caracteres; `isValidCnpj` no avançar.
- `handleSubmit` envia `businessDescription`, `companySite` e `cnpj` (só quando BR).
- IDs de campo para testes: `businessDescription`, `companySite`, `cnpj`.

### `src/lib/repository/lead-repo.ts` e `src/lib/api/client.ts` (lane A)

Conforme §1.4 e §1.10 do contrato.

## Segurança

- Frase e site entram nos prompts só pela feature `perfil-negocio`, sempre com `sanitizeUntrusted` e dentro de tags de dado.
- Nenhum campo novo é renderizado como HTML. A frase aparece no admin como texto (React escapa).
- CNPJ não é segredo; não há PII de pessoa física.

## Testes (resumo)

| Arquivo | O que prova |
| --- | --- |
| `src/lib/validation/cnpj.test.ts` | DVs dos exemplos, alfanumérico, máscara, repetidos, tamanho 13/15, minúsculas |
| `src/lib/validation/site-url.test.ts` | normalização, cada `reason`, limite exato de 300 e 301 |
| `src/lib/schemas/screener.test.ts` | 29/30/1500/1501 caracteres, site inválido, CNPJ inválido, chave desconhecida |
| `src/lib/service/screen-service.test.ts` | BR sem CNPJ → 400; não BR com CNPJ → 400; ordem das gravações; falha do update → 500 sem avaliação; payload com os 3 campos |
| `src/app/diagnostico/page.test.tsx` | campos visíveis, CNPJ escondido fora do BR, mensagens, máscara, rascunho restaurado, corpo de `submitScreener` |
