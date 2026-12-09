# Revisão do perfil no admin — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados

| Requirement | Teste |
| --- | --- |
| REV-01 | `src/app/admin/page.test.tsx`, `src/app/admin/leads/[leadId]/page.test.tsx` |
| REV-02..05, 16, 22, 23, 27 | `src/app/admin/leads/[leadId]/perfil/page.test.tsx` |
| REV-06, 07, 11, 26 | `src/app/api/admin/business-profile/**/route.test.ts` |
| REV-08, 09, 15 | `src/components/admin/BusinessProfileEditor.test.tsx` |
| REV-10 | `src/lib/api/business-profile-client.test.ts` |
| REV-12..15, 17..19 | `src/lib/service/business-profile-service.test.ts` |
| REV-20 | `confirm/route.test.ts`, `src/lib/http/dispatch-worker.test.ts` |
| REV-21 | `src/lib/service/admin-service.test.ts`, `reprocess/route.test.ts` |
| REV-24 | `src/app/admin/components.test.tsx` |
| REV-25 | `src/middleware.test.ts`, proxies |
| REV-28, 29, 32 | `perfil/page.test.tsx`, `business-profile-client.test.ts`, `[leadId]/inputs/route.test.ts` |
| REV-30, 31, 33 | `business-profile-service.test.ts`, `lead-repo.test.ts`, `business-profile-repo.test.ts` |

```bash
npx vitest run src/lib/schemas/business-profile-admin.test.ts src/lib/service src/lib/http \
  src/app/api/admin src/app/api/admin-proxy src/middleware.test.ts src/lib/api src/components/admin src/app/admin
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

- `admin-service.ts`: remover a guarda de perfil; aceitar `gerado` como confirmado.
- `business-profile-service.ts`: `editado_por` vindo de parâmetro do corpo; `confirm` sem log; `saveEdits` permitido em `gerando`.
- Rotas: trocar `requireManager` por `true`; devolver `String(err)` no 500.
- `middleware.ts`: inverter a ordem dos prefixos (o genérico capturaria `generate` com limite 60).
- Página: chamar `generate` sempre que abrir (mesmo com perfil existente).

## 3. Smoke manual (local, `npm run dev`)

1. Login no `/admin`; num lead novo concluído, clicar "Gerar relatório" → página de perfil → spinner → perfil.
2. Editar `o_que_vende`, salvar; recarregar a página: edição persiste, nenhuma nova geração (conferir log do servidor).
3. "Confirmar e gerar" → volta ao detalhe; status do relatório `pendente` → `processando`.
4. `curl -X POST /api/admin-proxy/analysis/reprocess` (com cookie do gerente) para um lead sem perfil confirmado → 409.
5. Em "Fila / Log": eventos "Perfil gerado" e "Perfil confirmado".
6. Lead legado: "Gerar sem perfil" → relatório sai pelo caminho legado (`research.identidade.origem` ausente ou `busca`).
6a. Lead legado: informar site e CNPJ no bloco "Site e CNPJ do lead", salvar e "Regerar perfil com os novos dados" → perfil `origem = llm` com fontes `ok`; `leads.company_site`/`cnpj` atualizados e `business_profiles.entradas_editadas_por` = id do gerente.
7. 11 cliques rápidos em "Regerar perfil" (ou `curl` em loop) → 429 no 11º.
