PENDING

# Validation Plan — `deep-research`

**Result**: PENDING (plano escrito antes da implementação; o Verifier substitui este arquivo pelo relatório com veredito PASS/FAIL e evidências `arquivo:linha` depois da T19).

**Base**: `origin/dev` @ `7b26653`. Baseline: 768 testes passando + 1 skipped.

---

## 1. Gates automáticos (obrigatórios ao fim de cada fase e no fim da feature)

| Comando | Critério |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | 0 erros (os 3 warnings de fonte em `layout.tsx` são pré-existentes) |
| `npm run test` | todos passam; contagem ≥ 768 + soma dos mínimos das tasks (≈ +97) |
| `npm run build` | exit 0 |
| `python3 <skill-dir>/scripts/validate_tasks.py deep-research` | 0 erros |

---

## 2. Matriz de testes por requisito

Cada linha diz onde o teste mora e o que ele precisa afirmar. O Verifier confere que o valor afirmado é o do spec (não o da implementação).

| Req | AC | Arquivo de teste | Asserção-chave (valor do spec) |
| --- | --- | --- | --- |
| DR-01 | Identidade AC1 | `src/lib/agents/researcher.test.ts` | query de identidade contém nome entre aspas, segmento, cidade, UF e país; `category: "company"` |
| DR-02 | Identidade AC2 | `src/lib/agents/identity.test.ts` | pesos 0.40 / 0.20 / 0.25 / 0.20 / 0.10 / 0.15 exatos |
| DR-03 | Identidade AC3–5 | `identity.test.ts` | 0.85 → confirmada; 0.65 → provavel; 0.40 → nao_encontrada; sem `site` em nao_encontrada |
| DR-04 | Identidade AC6–8 | `identity.test.ts`, `researcher.test.ts` | `nao` rebaixa; `incerto` confirmada→provavel; `sim` nunca promove |
| DR-05 | Identidade AC9–10 | `researcher.test.ts` | caso Grupo Silva: concorrentes sem o nome; nenhuma query com "análise de dados"/"data analytics" |
| DR-06 | Identidade AC11 | `identity.test.ts`, `types.test.ts` | `nome_pesquisado`, `pontuacao`, `sinais`, `fontes` presentes e válidos no schema |
| DR-07 | Domínio AC1–2 | `email-domain.test.ts`, `agent-payload.test.ts` (screener e schemas), `screen-service.test.ts` | corporativo gravado em minúsculas; 18 genéricos → `null`; round-trip no schema |
| DR-08 | Domínio AC3–4, AC7 | `identity.test.ts`, `researcher.test.ts` | 1 busca `includeDomains`; site sem o nome → `ignorado_divergente` e +0; sem campo → `ausente` e 0 buscas de domínio |
| DR-09 | Domínio AC5–6 | `researcher.test.ts`, `identity.test.ts`, `research-prompts.test.ts` | nenhuma query nem `<dados_empresa>` contém o domínio; +0.15 só com nome completo |
| DR-10 | Rodadas AC1–2 | `research-skill.test.ts`, `researcher.test.ts` | `metodologia "deep-research@N"`; fallback com `metodologia "fallback"` |
| DR-11 | Rodadas AC3–7 | `research-planner.test.ts`, `researcher.test.ts`, `route.test.ts` | 3–5 perguntas; `contents.text.maxCharacters 2500`, `numResults 5`; ≤ 3 novas buscas; ≤ 2 rodadas; worker injeta `llm` |
| DR-12 | Rodadas AC8–9, AC11 | `citations.test.ts`, `researcher.test.ts` | URL inventada removida de achado e de `sources`; achado sem fonte vira lacuna |
| DR-13 | Rodadas AC10, AC12–13 | `research-prompts.test.ts`, `researcher.test.ts`, `types.test.ts` | frase "NÃO foi confirmada"; "Escreva cada query em {idiomaNome}"; achados em pt-BR |
| DR-14 | Limites AC1–4 | `research-budget.test.ts`, `research-planner.test.ts`, `researcher.test.ts` | 14 buscas; 3 LLM × 2 tentativas; 120 s → `tempo_esgotado`; `orcamento_esgotado` |
| DR-15 | Limites AC5–6 | `researcher.test.ts` | LLM lança → 4 seções + `falha_llm`, `run` não lança; Exa rejeita → seção `erro`, demais `ok` |
| DR-16 | Limites AC7 | `researcher.test.ts` | 1 linha de log com os 6 campos e sem dado do lead |
| DR-17 | Feedback AC1–4 | `research-prompts.test.ts`, `researcher.test.ts` | `<feedback_juiz>` só com feedback; `feedback_aplicado: true`; ≤ 2000 chars |
| DR-18 | Analista AC1–4 | `analyst.test.ts` | blocos novos presentes/ausentes; regra de homônimos; prompt idêntico sem campos novos |
| DR-19 | Edge cases | `identity.test.ts`, `research-planner.test.ts`, `researcher.test.ts` | nome nulo; segmento Outro; >5 perguntas; query >300; URL duplicada; identidade sem resultados |

