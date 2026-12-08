# Smoke real — feature "perfil do negócio" (Exa + LLM Command Code + BrasilAPI reais, Supabase local)

**Quando**: 2026-12-08 · branch `feat/perfil-negocio` @ `419b433` · `PORT=3100 npm run dev` (processo encerrado no fim) · Supabase local Docker (`127.0.0.1:54321`, migration 0022 já aplicada, nenhum `db reset`) · nenhum acesso a produção.

## Como foi executado

- **Lead**: `POST /api/public-proxy/leads` e `POST /api/public-proxy/screener` com `businessDescription`, `companySite`, `cnpj` (BR). Respostas `201`/`201` nos 3 casos.
- **Gerente**: as rotas do gerente exigem sessão Supabase. Criei no Supabase **local** o usuário `smoke-verifier@local.test` (Admin API, service role local) e iniciei o dev server com `MANAGER_EMAILS="comercial@rhemadata.com,smoke-verifier@local.test"` e `NEXT_PUBLIC_APP_URL=http://localhost:3100` (o `.env.local` aponta o proxy para :3000). O Bearer do usuário foi obtido por `grant_type=password` e enviado nos proxies `/api/admin-proxy/business-profile/{generate,GET,confirm}` (que injetam a `INTERNAL_API_KEY`). Nada do repositório foi alterado.
- **Fluxo por caso**: `generate` → `GET` → `confirm` (perfil gerado, sem edição) → `POST /api/analysis-worker` com `x-internal-api-key` → acompanhamento de `analysis_job_logs` e `market_insights` (`status` em `market_insights`; o `leads.status` fica `concluido`, o worker não o altera).
- **Modelos**: caso A e C2 com o `.env.local` padrão (`LLM_MODEL=deepseek/deepseek-v4-flash`, sem variáveis por etapa); casos B e C com os 6 valores do `.env.example`, injetados só no processo do dev server.
- **Reteste do CNPJ**: ver Bug B1 abaixo; usei um `--require` no processo do dev server que só acrescenta `User-Agent` às chamadas a `brasilapi.com.br` (arquivo fora do repositório) e regenerei os perfis A e B.
- **Cuidado**: o e-mail do relatório (`email`) é enviado pelo Resend real configurado no `.env.local`; não verifiquei a caixa de entrada, só o step `email` do log.

## Resumo

| Caso | Perfil gerado (modelo de negócio) | Identidade | Juiz | Concorrentes diretos | Tempo (gerar perfil / pipeline) | PDF / e-mail |
| --- | --- | --- | --- | --- | --- | --- |
| **A** V4 Company, BR/SP/Campinas, `v4company.com`, CNPJ `16.961.448/0001-01` | `servicos_b2b` — assessoria de marketing e vendas por franquias | `confirmada` 0,92 (site + frase; CNPJ `indisponivel` por B1) | aprovado 71/100 na 1ª tentativa, `juiz-mercado@2` | agências/assessorias de marketing e vendas (Animum, Seego, Revforce, RXi) | 10,2 s / 348 s | `pdf` e `email` registrados; Arsenal gerado |
| **B** Grupo Silva, BR/SP/Votorantim, site inexistente, CNPJ `11.222.333/0001-81` (válido, mas é de outra empresa) | `servicos_b2b` — representação comercial e assessoria de vendas (correto, nunca "tecnologia") | `insuficiente` 0,3 (site `vazio`, CNPJ `indisponivel` por B1); com o reteste: `divergente` 0,2 | reprovado 48 → 48 → 39 (eliminatório `identidade_empresa`); seguiu com a melhor (48) | **nenhum** (seção `concorrentes` ausente) | 12,2 s / 558 s | `pdf` e `email` registrados; **Arsenal pulado** ("orçamento de tempo do job") |
| **C** Estudio Contable Rivas, AR/Buenos Aires/La Plata, site fictício, sem CNPJ | `insuficiente` 0,3 (`cnpj nao_aplicavel`, site `vazio`) | — | reprovado 42 → 42 → 51 (`identidade_empresa`) | — | 6,6 s / **falhou**: `AI_APICallError: Upstream model provider is temporarily unavailable` no analista (`minimax/minimax-m4`) após 3 tentativas; a fila reenfileirou (3ª tentativa em andamento ao encerrar) | — |
| **C2** Estudio del AMO (empresa real), AR/Buenos Aires/La Plata, `estudiodelamo.com`, sem CNPJ | `servicos_b2b` — estudio contable (contabilidad, impuestos, sueldos) para pymes | `provavel` 0,7 (a fonte coloca a empresa em Belgrano/CABA, não em La Plata) | reprovado 62 → 67 (sem eliminatório na 2ª) | estudios contables argentinos (Garcia, Bet.Contable, Asensio Martínez, Gómez & Asociados) | 13,8 s / 468 s | `pdf`, `email` e Arsenal registrados |

