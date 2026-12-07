# Validation Plan — `agente-juiz`

**Result**: PENDENTE (plano de validação escrito no planejamento; o Verifier reescreve este arquivo com o veredito e evidências `arquivo:linha` depois do Execute)

**Spec**: `.specs/features/agente-juiz/spec.md` · **Design**: `design.md` · **Tasks**: `tasks.md`

O Verifier é independente de quem implementou (author ≠ verifier). Evidência ou zero: cada linha da matriz só vale com o teste citado por `arquivo:linha` e passando.

---

## 1. Gates obrigatórios

| Comando | Quando | Critério |
| --- | --- | --- |
| `npm run typecheck` | ao fim de cada fase | exit 0 |
| `npm run test` | ao fim de cada fase | exit 0; contagem ≥ baseline medido antes de T1 + testes novos; nenhum `skip` novo |
| `npm run lint` | ao fim de cada fase | 0 erros (warnings antigos de fonte aceitos) |
| `npm run build` | fim da Phase 3 e da Phase 5 | exit 0 |
| `python3 .claude/skills/tlc-spec-driven/scripts/validate_tasks.py .specs/features/agente-juiz/tasks.md` | antes do Execute e após editar `tasks.md` | 0 erros |
| `python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py agente-juiz` | depois que o Verifier escrever o veredito | exit 0 |

---

## 2. Matriz requisito → teste

O Verifier confere, para cada linha, que a asserção verifica o valor definido no spec (não só que a função foi chamada).

| Req | O que provar | Teste esperado | Valor que a asserção tem de checar |
| --- | --- | --- | --- |
| JUIZ-01 | Juiz roda antes do analista | `orchestrator.test.ts` (ordem de eventos); `analysis-service.test.ts` (ordem de `logEvent`) | `judge` antes de `analyst` |
| JUIZ-02 | 6 critérios, nota 0-5 | `types.test.ts` (rejeições), `judge-rubric.test.ts` | 5 critérios e critério repetido rejeitados; `nota: 6` e `2.5` rejeitados |
| JUIZ-03 | Fórmula do score | `judge-rubric.test.ts` | 100 / 80 / 60 / 90 / 72 nos exemplos do design |
| JUIZ-04 | Limiar 70 + eliminatórios | `judge-rubric.test.ts`, `judge.test.ts` | todas 3 → reprovado; `identidade_empresa` = 2 com score 90 → reprovado; `veredito_sugerido` ignorado |
| JUIZ-05 | Schema inválido → re-prompt → falha | `judge.test.ts` | texto sem JSON 2× → `JudgeError` |
| JUIZ-06 | Dados delimitados e sanitizados | `judge.test.ts` | prompt contém `<dados_empresa>`, `<evidencias_web>`; `‮` removido; regra de ignorar instruções no system |
| JUIZ-07 | Skill + fallback | `judge-skill.test.ts`, `judge.test.ts` | arquivo ausente → `renderRubricText()`; texto da skill no prompt |
| JUIZ-08 | Sincronia doc ↔ código | `judge-skill.test.ts` | `readSkillVersion(doc) === JUDGE_RUBRIC_VERSION`; 6 seções `## <id>`; pesos iguais |
| JUIZ-09 | Refação com feedback | `orchestrator.test.ts` | 2ª chamada `(payload, { feedback })` com `feedback.tentativa === 2` |
| JUIZ-10 | Forma do feedback | `types.test.ts`, `research-feedback.test.ts` | passa em `researchFeedbackSchema.parse`; `tentativa: 1` rejeitada |
| JUIZ-11 | Sanitização do feedback | `research-feedback.test.ts` | URL fora de `sources` removida; query com `\n` vira 1 linha ≤ 200; `key` duplicada → primeira |
| JUIZ-12 | 1ª tentativa sem `options` | `orchestrator.test.ts`, `analysis-service.test.ts` | `toHaveBeenNthCalledWith(1, payload)` com 1 argumento só |
| JUIZ-13 | Query sugerida substitui a da seção | `researcher.feedback.test.ts` | `exa.search` da seção `concorrentes` recebe a query sugerida; as outras 3 inalteradas |
| JUIZ-14 | Fontes descartadas | `researcher.feedback.test.ts` | URL ausente em `sections[].results` e em `sources` |
| JUIZ-15 | Aprovado encerra | `orchestrator.test.ts` | 1 pesquisa; `status = "aprovado"` |
| JUIZ-16 | Teto de tentativas | `orchestrator.test.ts` | `maxRetries = 2` → exatamente 3 pesquisas e 3 julgamentos |
| JUIZ-17 | Esgotou → melhor tentativa | `orchestrator.test.ts` | scores 50/65/60 → tentativa 2; empate → a mais recente; `baixa_confianca` |
| JUIZ-18 | Falha/timeout do juiz | `orchestrator.test.ts`, `judge.test.ts` | `nao_avaliado` com 0 julgamentos; `baixa_confianca` com ≥ 1; `AbortError` → `JudgeError` |
| JUIZ-19 | Pesquisador falha na refação | `orchestrator.test.ts` | resultado = 1ª pesquisa; `baixa_confianca` |
| JUIZ-20 | Pesquisador falha na 1ª | `orchestrator.test.ts`, `analysis-service.test.ts` (teste atual "llm down") | rejeita com o mesmo erro; fluxo de retry atual preservado |
| JUIZ-21 | Kill switch | `route.test.ts`, `orchestrator.test.ts` | `LLM_JUDGE_ENABLED=false` → `orchestrator.judge` indefinido; 1 pesquisa, `nao_avaliado` |
| JUIZ-22 | `maxRetries = 0` | `orchestrator.test.ts` | 1 pesquisa, `baixa_confianca` |
| JUIZ-23 | Env lida pelo Zod | `env.test.ts`, `llm.test.ts` | defaults `high`/2/`true`; modelo do juiz cai em `LLM_MODEL` |
| JUIZ-24 | Env inválida falha | `env.test.ts` | `"max"`, `"4"`, `"-1"`, `"yes"` lançam |
| JUIZ-25 | Modelo e esforço chegam ao LLM | `llm-json.test.ts`, `judge.test.ts` | `generate` recebe `reasoning: "xhigh"` e `abortSignal`; sem opção, chaves ausentes |
| JUIZ-26 | `.env.example` | revisão (§3) | 4 variáveis, sem `NEXT_PUBLIC_` |
| JUIZ-27 | Log `researcher` por tentativa | `analysis-service.test.ts` | mensagem `tentativa 1`, `tentativa 2` |
| JUIZ-28 | Log `judge` | `analysis-service.test.ts` | mensagem começa com `tentativa 1: reprovado, score` |
| JUIZ-29 | Log de erro do juiz | `analysis-service.test.ts` | mensagem começa com `erro:`; relatório enviado; `ack` com `analisado` |
| JUIZ-30 | Log `research_retry` | `analysis-service.test.ts`, `market-insights-repo.test.ts` | step `research_retry` presente entre os dois `researcher` |
| JUIZ-31 | Persistência do veredito | `analysis-service.test.ts`, `market-insights-repo.test.ts`, `orchestrator.test.ts` | `upsert` com `research_review` que passa em `researchReviewSchema.parse`; sem `researchReview` a chave não é enviada |
| JUIZ-32 | Painel | `components.test.tsx` + smoke §4 | rótulos exatos; `isLogInfoStep` |
| JUIZ-33 | Alerta ao analista | `analyst.test.ts`, `analysis-service.test.ts` | bloco `<alerta_qualidade_pesquisa>` com os problemas |
| JUIZ-34 | Sem alerta fora de baixa confiança | `analyst.test.ts` | prompt idêntico (string) ao atual |
| JUIZ-35 | País/idioma no juiz | `judge.test.ts` (T23) | "Canadá" e "inglês" no prompt |
| JUIZ-36 | Default Brasil | `judge.test.ts` | "Brasil" no prompt sem país |

