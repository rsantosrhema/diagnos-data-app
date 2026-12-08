# Campos do negócio no formulário — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados (por AC)

| Requirement | Teste |
| --- | --- |
| FORM-01, 02, 04, 05, 06, 07, 08 | `src/app/diagnostico/page.test.tsx` |
| FORM-03 | `page.test.tsx` (`maxLength`) + `src/lib/schemas/screener.test.ts` (1501 → erro) |
| FORM-09, 10 | `src/lib/schemas/screener.test.ts` |
| FORM-11..16 | `src/lib/service/screen-service.test.ts` |
| FORM-13 | `src/lib/repository/lead-repo.test.ts` |
| FORM-14 | `src/lib/screener/agent-payload.test.ts`, `src/lib/schemas/agent-payload.test.ts` |
| FORM-17 | `src/lib/validation/cnpj.test.ts`, `src/lib/validation/site-url.test.ts` |

Comandos:

```bash
npx vitest run src/lib/validation src/lib/schemas/screener.test.ts src/lib/service/screen-service.test.ts \
  src/lib/repository/lead-repo.test.ts src/lib/screener src/lib/schemas/agent-payload.test.ts src/app/diagnostico
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

Mutantes mínimos que os testes têm de matar (em cópia isolada, nunca `git stash`):

- `cnpj.ts`: trocar `r < 2 ? 0 : 11 - r` por `11 - r`; remover a checagem de repetidos; trocar `- 48` por `- 55`.
- `site-url.ts`: aceitar host sem ponto; `> 300` → `> 301`.
- `screener.ts`: `min(30)` → `min(29)`.
- `screen-service.ts`: remover a regra do CNPJ para BR; inverter a ordem `updateBusinessInfo`/`createAssessmentResponse`; gravar `cnpj` para lead AR.

## 3. Smoke local

Pré-requisito: migration `0022_perfil_negocio.sql` aplicada no Supabase local (`psql "$LOCAL_DB_URL" -f supabase/migrations/0022_perfil_negocio.sql`, duas vezes seguidas sem erro).

1. `npm run dev`; na landing, cadastrar lead BR (São Paulo / Votorantim).
2. No `/diagnostico`, tentar avançar com frase curta, site `localhost` e CNPJ errado: três mensagens.
3. Preencher frase de 60+ caracteres, `www.exemplo.com.br`, `11.222.333/0001-81`; concluir.
4. Conferir: `select business_description, company_site, cnpj from leads where email = '<email>'` → `https://www.exemplo.com.br`, `11222333000181`; `select agent_payload->'empresa' from assessment_responses ...` com os três campos.
5. Repetir com lead AR: campo CNPJ ausente; `cnpj` nulo no banco.