Todas as gerações de perfil ficaram muito abaixo do teto de 60 s. Em todos os casos os 3 logs `perfil`, `enqueued`, `perfil_confirmado` e `started` apareceram na ordem esperada.

## Caso A — V4 Company (empresa real com site e CNPJ)

- **Lead gravado**: `business_description` preenchida, `company_site = https://v4company.com`, `cnpj = 16961448000101`, `state = SP`, `city = Campinas`.
- **Perfil** (resumo): `modelo_negocio = servicos_b2b`, `publico = misto`; "Assessoria de marketing e vendas que estrutura operações comerciais, CRM, mídia paga e páginas para PMEs e empresas de diversos portes, atuando por franquias no Brasil"; `o_que_vende`: assessoria de marketing com metas de receita, estruturação comercial e consultoria de vendas B2B, CRM e automação, gestão de mídia paga, sites e landing pages, criativos; `tipos_concorrente`: agências de marketing digital, consultorias de vendas, assessorias com franquia, fornecedores de CRM, agências de mídia paga.
- **Identidade** (1ª geração): `confirmada`, 0,92, `fontes_coerentes = [site, frase]`, `fontes.cnpj = indisponivel` (B1), `fontes.site = ok` (título "V4 Company — Assessoria de Marketing e Vendas", 7998 caracteres). Reteste com User-Agent: `confirmada` 0,88, `fontes_coerentes = [site, cnpj, frase]`, `cnpj = ok`, `site = ok`, sem alertas (16,3 s).
- **Pesquisador** (`research.identidade.origem = "perfil"`; seções `mercado`, `uso_dados`, `indicadores`, `concorrentes`, `concorrentes_similares`, sem `faturamento`/`porte`):
  - `mercado`: `mercado de Assessoria/consultoria de marketing e vendas com método próprio, entregue por franquias e especialistas no Brasil: tamanho, crescimento e tendências 2026`
  - `uso_dados`: `como empresas de Assessoria/consultoria de marketing e vendas com método próprio, entregue por franquias e especialistas usam dados, BI e analytics (assessoria de marketing e vendas, consultoria de …): casos e desafios`
  - `indicadores`: `principais indicadores (KPIs) de desempenho em Assessoria/consultoria de marketing e vendas … para Empresas de diferentes tamanhos e segmentos, …`
  - `concorrentes`: `Agências de marketing digital que vendem Assessoria de marketing com metas de receita e Estruturação comercial e consultoria de vendas B2B para Empresas de diferentes tamanhos e segmentos, de PMEs a …` (8 resultados)
  - `concorrentes_similares`: `findSimilar` de `https://v4company.com` (8 resultados: seego, revforce, parfou, rxi, saltydigital, …)
  - Encerramento `tempo_esgotado` (120 s), 2 rodadas.
