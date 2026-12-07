# Execução F2 — deep-research

Branch: `rsantosrhema/feat-deep-research` (base `origin/dev` @ `7b26653`, sem push)
Data: 2026-12-07

## Tasks e commits

| Task | Commit | Arquivos principais |
| --- | --- | --- |
| T1 | `f72dc7d` | `src/lib/agents/email-domain.ts` (+ teste) |
| T2 | `fba986f` | `docs/agents/skills/deep-research.md` |
| T3 | `e4cea7a` | `src/lib/agents/research-skill.ts` (+ teste) |
| T4 | `df6ffa3` | `src/lib/agents/types.ts` (+ teste) |
| T5 | `72d285e` | `src/lib/agents/research-budget.ts` (+ teste) |
| T6 | `d2a6fa4` | `src/lib/agents/research-locale.ts` (stub F1) (+ teste) |
| T7 | `b18141c` | `src/lib/screener/agent-payload.ts` (+ teste) |
| T8 | `bf133d5` | `src/lib/schemas/agent-payload.ts` (+ teste) |
| T9 | `2c77aa2` | `src/lib/agents/identity.ts` (+ teste, 15 casos) |
| T10 | `66e96b8` | `src/lib/agents/citations.ts` (+ teste) |
| T11 | `2e78991` | `src/lib/agents/research-prompts.ts` (+ teste) |
| T12 | `2e72a99` | `src/lib/agents/analyst.ts` (+ teste, prompt legado em snapshot) |
| T13 | `4709f70` | `src/lib/service/screen-service.ts` (+ teste) |
| T14 | `193d42e` | `src/lib/agents/research-planner.ts` (+ teste) |
| T15 | `3d1f944` | `src/lib/agents/researcher.ts` (fase A, concorrentes sem viés) |
| T16 | `97fe566` | `src/lib/agents/researcher.ts` (fases B–F, orçamento, citações, log) |
| — | `fbef75c` | fix de conformidade: query/evidência limitadas ao tamanho exato do contrato |
| T17 | `f0a75c2` | `src/app/api/analysis-worker/route.ts` (+ teste) |
| T18 | `23d9f33` | `docs/data-model.md` |
| T19 | `a6583d3` | `AGENTS.md` §4.4 |

Nenhuma task pulada. Nenhuma migration criada ou aplicada. Nada foi feito push.

## Gate final

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | 0 erros, 3 warnings pré-existentes de fonte em `layout.tsx` |
| `npm run test` | 892 passed, 1 skipped (baseline 768 + 1 → +124 testes) |
| `npm run build` | ✓ Compiled successfully |

## Sensor de discriminação (amostra, worktree revertida após cada mutante)

- M1 (limiar de confirmada 0.75 → 0.65): 2 testes de `identity.test.ts` falham.
- M4 (reintroduzir "análise de dados"/"data analytics" na query de concorrentes): 6 testes de `researcher.test.ts` falham.
- M7 (`filterCitations` sem filtrar contra as URLs vistas): 3 testes (`citations`, `researcher` DR-12) falham.

## Decisões e pontos de atenção para a mescla

- `research-locale.ts` foi criado como stub (F1 ainda não está em `dev`); na mescla vale a versão da F1.
- `run(payload, options?: { feedback?: unknown })` segue o contrato da F3; `aprofundamento.feedback_aplicado` reflete o feedback recebido.
- `aprofundamento.encerramento` vale `orcamento_esgotado` quando havia novas buscas pedidas pelo LLM mas o orçamento de Exa acabou.
- Sem `llm` injetado o pesquisador devolve só `identidade` + 4 seções (sem `aprofundamento`), como no design.
- `docs/agents/skills/deep-research.md` tem `<!-- versao: 1 -->` → `metodologia = "deep-research@1"`; fallback embutido quando o arquivo não existir no runtime.

## Dúvidas abertas

- O smoke local (S1–S9 do validation.md) não foi executado: exige Supabase local + chaves reais de Exa/LLM e alteraria dados; fica para a verificação manual do owner antes da promoção.
- A cópia de `docs/agents` na imagem Docker (risco do design, `metodologia = "fallback"` em produção) continua como follow-up, a confirmar no smoke S6.

## Rodada de correções (validação, iteração 1 — commit c52c3e5)

| Item | Commit | O que mudou |
| --- | --- | --- |
| B1 | `e8bad49` | `seenUrls` só com URLs das seções; candidatos de identidade entram apenas quando `status !== "nao_encontrada"`; `sources` não inclui `identidade.fontes` em `nao_encontrada`. Testes: URL da homônima fora de `sources` e do filtro de citações; candidato confirmado continua entrando. |
| B2 | `230e008` | Testes prendem `numResults: 5` e `contents.text.maxCharacters: 2500` nas buscas do plano e da rodada 2 (mata M21/M22). |
| B3 | `96ddf77` | `applyLlmVerdict(provavel, "sim")` continua `provavel` (mata M2). |
| Docker | `1c5df9f` | `experimental.outputFileTracingIncludes` para `/api/analysis-worker` inclui `./docs/agents/**/*`; validado com `NEXT_OUTPUT=standalone npm run build` (6 arquivos `.md` em `.next/standalone/docs/agents`). |
| I1 | `1f82272` | `exa.search` envolvido em `withDeadline`; estouro vira `{ ok: false, error: "tempo esgotado" }`. |
| I2 | `182a270` | Consultas do LLM que carregam o nome da empresa são descartadas quando `identidade.status = "nao_encontrada"`. |
| I3 | `c7fba2d` | Testes de `feedback_aplicado` nos caminhos `falha_llm` (planner e lacunas) e `tempo_esgotado`. |
| I4 | `8645aac` | Teste prende `userLocation` do locale em todas as buscas. |
| I5 | `3b681f6` | `researchPlanSchema.perguntas` exige mínimo 3 (máximo segue fatiado em 5 pela sanitização). |
| I6 | `0223c23` | Skill de deep-research: peso do domínio exige só o nome completo, alinhado ao AC6. |
| I7 | `2dba20a` | `Promise.all` sem `competitorsSettled`/`void`; aspas removidas da query antes de envolver o nome. |
| — | (este commit) | `execution-report.md` versionado. |

### Gate da rodada de correções

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, 0 erros (3 warnings pré-existentes em `layout.tsx`) |
| `npm run test` | 902 passed, 1 skipped (+10 sobre a rodada anterior) |
| `npm run build` | exit 0 |
| `NEXT_OUTPUT=standalone npm run build` | exit 0, `.next/standalone/docs/agents` com 6 `.md` |

Mutantes do relatório reexecutados: M2, M20a-c, M21, M22, M26 e o cenário do B1 morrem com os testes novos.

Observação: o commit `230e008` (B2) contém um ajuste de tipagem no teste que só foi corrigido no commit `1f82272` (I1); o HEAD é o estado verde usado no gate.