---

## 3. Discrimination sensor (mutantes que os testes têm de matar)

Injetar em cópia isolada (worktree temporária ou cópia de arquivo, nunca `git stash`), rodar `npm run test`, confirmar falha, descartar e conferir `git status --porcelain` igual ao baseline.

| # | Mutante | Arquivo | Teste que deve falhar |
| --- | --- | --- | --- |
| M1 | Limiar `>= 70` → `>= 60` | `judge-rubric.ts` | todas 3 → reprovado |
| M2 | Remover a checagem de eliminatórios | `judge-rubric.ts` | caso "Grupo Silva" (score 90, gate) |
| M3 | Usar `output.veredito_sugerido` como decisão | `judge.ts` | notas 2 com `veredito_sugerido: "aprovado"` |
| M4 | Loop `<=` em vez de `<` no teto (uma tentativa extra) | `orchestrator.ts` | exatamente 3 pesquisas com `maxRetries = 2` |
| M5 | Esgotou → devolve a última em vez da melhor | `orchestrator.ts` | scores 50/65/60 → tentativa 2 |
| M6 | Erro do juiz relançado em vez de tratado | `orchestrator.ts` | `nao_avaliado` com juiz lançando |
| M7 | Não filtrar `descartar_fontes` por `research.sources` | `research-feedback.ts` | URL estranha removida |
| M8 | Não repassar `reasoning` | `llm-json.ts` | `generate` recebe `reasoning` |
| M9 | Passar `{}` como 2º argumento na 1ª tentativa | `orchestrator.ts` | chamada com 1 argumento só |
| M10 | `upsert` sem `researchReview` | `analysis-service.ts` | `research_review` no upsert |

Mutante sobrevivente vira task de correção (teste novo), com no máximo 3 ciclos de correção antes de escalar.

---

## 4. Checks de code review