### Sensor de discriminação (mutantes que os testes precisam matar)

| # | Mutante | Teste que deve falhar |
| --- | --- | --- |
| M1 | Limiar de `confirmada` baixado de 0.75 para 0.65 | `identity.test.ts` (nome + segmento = 0.65 → `provavel`) |
| M2 | `applyLlmVerdict` com `sim` promovendo `provavel` → `confirmada` | `identity.test.ts` (nunca promove) |
| M3 | Concorrentes sempre com o nome, ignorando o status | `researcher.test.ts` caso Grupo Silva |
| M4 | Recolocar `"análise de dados"` na query de concorrentes | `researcher.test.ts` DR-05 |
| M5 | Usar o domínio como query da busca de domínio | `researcher.test.ts` DR-09 |
| M6 | Somar peso de domínio com `ignorado_divergente` | `identity.test.ts` |
| M7 | `filterCitations` devolvendo as fontes sem filtrar | `citations.test.ts`, `researcher.test.ts` DR-12 |
| M8 | `takeSearch` sem checar o limite | `research-budget.test.ts`, `researcher.test.ts` DR-14 |
| M9 | Remover o `try/catch` da falha de LLM no `run` | `researcher.test.ts` DR-15 |
| M10 | Bloco `<feedback_juiz>` sempre presente | `research-prompts.test.ts` DR-17 AC4 |
| M11 | Remover `dominio_email` do `agentPayloadSchema` | `schemas/agent-payload.test.ts` round-trip |
| M12 | Regra de homônimos do analista sempre presente | `analyst.test.ts` (ausente em `confirmada`) |

O sensor roda em cópia isolada (worktree temporária), nunca com `git stash`.

---

## 3. Checklist de code review

- [ ] `researcher.ts` não lê `payload.empresa.pais`/`idioma` direto; usa só `resolveLocale` (contrato F1).
- [ ] Assinatura `run(payload, options?: { feedback?: unknown })`; nenhum import de `orchestrator.ts` ou `judge.ts` (donos: F3).
- [ ] Nenhum campo existente de `MarketResearch` renomeado/removido; campos novos são `.optional()`.
- [ ] Nenhuma query, log ou `research.empresa` contém o domínio do e-mail.
- [ ] Todo texto não confiável (nome, cidade, estado, query do LLM, feedback, texto web) passa por `sanitizeUntrusted` antes de query ou prompt.
- [ ] Conteúdo web e feedback ficam dentro de `<evidencias_web>` / `<feedback_juiz>`; o system prompt diz que são dados.
- [ ] Schemas de saída do LLM com `.strict()` e `safeParse` via `generateValidatedJson`.
- [ ] Limites vêm de `DEFAULT_RESEARCH_LIMITS`; nenhum número mágico repetido no `researcher.ts`.
- [ ] `run` não lança por falha de Exa/LLM/prazo.
- [ ] Nenhum `NEXT_PUBLIC_*` novo; nenhuma env nova (usa `LLM_*` e `EXA_API_KEY` existentes).
- [ ] `docs/agents/skills/deep-research.md` cita só DAMA-DMBOK2 como referência de maturidade.
- [ ] Comentários só explicam "porquê" (AGENTS.md §7).
- [ ] Testes antigos alterados: só as asserções listadas na T15.