- **Análise**: `contexto_concorrentes` (diretos): Animum Marketing (Campinas), Seego, Revforce (Porto Alegre, rotulado "outra região"), RXi Digital. `referencias_mercado`: Ayres & Co, OUTMarketing Brasil, Parfou, Salty Digital. Nenhum supermercado nem consultoria de dados; nenhum domínio `v4company.com` nas listas; o resumo descreve "assessoria de marketing e vendas com método próprio, rede de franquias".
- **Juiz**: aprovado 71/100 na 1ª tentativa; notas 4/4/3/3/4/3 nos critérios (identidade, aderência, coerência, clareza, fontes, relevância).
- **Modelos** (`[analysis-worker] modelos:`): `research=deepseek/deepseek-v4-flash analyst=deepseek/deepseek-v4-flash writer=deepseek/deepseek-v4-flash commercial=deepseek/deepseek-v4-flash judge=deepseek/deepseek-v4-flash`.
- **Tempos** (log da fila): `researcher` 120 012 ms · `judge` 83 375 · `analyst` 61 581 · `writer` 39 896 · `arsenal` 42 809 · `pdf` 253 · `email` 380 · `completed` 348 477 ms.
- **Qualidade**: perfil e concorrentes aderentes ao modelo (assessorias/agências de growth e vendas). Observação: as queries de baseline usam `modelo_negocio_detalhe` inteiro como assunto, o que as torna longas; os resultados de mercado misturam artigos sobre franquias e páginas do próprio grupo V4 (`v4marketing.com.br`, `lp.v4company.com`).

## Caso B — Grupo Silva (Votorantim/SP, Serviços)

- **Entradas**: frase da spec; site fictício `grupo-silva-votorantim-comercial.com.br` (não existe: `fontes.site = vazio`); CNPJ `11.222.333/0001-81` (DV válido, escolhido como "CNPJ válido qualquer"). Não encontrei site/CNPJ reais do Grupo Silva em busca pública, então a BrasilAPI e o site degradaram. Descobri depois que esse CNPJ existe na BrasilAPI e pertence a uma empresa de outro estado (RS) e ramo (caixa escolar).
- **Perfil gerado (1ª geração, `modelo_negocio = servicos_b2b`)**: "Holding comercial de vendas que atua com representação comercial e assessoria de vendas para pequenas e médias empresas da região de Sorocaba e Votorantim (SP)"; `o_que_vende`: representação comercial, assessoria de vendas; `tipos_concorrente`: empresas de representação comercial, consultorias e assessorias de vendas, terceirização de força de vendas, equipes comerciais internas das PMEs. **Nunca "empresa de tecnologia"** (nenhuma ocorrência de "tecnologia"/"software"/"SaaS"/"supermercado"/"consultoria de dados" na análise e nos insights).
- **Identidade**: 1ª geração `insuficiente` 0,3 ("apenas a frase do lead está disponível"). Reteste com User-Agent: `divergente` 0,2, alertas exatos `UF do CNPJ (RS) difere da UF informada (SP)` e `Município do CNPJ (SAO SEBASTIAO DO CAI) difere da cidade informada (Votorantim)` — o código de PERF-15/16 funciona quando a BrasilAPI responde.
- **Pesquisador**: como a identidade ficou `insuficiente`, o perfil confirmado **não foi usado** (regra da spec); `origem = "busca"`, `identidade = nao_encontrada`. Queries (vindas do feedback do juiz): `setor de serviços Votorantim SP principais atividades empresas Brasil IBGE`, `empresas de serviços Brasil silos de dados BI desafios maturidade dados`, `KPIs empresas de serviços Brasil indicadores operacionais qualidade de dados`. Resultados de mercado são páginas genéricas do município de Votorantim.
- **Concorrentes**: seção `concorrentes` **ausente** no `research` persistido (best-of-3 foi a tentativa com 1 rodada e `tempo_esgotado`); `contexto_concorrentes` e `referencias_mercado` **vazios**. Ou seja: o caso "Grupo Silva" termina sem concorrentes do modelo comercial/vendas e sem erro visível (ver Bug B3).
- **Juiz**: 48/100 (tentativas 1 e 2) e 39/100 (3), eliminatório `identidade_empresa`; seguiu com a melhor tentativa. `research_review.versao_rubrica = juiz-mercado@2`.
- **Modelos**: `research=deepseek/deepseek-v4.1-flash analyst=minimax/minimax-m4 writer=deepseek/deepseek-v4.1-flash commercial=deepseek/deepseek-v4.1-flash judge=meta/muse-ember`.
- **Tempos**: `researcher` 120 011 ×3, `judge` 22 395 / 15 236 / 16 455, `analyst` 114 461, `writer` 21 985, `pdf` 200, `email` 386, `completed` 551 366 ms. `arsenal_failed`: "pulado: orçamento de tempo do job" → o PDF saiu **sem as páginas do Arsenal** (`market_insights.arsenal` nulo).

