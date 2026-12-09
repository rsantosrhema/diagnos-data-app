# Perfil do negócio — Verification Report

**Verdict**: PASS COM RESSALVAS — 31/31 requisitos com teste automatizado; **1 defeito de integração real encontrado no smoke (BrasilAPI recusa o `fetch` sem User-Agent → CNPJ sempre `indisponivel`)** e 1 lacuna de teste (limite de 60000 ms).
**Verifier**: independente · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

Gate: typecheck exit 0 · lint exit 0 · test **1874 passed / 5 skipped / 0 failed** · build exit 0 (detalhes em `formulario-perfil-negocio/verification.md` §1).

## 1. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 BrasilAPI URL exata, 6000 ms | PERF-01 | `integrations/brasilapi.test.ts:44,278` | PASS |
| 2 só campos do schema, descarta `qsa` | PERF-02 | `brasilapi.test.ts:68` | PASS |
| 3 404 → `nao_encontrado` | PERF-03 | `brasilapi.test.ts:222` | PASS |
| 4 400 → `invalido` | PERF-04 | `brasilapi.test.ts:230` | PASS |
| 5 outro status / timeout / JSON fora do schema → `indisponivel` | PERF-05 | `brasilapi.test.ts:203,211,236,244,278` | PASS |
| 6 não-BR → `nao_aplicavel` sem chamar | PERF-06 | `service/business-profile-service.test.ts:332` | PASS |
| 7 `getContents` com opções exatas, 15000 ms | PERF-07 | `integrations/site-content.test.ts:18,107` | PASS |
| 8 falha → `indisponivel`; vazio → `vazio` | PERF-08 | `site-content.test.ts:81,89,99,107` | PASS |
| 9 persiste só url/título(≤200)/caracteres | PERF-09 | `site-content.test.ts:141,152` | PASS |
| 10 uma geração, `getStageLlmModel("profile")`, 2 tentativas | PERF-10 | `agents/business-profile.test.ts:240,257,272`; modelo: `api/admin/business-profile/generate/route.test.ts` | PASS |
| 11 prompt com 3 tags sanitizadas + regra | PERF-11 | `business-profile.test.ts:123,142,154,167,188` | PASS |
| 12 saída validada por `businessProfileLlmOutputSchema` | PERF-12 | `business-profile.test.ts:199,288`; `business-profile/schema.test.ts` | PASS |
| 13 sem fonte `ok` → `insuficiente`, conf ≤ 0,3 | PERF-13 | `business-profile.test.ts:314,392` | PASS |
| 14 `confirmada` com < 2 fontes → `provavel` | PERF-14 | `business-profile.test.ts:325` | PASS |
| 15 UF divergente: alerta exato + teto | PERF-15 | `business-profile.test.ts:335,402` | PASS |
| 16 município divergente (sem acento/caixa) | PERF-16 | `business-profile.test.ts:349,413` | PASS |
| 17 situação ≠ ATIVA → alerta | PERF-17 | `business-profile.test.ts:365` | PASS |
| 18a CNPJ alfanumérico + status ≠ 200 → `indisponivel` | PERF-29 | `brasilapi.test.ts:256` | PASS |
| 18 falha do LLM → `falha` + log `perfil_falha` | PERF-18 | `service/business-profile-service.test.ts:378,400` | PASS |
| 19 perfil existente sem `regenerate` não chama fontes | PERF-19 | `business-profile-service.test.ts:244,258,451` | PASS |
| 20 geração em andamento → 409 | PERF-20 | `business-profile-service.test.ts:270` (mock) + RPC real em §3 | PASS |
| 21 sucesso grava perfil/identidade/fontes/modelo + log `perfil` | PERF-21 | `business-profile-service.test.ts:354,442`; smoke real (log `perfil` com duração) | PASS |
| 22 lead sem entradas → `legado`, sem chamadas | PERF-22 | `business-profile-service.test.ts:302` | PASS |
| 23 sem lead/diagnóstico → 404 | PERF-23 | `business-profile-service.test.ts:282,292` | PASS |
| 23a colunas do lead com fallback no payload | PERF-30 | `business-profile-service.test.ts:463,480` | PASS |
| 24 orçamento de 60000 ms | PERF-24 | `business-profile-service.test.ts:420` | PASS (lacuna: ver §2) |
| 25 worker anexa `perfil_negocio` | PERF-25 | `analysis-worker/route.test.ts:585` | PASS |
| 26 `perfil_editado ?? perfil_gerado` congelado | PERF-26 | `business-profile/agent-input.test.ts:83,95` | PASS |
| 27 sem perfil/não confirmado/`sem_perfil`/inválido → legado + log | PERF-27 | `agent-input.test.ts:103,107,111,118`; `route.test.ts:609-648` | PASS |
| Edges (CNAE 0/vazio, fantasia vazia, 30 CNAEs, injeção, 9 itens, concorrência) | PERF-28 | `brasilapi.test.ts:98,106,126`; `business-profile.test.ts:154,200`; concorrência: mock `:270` + RPC real §3 | PASS |
| Migration `leads_status_check` | PERF-31 | psql em transação com rollback (§3) | PASS |

