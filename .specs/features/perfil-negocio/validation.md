# Perfil do negócio — Validation Plan

**Verdict**: PENDING (plano; o Verifier substitui este arquivo pelo relatório PASS/FAIL depois da execução)

## 1. Testes automatizados

| Requirement | Teste |
| --- | --- |
| PERF-01..06, 28 | `src/lib/integrations/brasilapi.test.ts`, `business-profile-service.test.ts` (AR) |
| PERF-07..09 | `src/lib/integrations/site-content.test.ts` |
| PERF-10..18 | `src/lib/agents/business-profile.test.ts` |
| PERF-19..24 | `src/lib/service/business-profile-service.test.ts` |
| PERF-25..27 | `src/lib/business-profile/agent-input.test.ts`, `src/app/api/analysis-worker/route.test.ts` |
| Contrato | `src/lib/business-profile/schema.test.ts`, `src/lib/schemas/agent-payload.test.ts`, `src/lib/agents/types.test.ts`, `src/lib/repository/*.test.ts`, `src/lib/dto/business-profile.test.ts` |

```bash
npx vitest run src/lib/business-profile src/lib/integrations src/lib/agents/business-profile.test.ts \
  src/lib/repository/business-profile-repo.test.ts src/lib/dto src/lib/service/business-profile-service.test.ts \
  src/app/api/analysis-worker
npm run typecheck && npm run lint && npm run test && npm run build
```

## 2. Sensor de discriminação (Verifier)

- `brasilapi.ts`: trocar o schema bruto por `.passthrough()` (o teste do `qsa` tem de falhar); mapear 400 → `indisponivel`; `slice(0, 20)` → `slice(0, 21)`.
- `site-content.ts`: `8000` → `8001`; remover `subpages`.
- `business-profile.ts` (`applyIdentityRules`): remover a regra de ≥ 2 fontes; `0.3` → `0.4`; teto `provavel` aplicado também a `divergente`.
- `business-profile-service.ts`: não checar perfil existente (chamaria o LLM de novo); `PROFILE_BUDGET_MS` 60000 → 60001; engolir falha do agente como sucesso.
- `agent-input.ts`: anexar perfil com `sem_perfil = true`.

## 3. Migration

```bash
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0022_perfil_negocio.sql
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0022_perfil_negocio.sql   # 2ª vez: sem erro
psql "$LOCAL_DB_URL" -c "select public.business_profile_begin_generation('<lead_id>'), public.business_profile_begin_generation('<lead_id>');"  # t, f
psql "$LOCAL_DB_URL" -c "insert into analysis_job_logs(lead_id, step) values ('<lead_id>','arsenal_failed');"  # step antigo continua aceito
psql "$LOCAL_DB_URL" -c "select distinct status from leads;"   # antes de aplicar: só valores da lista nova
psql "$LOCAL_DB_URL" -c "update leads set status='analise_pendente' where id='<lead_id>';"   # passa (PERF-31)
psql "$LOCAL_DB_URL" -c "update leads set status='xyz' where id='<lead_id>';"   # falha com leads_status_check
```

## 4. Smoke real (dev local, `npm run dev`, Supabase local; receita em memória "Local smoke recipe")

1. Lead BR real do caso "Grupo Silva" (frase do dono, site e CNPJ verdadeiros) concluído no `/diagnostico`.
2. No `/admin`, "Gerar relatório" → perfil em < 60 s. Conferir: `modelo_negocio` ∈ {`holding_grupo`, `distribuicao_atacado`, `varejo_fisico`}; identidade `confirmada` ou `provavel`; `fontes.cnpj.status = ok`, `fontes.site.status = ok`.
3. `select fontes::text from business_profiles where lead_id = '<id>'` não contém `qsa` nem nomes de sócios; o mesmo nos logs do console.
4. Derrubar a rede para a BrasilAPI (hosts) → perfil gerado com `cnpj.status = indisponivel`.
5. Lead AR → `cnpj.status = nao_aplicavel`.
5a. Lead BR com CNPJ alfanumérico válido (ex.: `12.ABC.345/01DE-35`) → se a BrasilAPI recusar, `cnpj.status = indisponivel` e o perfil sai com site + frase.
6. Lead legado (anterior à feature) → perfil `origem = legado` sem chamadas externas (conferir no log do servidor).
7. Confirmar e gerar (spec `admin-revisao-perfil`) → no log do worker não aparece `perfil não anexado`; `market_insights.research.identidade.origem = "perfil"`.