## Caso C — lead da Argentina (sem CNPJ)

- **Lead gravado**: `pais = AR`, `city = La Plata`, **`state` e `state_name` vazios** (esperado `B` / `Buenos Aires`) — consequência do Bug B1 de localidades (`GET /api/localidades?pais=AR` devolve `[]`). `cnpj` nulo (campo ausente aceito).
- **Perfil**: `fontes.cnpj = nao_aplicavel` (BrasilAPI não chamada), `site = vazio` (site fictício), identidade `insuficiente` 0,3. Pipeline: o juiz reprovou 3× por `identidade_empresa`; o job `failed` com `AI_APICallError: Upstream model provider is temporarily unavailable` no analista (`minimax/minimax-m4`); a fila reenfileirou e a 3ª tentativa continuava `processando` ao encerrar o smoke.
- **C2 (repetição com empresa real: Estudio del AMO, `estudiodelamo.com`, modelos padrão)** — concluiu: perfil `servicos_b2b` "Estudio contable que brinda servicios administrativos, contables, impositivos y previsionales…", identidade `provavel` 0,7 (o site e as fontes situam a empresa em Belgrano/CABA, não em La Plata), `fontes.site = ok` (título "Estudio Contable en Belgrano Capital Federal | Estudio del AMO"), `origem = "perfil"`. Queries em espanhol (`locale es`): `mercado` `Estudio Delamo La Plata contadores servicios contables impositivos` (sugerida pelo juiz na 2ª tentativa), `concorrentes` `estudios contables medianos La Plata Buenos Aires servicios PyMEs competencia`, `findSimilar` de `https://estudiodelamo.com`. Diretos: Estudio García (rotulado "validar localidade: sede em Pehuajó"), Bet.Contable, Asensio Martínez, Gómez & Asociados; referências: RK & Asociados, Rosboch & Asociados, Estudio Ledebur. `research.empresa.estado = null`, `estado_nome = null` (B1 de localidades).
- Juiz C2: 62 (eliminatório `identidade_empresa`) → 67 (sem eliminatório) → seguiu com a melhor; modelos: padrão (`deepseek/deepseek-v4-flash` em todas as etapas). Tempos: `researcher` 120 012 + 120 004 ms, `judge` 30 603 / 31 737, `analyst` 60 462, `writer` 39 637, `arsenal` 59 060, `pdf` 256, `email` 411, `completed` 462 432 ms.

## Greps de segurança e verificações transversais

