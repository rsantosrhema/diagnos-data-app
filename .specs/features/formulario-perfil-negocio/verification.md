# Campos do negócio no formulário — Verification Report

**Verdict**: PASS (17/17 ACs com teste; 1 lacuna de teste registrada, sem defeito de produção)
**Verifier**: independente (não escreveu o código) · branch `feat/perfil-negocio` @ `419b433` · 2026-12-08

## 1. Gate (mesmo para as 7 specs)

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 (só warnings `no-page-custom-font` pré-existentes) |
| `npm run test` | 127 arquivos passed + 3 skipped (smokes com `describe.skipIf`), **1874 passed, 5 skipped**, 0 failed |
| `npm run build` | exit 0 |

Validadores da skill: `validate_spec.py` 0 erro / 0 warning; `validate_tasks.py` 0 erro (warnings "Tests: none" nas tasks de migration/config); `validate_state.py` 1 erro, só porque `validation.md` continua o plano com veredito placeholder (este arquivo é o relatório).

## 2. AC × teste

| AC | Req | Teste que prova | Resultado |
| --- | --- | --- | --- |
| 1 campos exibidos (frase, site, CNPJ BR) | FORM-01 | `src/app/diagnostico/page.test.tsx:291` | PASS |
| 2 frase < 30 bloqueia | FORM-02 | `page.test.tsx:317`, `schemas/screener.test.ts:161`, `:203` | PASS |
| 3 maxLength 1500 / 1501 → 400 | FORM-03 | `page.test.tsx:300`, `schemas/screener.test.ts:175`, `:221` | PASS |
| 4 site inválido bloqueia | FORM-04 | `page.test.tsx:349`, `schemas/screener.test.ts:249,269` | PASS |
| 5 CNPJ vazio/inválido (BR) bloqueia | FORM-05 | `page.test.tsx:362,376` | PASS |
| 6 não-BR esconde e não envia CNPJ | FORM-06 | `page.test.tsx:397`, `schemas/screener.test.ts:311`, `screen-service.test.ts:697` | PASS |
| 7 máscara, letras aceitas | FORM-07 | `page.test.tsx:386` | PASS |
| 8 restaura rascunho (localStorage) | FORM-08 | `page.test.tsx:453` (+`:431` envio, `:485` rascunho antigo) | PASS |
| 9 schema `.strict()`, sanitiza, exige frase/site | FORM-09 | `schemas/screener.test.ts:189,195,211,236,280,327,340` | PASS |
| 10 CNPJ inválido → 400 `issues.cnpj` | FORM-10 | `schemas/screener.test.ts:306` | PASS |
| 11 BR sem CNPJ → 400 antes de gravar | FORM-11 | `screen-service.test.ts:622,651,807` | PASS |
| 12 não-BR com CNPJ → 400 | FORM-12 | `screen-service.test.ts:666` | PASS |
| 13 grava via `updateBusinessInfo` | FORM-13 | `screen-service.test.ts:723`, `repository/lead-repo.test.ts:248` | PASS |
| 14 `agent_payload.empresa` com os 3 campos | FORM-14 | `screen-service.test.ts:723`, `screener/agent-payload.test.ts:259`, `schemas/agent-payload.test.ts:195,206` | PASS |
| 15 honeypot `website` → ok sem gravar | FORM-15 | `screen-service.test.ts:788` | PASS |
| 16 `updateBusinessInfo` falha → 500, nada criado | FORM-16 | `screen-service.test.ts:760` | PASS |
| 17 normalização site/CNPJ, `<script>`, repetidos | FORM-17 | `validation/cnpj.test.ts`, `validation/site-url.test.ts`, `schemas/screener.test.ts:236,249,259,286` | PASS |

Success criteria (smoke local): lead BR com frase/site/CNPJ concluiu e as colunas ficaram normalizadas; lead AR concluiu sem CNPJ (`cnpj` nulo) — ver `perfil-negocio/evidence/smoke-real.md` (colunas `leads` impressas por caso).

## 3. Sensor de discriminação (mutação local, revertida com `git checkout --`)

| Mutante | Testes rodados | Resultado |
| --- | --- | --- |
| `screen-service.ts`: `if (isBrazil && !cnpj)` → `if (false && ...)` (FORM-11) | `screen-service.test.ts` | **KILLED** — 3 falhas (`:622,:651,:807`) |
| `screen-service.ts`: recusa de CNPJ para não-BR removida (FORM-12) | idem | **KILLED** — 1 falha (`:666`) |
| `schemas/screener.ts`: `min(30)` → `min(29)` (FORM-02) | `schemas/screener.test.ts` | **KILLED** — 2 falhas |
| `cnpj.ts`: remover checagem de repetidos | `src/lib/validation` | **KILLED** — "recusa sequências repetidas" |
| `cnpj.ts`: `charCodeAt(0) - 48` → `- 55` | idem | **KILLED** — 2 falhas |
| `cnpj.ts`: `rest < 2 ? 0 : 11 - rest` → `11 - rest` | idem | **SURVIVED** (19 passed) |

**Lacuna de teste (não é bug de produção)**: nenhum CNPJ de fixture tem resto 0 ou 1 no módulo 11, então o ramo `rest < 2 ? 0` não é exercitado. Um CNPJ válido que o prova: `10.000.000/0003-07` (1º DV com resto 0, 2º DV 7). Sugestão: acrescentar esse caso em `cnpj.test.ts`. Severidade: baixa (a fórmula de produção está correta; verificado à mão).

## 4. Roteiro do `validation.md`

- §1 comandos por arquivo: cobertos pelo `npm run test` completo (verde).
- §3 smoke: migration 0022 já aplicada; idempotência e demais checagens em `perfil-negocio/verification.md` §Migration. Leads de smoke criados via `/api/public-proxy/*` (BR com os 3 campos, AR sem CNPJ) concluíram com `201`.
- Não verificado: aplicar 0022 em banco vazio (proibido `db reset`); validado em transação com rollback sobre o banco local.