---

## 4. Smoke local (manual)

Pré-requisitos: Supabase local em Docker (memória `shared-queue-local-and-prod`; nunca apontar para prod), `.env.local` com `LLM_*` e `EXA_API_KEY` reais de dev, app em `npm run dev` ou imagem Docker com `--env-file` (memória `docker-compose-build-args`).

| # | Passo | Resultado esperado |
| --- | --- | --- |
| S1 | Cadastrar lead "Grupo Silva", e-mail `teste@gmail.com`, Varejo, cidade/UF reais (ex.: Ribeirão Preto/SP); concluir o screener | `assessment_responses.agent_payload->'empresa'->>'dominio_email'` é `null` |
| S2 | Em `/admin`, "Gerar relatório" para S1 | Job conclui; `market_insights.research->'identidade'->>'status'` ≠ `confirmada` para empresa de tecnologia; `research->'sections'` da chave `concorrentes` tem query sem "análise de dados"; relatório sem concorrentes de software/analytics |
| S3 | Lead de empresa real e indexada (ex.: rede varejista conhecida da cidade), e-mail com domínio corporativo dela | `dominio_email` gravado; `identidade.status = "confirmada"`; `identidade.dominio_email.uso = "confirmou"`; `aprofundamento.achados` ≥ 3, cada um com fonte |
| S4 | Lead com e-mail corporativo de outra empresa (domínio não relacionado ao nome) | `identidade.dominio_email.uso = "ignorado_divergente"`; status não depende do domínio |
| S5 | Conferir logs do worker de S2–S4 | 1 linha `[researcher] buscas=… llm=… rodadas=… identidade=… encerramento=… ms=…` por job; `buscas ≤ 14`, `llm ≤ 3`, `ms ≤ 120000`; sem nome/e-mail do lead na linha |
| S6 | Conferir `research->'aprofundamento'->>'metodologia'` no ambiente Docker local | `deep-research@1`. Se `fallback`, abrir follow-up para copiar `docs/agents` na imagem (risco do design) |
| S7 | Rodar S2 com `LLM_BASE_URL` inválido | Relatório gerado só com pesquisa base; `encerramento = "falha_llm"`; job não falha |
| S8 | Conferir `costDollars` das respostas Exa (log temporário local, não commitado) | Custo por relatório registrado no relatório do Verifier |
| S9 | PDF e portal do gerente para S3 | Abrem sem erro; dores citam achados do setor |

Comandos úteis (Supabase local):

```sql
select r.agent_payload->'empresa' from assessment_responses r join leads l on l.id = r.lead_id where l.company ilike 'Grupo Silva%';
select research->'identidade', research->'aprofundamento'->'encerramento', jsonb_array_length(research->'aprofundamento'->'achados') from market_insights where lead_id = '<id>';
```

---

## 5. Validação pós-mescla (F1 → F2 → F3)

- [ ] Depois da F1: `research-locale.ts` é o da F1 (stub da T6 removido se existiu); teste da T15 com locale `CA` passa usando a função real.
- [ ] Depois da F3: o orchestrator chama `researcher.run(payload, { feedback })`; o teste DR-17 continua passando; o juiz consegue ler `identidade.status`.
- [ ] Rodar S2 de novo com F1+F2+F3 mescladas: com retry do juiz, duração total do job < 600 s (VT da fila).