- `select count(*) from business_profiles where fontes::text ilike '%qsa%' or fontes::text ilike '%socio%' or perfil_gerado::text ilike '%qsa%'` → **0**; `grep -ci "qsa\|nome_socio"` no log do dev server (que registra só linhas `[analysis-worker]`/`[researcher]`/`[analysis-service]`) → **0**. A resposta real da BrasilAPI contém `qsa` com nomes de sócios (vista no reteste), e nada disso foi persistido.
- `research.identidade.origem = "perfil"` nos casos A e C2; B ficou `busca` (identidade insuficiente).
- `research_review.versao_rubrica = juiz-mercado@2` em todos os casos.
- Log do worker não mostrou `perfil não anexado` nos casos A, B e C2.
- Não testado neste smoke: leads legados (sem frase/site/CNPJ), editar o perfil na UI, rate limit 429, navegador/screenshots, derrubar a BrasilAPI por hosts (o B1 já a degrada de fato), CNPJ alfanumérico real.

## Bugs e achados do smoke

- **B1 (alta, perfil-negocio)** — A BrasilAPI responde `403` a `fetch` sem `User-Agent` (e antes `429`); `fetchCnpjData` só envia `accept`. Resultado: `fontes.cnpj = indisponivel` em **todo** lead BR real (casos A e B) e os alertas de UF/município/situação nunca disparam. Reproduzir: `node -e 'fetch("https://brasilapi.com.br/api/cnpj/v1/16961448000101",{headers:{accept:"application/json"}}).then(r=>console.log(r.status))'` → `403`; com `user-agent` → `200`. Arquivo: `src/lib/integrations/brasilapi.ts`.
- **B2 (alta, localizacao-formulario)** — `GET /api/localidades?pais=US|AR` devolve `[]` (pacote empacotado pelo webpack); estado/estado_nome de leads estrangeiros ficam nulos. Correção validada: `experimental.serverComponentsExternalPackages: ["@countrystatecity/countries"]` em `next.config.mjs` (US 60, AR 24, AR/B 159 cidades). Detalhes em `localizacao-formulario/verification.md`.
- **B3 (média, pesquisa/concorrentes)** — no caso B (identidade `insuficiente`) o `research` final não tem a seção `concorrentes`, o analista devolve zero diretos/referências e o PDF sai sem concorrentes, sem sinal de erro. O log do pesquisador terminou `encerramento=tempo_esgotado ms≈120002` e o melhor de 3 tentativas foi uma com 1 rodada; não isolei por que a seção não foi gravada (o código de `addCompetitors` grava a seção também no erro). Reprodução: caso B com site inexistente.
- **B4 (média, produto)** — perfil **confirmado pelo gerente** é descartado quando a identidade é `insuficiente`/`divergente` (spec: "identidade fraca"), reproduzindo o defeito original do "Grupo Silva" (pesquisa por segmento + cidade). Sugestão: tratar perfil confirmado manualmente como autoridade (`provavel`) para as queries, ou avisar o gerente na tela de revisão.
- **B5 (média, operacional)** — o teto de 120 s do pesquisador esgota em todas as execuções reais (`tempo_esgotado`), os retries do juiz repetem os 120 s, e o job inteiro chega a 460–560 s; no caso B o Arsenal foi pulado por orçamento de tempo do job.
- **B6 (baixa)** — o provedor do analista (`minimax/minimax-m4`) ficou indisponível por minutos no caso C; não há fallback de modelo, o job volta para a fila.

---

# Smoke #2 — após as correções B1–B6 (branch `feat/perfil-negocio` @ `2399fc4`)

**Quando**: 2026-12-08 · mesmo método do smoke #1 (dev server `PORT=3100` com `NEXT_PUBLIC_APP_URL=http://localhost:3100`, usuário de gerente temporário `smoke-verifier@local.test` criado e removido no Supabase **local**, proxies `/api/admin-proxy/business-profile/*`, `POST /api/analysis-worker` com a chave interna). Sem `User-Agent` injetado desta vez: o código da branch já o envia. `.env.local` agora traz os modelos por etapa. B e C2 rodaram em paralelo; A e o lead legado rodaram sozinhos. Sem migration nova (0022 continua a última).