## 2. Sensor de discriminação

| Mutante | Resultado |
| --- | --- |
| `brasilapi.ts`: devolve `qsa` junto dos dados (PERF-02) | **KILLED** — `mapeia o payload e descarta sócios e chaves desconhecidas` |
| `brasilapi.ts`: 400 deixa de virar `invalido` (PERF-04) | **KILLED** — `400 vira invalido` |
| `business-profile.ts`: remove regra de ≥ 2 fontes (PERF-14) | **KILLED** — 2 falhas (`(b)`, `aplica as regras…`) |
| `business-profile.ts`: teto 0,3 → 0,4 (PERF-13) | **KILLED** — `(a) sem site e sem CNPJ…` |
| `business-profile/agent-input.ts`: anexa perfil com `sem_perfil = true` (PERF-27) | **KILLED** — 2 falhas (unit + rota do worker) |
| `business-profile-service.ts`: `PROFILE_BUDGET_MS` 60000 → 60001 (PERF-24) | **SURVIVED** (39 passed) |

**Lacuna**: o teste `aborta a geração no orçamento de 60000 ms, não em 59999` não distingue 60000 de 60001. Severidade baixa (teto não verificado com precisão de 1 ms).

## 3. Migration (psql, banco local, `begin; … rollback;` — nada persistido)

Aplicar `0022_perfil_negocio.sql` + reaplicar 2× dentro da mesma transação: sem erro (idempotente). `business_profile_begin_generation` → `primeira=true segunda=false`. Insert de `analysis_job_logs.step='arsenal_failed'` aceito. `update leads set status='analise_pendente'` aceito; `status='xyz'` → `violates check constraint "leads_status_check"`. `select distinct status from leads` → só `concluido`. Não testado: aplicação em banco vazio (proibido `db reset`).

## 4. Smoke real (resumo; detalhes em `evidence/smoke-real.md`)

Ver `evidence/smoke-real.md`. Critérios da spec:

- **Sem `qsa`/sócio em `business_profiles`, logs e prompts**: verificado por grep no smoke (resultado no arquivo de evidência).
- **Perfil < 30 s, teto 60 s**: gerações reais levaram 6–12 s.
- **`fontes.cnpj.status = ok`**: **NÃO atingido no smoke padrão** — ver Bug B1.

## 5. Bugs

### B1 (alta) — BrasilAPI responde 403 ao `fetch` sem `User-Agent`; todo CNPJ vira `indisponivel`
- **Onde**: `src/lib/integrations/brasilapi.ts` (headers só `accept: application/json`).
- **Reprodução**: `node -e 'fetch("https://brasilapi.com.br/api/cnpj/v1/16961448000101",{headers:{accept:"application/json"}}).then(r=>console.log(r.status))'` → `403` (antes, na mesma máquina, `429`); com `user-agent: curl/8.4.0` → `200`; `curl` → `200`. Nos 2 leads BR do smoke (A e B) o log foi `cnpj indisponivel`; com `User-Agent` injetado só no processo do smoke, o reteste deu `cnpj ok`.
- **Efeito**: a BrasilAPI nunca contribui; identidade de leads BR depende só de site + frase; os alertas de UF/município/situação (PERF-15..17) nunca disparam em produção real; critério "`fontes.cnpj.status = ok`" falha. Os testes passam porque mockam `fetch`.
- **Correção sugerida**: enviar `User-Agent` identificável nas chamadas (ex.: `diagnos-data-app/1.0`); acrescentar teste que o header existe.
- Reexecução com um User-Agent injetado só no processo do smoke (sem tocar o repositório): A → `confirmada` 0,88, `cnpj = ok`, `site = ok`; B → `divergente` 0,2 com os alertas exatos de UF e município (PERF-15/16 funcionam quando a BrasilAPI responde).

### Outros achados do smoke que tocam esta spec (detalhes em `evidence/smoke-real.md`)
- **B4 (média, produto)**: com identidade `insuficiente`/`divergente` o perfil que o gerente confirmou é descartado pelo pesquisador (caso Grupo Silva: pesquisa volta a "serviços Votorantim", sem concorrentes).
- Perfil gerado nos 4 casos reais: 6–14 s; `modelo_negocio` correto em todos (`servicos_b2b` para A, B e C2; nunca `software_saas`; para B o critério da spec previa `holding_grupo`/`distribuicao_atacado`/`varejo_fisico` e o LLM escolheu `servicos_b2b`, coerente com a frase "representação comercial e assessoria de vendas" mas fora da lista do `validation.md` §4.2).
- Não exercitado no smoke: lead legado, derrubar a BrasilAPI por hosts, CNPJ alfanumérico real, `perfil não anexado` (zero ocorrências nos logs dos casos reais).
