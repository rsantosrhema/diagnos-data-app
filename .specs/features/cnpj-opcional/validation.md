# CNPJ opcional com busca web de fallback — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados (por AC)

| Requirement | Teste |
| --- | --- |
| CNPJ-01..05 | `src/app/diagnostico/page.test.tsx` |
| CNPJ-06..08 | `src/lib/service/screen-service.test.ts` |
| CNPJ-09..13, 20, 21 | `src/lib/service/business-profile-service.test.ts` |
| CNPJ-14, 15 | `src/lib/integrations/company-web-search.test.ts` |
| CNPJ-16, 18, 19 | `src/lib/agents/business-profile.test.ts` |
| CNPJ-17 | `src/lib/business-profile/schema.test.ts`, `src/lib/agents/business-profile.test.ts` |
| CNPJ-22 | `src/app/admin/leads/[leadId]/perfil/page.test.tsx` |

Comandos:

```bash
npx vitest run src/app/diagnostico/page.test.tsx src/lib/service/screen-service.test.ts \
  src/lib/business-profile/schema.test.ts src/lib/integrations/company-web-search.test.ts \
  src/lib/agents/business-profile.test.ts src/lib/service/business-profile-service.test.ts \
  "src/app/admin/leads/[leadId]/perfil/page.test.tsx"
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

Mutantes mínimos que os testes têm de matar (em cópia isolada, nunca `git stash`):

- `page.tsx`: voltar a bloquear CNPJ vazio; remover validação de CNPJ preenchido inválido.
- `screen-service.ts`: voltar a exigir CNPJ para BR; aceitar CNPJ para não-BR.
- `company-web-search.ts`: remover timeout/tratamento de erro; não truncar em 6000; omitir host ou cidade da query.
- `business-profile-service.ts`: chamar busca web com CNPJ ok; não chamar sem CNPJ; persistir `nao_aplicavel` errado.
- `business-profile.ts`: manter condição antiga de `insuficiente` ignorando web; remover `web` do schema de identidade; não neutralizar tags em `<resultados_web>`.
- `admin/.../page.tsx`: não renderizar "Busca web" ou quebrar sem `fontes.web`.

## 3. Smoke local

Pré-requisito: Supabase local rodando; nenhuma migration nova.

1. `npm run dev`; cadastrar lead BR (São Paulo / Votorantim) e concluir `/diagnostico` com frase, site válido e CNPJ vazio.
2. Conferir `select business_description, company_site, cnpj from leads where email = '<email>'` → `cnpj` nulo; `agent_payload->'empresa'->>'cnpj'` nulo.
3. No admin, abrir o perfil do lead; conferir chamada de busca web no log e o bloco "Busca web" em Fontes consultadas; confirmar perfil.
4. Repetir com lead com CNPJ: BrasilAPI consultada e "Busca web" como "Não se aplica (CNPJ consultado)".