**Linha do worker em todos os jobs**: `[analysis-worker] modelos: research=deepseek/deepseek-v4.1-flash analyst=minimax/minimax-m4 writer=deepseek/deepseek-v4.1-flash commercial=deepseek/deepseek-v4.1-flash judge=meta/muse-ember`.

## Quadro

| Caso | Perfil | Identidade / fontes | Juiz (`juiz-mercado@3`) | Concorrentes diretos | Gerar perfil | Job (`completed`) | Arsenal | PDF / e-mail |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **A** V4 Company (regressão) | `servicos_b2b`, assessoria de marketing e vendas por franquias | `confirmada` 0,92; **`cnpj ok`**, `site ok`; sem alertas | aprovado 71 na 1ª | Seego, Salty Digital, Revforce, OnBoard Vendas e Marketing | 21,3 s | **593 s** | **não** (pulado por orçamento de tempo) | `pdf`/`email` registrados |
| **B** Grupo Silva (site fictício, CNPJ `90.830.166/0001-28`, válido e sem dono: BrasilAPI 404) | `servicos_b2b`, "holding comercial … representação comercial e assessoria de vendas … Sorocaba e Votorantim" | `insuficiente` 0,3; `cnpj nao_encontrado`, `site vazio`; origem da identidade `busca`, `rebaixamento=perfil_identidade_fraca` | aprovado 72 na 1ª | Grupo FRVendas Sorocaba, BRADO Desenvolvimento Comercial, F5 Marketing & Vendas (Votorantim), AM Nicola Representações | 12,1 s | **639 s** | **não** | `pdf`/`email` registrados |
| **C2** Estudio del AMO (AR, Buenos Aires, La Plata) | `servicos_b2b`, estudio contable | `provavel` 0,6; `cnpj nao_aplicavel`, `site ok`; origem `perfil` | 53 (eliminatório `relevancia_diagnostico`) → refação de 60 s → aprovado 78 | Estudio Artigas, MS Estudio Contable (La Plata), Estudio García (rotulado: sede em Pehuajó), Bet.Contable | 17,3 s | **693 s** | **não** | `pdf`/`email` registrados |
| **L** lead legado (sem frase/site/CNPJ; "Smoke Serviços Outro") | perfil `legado`, `sem_perfil = true`, identidade `insuficiente` (gerado em 2 ms, sem chamadas externas) | — | 54 → 63, reprovado nas duas (seguiu com a melhor) | nenhum (lead sintético, busca genérica) | 2 ms | **339 s** | **sim** | `pdf`/`email` registrados |

## Critérios

| Critério | Resultado |
| --- | --- |
| B: concorrentes diretos do modelo comercial/representação/assessoria de vendas | **PASS** — 4 diretos regionais (representação e desenvolvimento comercial em Sorocaba/Votorantim) + 3 referências de outro porte (Gaio, ONE NorthKeep, PowerOfData). Query: `Outras representações comerciais regionais que vendem Representação comercial e Assessoria de vendas para Pequenas e médias empresas da região de Sorocaba e Votorantim em São Paulo, Brasil`; as 3 baselines também falam de "representação comercial e assessoria de vendas terceirizada para PMEs". (B4 e B3 corrigidos: o perfil confirmado dirige as queries mesmo com identidade fraca e a seção `concorrentes` sempre existe.) |
| B: nunca "tecnologia" | **PASS** — 0 ocorrências de "tecnologia"/"software"/"SaaS" em `analysis` e `insights`; juiz com nota 4 em `identidade_empresa` ("nenhum fato de outra empresa é atribuído ao lead") |
| C2 grava estado | **PASS** — `leads`: `state = B`, `state_name = Buenos Aires`, `city = La Plata`; `agent_payload`/`research.empresa`: `estado = B`, `estado_nome = Buenos Aires`; `GET /api/localidades?pais=US` → 60, `?pais=AR` → 24, `?pais=AR&estado=B` → 159 cidades (B2 corrigido) |
| Nenhum job > 420 s no caso típico | **FAIL** — 593 s, 639 s e 693 s nos três casos com perfil (só o legado ficou em 339 s). Causa abaixo (N1) |
| Linha `modelos:` com modelos por etapa | **PASS** — ver acima |
| Lead legado gera relatório | **PASS** — `GET` → `profile: null`; `generate` → `origem: legado`; `reprocess` sem confirmar → **409** "Confirme o perfil do negócio antes de gerar o relatório"; `confirm {semPerfil:true}` → `{ok:true, queued:true}`; log do worker `perfil não anexado: sem perfil`; pipeline completo com Arsenal |