- [ ] AGENTS.md §7: named exports, `import type`, sem `any`, sem comentário que não explique "porquê".
- [ ] `src/lib/agents/judge.ts`, `judge-skill.ts`, `research-feedback.ts` não importam nada de cliente; o worker continua com `getEnv()` lazy (nada lê env no import).
- [ ] Nenhum `process.env` novo fora de `src/lib/env.ts`.
- [ ] Todo texto vindo do lead, da web ou do LLM do juiz que entra em prompt ou query passa por `sanitizeUntrusted` (OWASP LLM01). Feedback com uma linha e tamanho limitado.
- [ ] Decisão de aprovação só em `computeJudgeDecision`; nenhum `if (output.veredito_sugerido ...)` decide o fluxo.
- [ ] Schemas novos `.strict()`; tipos inferidos com `z.infer`; `JudgeAssessment` é a única interface manual (combina tipos inferidos).
- [ ] Nenhum campo existente de `MarketResearch`, `MarketAnalysis`, `InsightsBrief` renomeado ou removido (costura nº 4).
- [ ] `researcher.run(payload, options?)` exatamente com essa assinatura (costura nº 3); `ResearchFeedback` exportado de `src/lib/agents/types.ts`.
- [ ] Mensagens de log sem stack trace; erro do juiz cortado em 200 caracteres.
- [ ] Migration re-executável e partindo da lista de steps mais recente; nenhuma migration aplicada em produção.
- [ ] `docs/agents/skills/juiz-mercado.md` cita só DAMA-DMBOK2 como modelo de maturidade (AGENTS.md §5).
- [ ] `.env.example` documenta as 4 variáveis; nenhuma com `NEXT_PUBLIC_`.
- [ ] Testes antigos sem asserções alteradas: `git diff origin/dev -- '*.test.ts' | grep '^-.*expect'` vazio, salvo ajuste literal de `select` em `market-insights-repo.test.ts`.
- [ ] Pior caso de tempo coerente com D10 (timeout de 120 s por julgamento, `attempts: 2` no JSON).

---

## 5. Roteiro de smoke local

Pré-requisitos: Supabase local em Docker com as migrations até `0020_agent_judge.sql`; `.env.local` apontando para o Supabase local (nunca prod), `LLM_*` e `EXA_API_KEY` válidos; `npm run dev`.

1. **Migration**: `select pg_get_constraintdef(oid) from pg_constraint where conname = 'analysis_job_logs_step_check';` contém `judge` e `research_retry`; `\d market_insights` mostra `research_review jsonb`.
2. **Caminho feliz**: cadastrar lead real (empresa conhecida, ex.: "Magazine Luiza", Varejo, Franca/SP), responder o screener, em `/admin` clicar "Gerar relatório". Esperado no painel Fila: `Pesquisa de mercado (Exa)` → `Avaliação da pesquisa (juiz)` com "tentativa 1: aprovado, score ≥ 70/100" → Análise → Insights → PDF → E-mail. `select research_review->>'status', research_review->>'score' from market_insights where lead_id = '<id>';` → `aprovado`.
3. **Caso "Grupo Silva"**: lead "Grupo Silva", segmento Indústria, cidade pequena, e-mail com domínio de empresa de tecnologia. Esperado: ao menos um `judge` reprovado com eliminatório `identidade_empresa`, um `research_retry`, e `research_review.historico` com mais de uma entrada. Se terminar em `baixa_confianca`, o PDF sai e o campo `analysis` não cita concorrentes de empresa homônima.
4. **Kill switch**: `LLM_JUDGE_ENABLED=false`, reiniciar, gerar relatório. Esperado: nenhum step `judge`; `research_review.status = nao_avaliado`.
5. **Juiz quebrado**: `LLM_JUDGE_MODEL=modelo-inexistente`, gerar relatório. Esperado: step `judge` com mensagem `erro: ...`, relatório e e-mail enviados, `research_review.status = nao_avaliado`.
6. **Esforço**: `LLM_JUDGE_REASONING_EFFORT=xhigh`. Se o provedor rejeitar, o passo 5 se repete (erro tratado); registrar no PR qual valor o provedor aceita.
7. **Tempo**: no passo 3, `select sum(duration_ms) from analysis_job_logs where lead_id = '<id>' and created_at > now() - interval '15 minutes';` abaixo de 600 000.
8. **Dev**: depois do merge em `dev`, aplicar a migration no Supabase dev, conferir o deploy no Coolify do dev e repetir os passos 2 e 3 na URL de dev.

---

## 6. Riscos a observar na validação

| Risco | Sinal | Ação |
| --- | --- | --- |
| Provedor ignora ou rejeita `reasoning_effort` | 400 do LLM no passo 6 | Documentar o valor aceito no `.env.example`; manter `high` |
| Juiz reprova tudo (rubrica severa demais) | `baixa_confianca` em leads conhecidos no passo 2 | Ajustar âncoras na skill e/ou limiar, com bump para `juiz-mercado@2` nos dois lugares |
| Pipeline perto do VT de 600 s | passo 7 acima de 450 000 ms | Reduzir `LLM_JUDGE_MAX_RETRIES` para 1 ou `JUDGE_TIMEOUT_MS` |
| Conflito com F2 em `researcher.ts` | rebase com conflito | Seguir T24 |
| Colisão de número de migration | dois arquivos `0020_*` | Seguir T25 |