## Verificação dos bugs corrigidos

- **B1 (User-Agent BrasilAPI)**: **corrigido** — A com `cnpj ok` sem nenhum artifício; B com `nao_encontrado` (status HTTP real 404, não `indisponivel`).
- **B2 (localidades)**: **corrigido** — ver C2 acima.
- **B3 (concorrentes sempre presentes)**: **corrigido** nos 4 casos (seção `concorrentes` presente; no legado com 5 resultados).
- **B4 (perfil confirmado como autoridade)**: **corrigido** — caso B agora aprova no juiz (72) e traz concorrentes do modelo; `research.identidade.origem` continua `busca`/`nao_encontrada` (identidade web ignorada), com o log `rebaixamento=perfil_identidade_fraca`.
- **B5 (refação do juiz)**: **corrigido** — refações com `ms=60001` (C2 e legado) em vez de 120 s; revisão (pesquisa + juiz) ≤ ~210 s. Os pesquisadores da 1ª tentativa ainda terminam em `tempo_esgotado ms≈120002` (teto de 120 s).
- **B6 (fallback de modelo)**: **funciona**, e foi disparado em **4/4 jobs**: `[analysis-worker] fallback de modelo: analyst minimax/minimax-m4 -> deepseek/deepseek-v4.1-flash`. Mas expôs o achado N1.

## Achados novos

- **N1 (alta, operacional) — o analista `minimax/minimax-m4` falha nos 4 jobs e só cai no fallback depois de ~370–400 s.** Steps `analyst`: A 430 699 ms, B 456 742 ms, C2 445 176 ms (no legado 51 309 ms, o fallback veio rápido). Resultado: jobs de 593–693 s e Arsenal pulado em 3 de 4 jobs ("pulado: orçamento de tempo do job"), com o PDF saindo sem as páginas do Arsenal. Teste direto na API da Command Code com a mesma ordem de grandeza de saída (`max_tokens: 8000`, 6 parágrafos de JSON): `minimax/minimax-m4` gastou os 8000 tokens em `reasoning_content`, devolveu `content: ""` com `finish_reason: "length"` em 88 s; `deepseek/deepseek-v4.1-flash` respondeu o JSON completo em 42 s. Hipótese: o analista pede até 16 000 tokens e o minimax consome o orçamento pensando; as 3 tentativas de JSON/SDK repetem a espera antes do fallback. Sugestões: (a) usar `deepseek/deepseek-v4.1-flash` no analista até isso ser resolvido; (b) limite de tempo (~90 s) na tentativa do modelo primário antes do fallback; (c) tratar `content` vazio com `finish_reason: length` como falha de provedor imediata.
- **N2 (baixa)**: queries de baseline com `modelo_negocio_detalhe` longo saem truncadas com reticências no meio ("… com rede de... no Brasil", "(funil, c... para Empresas"), o que fere "corte na palavra" da spec de pesquisa e polui a busca.
- Zero `qsa`/nomes de sócios em `business_profiles` (grep → 0) e no log do dev server (→ 0); `perfil não anexado` só no job legado (esperado); `juiz-mercado@3` em todos os `research_review`.
- Não testado neste smoke: edição do perfil na UI, rate limit 429, navegador/screenshots, CNPJ alfanumérico real, nova tentativa de a fila reprocessar após falha.
