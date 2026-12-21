# Monitor de Funil e Jornada (Umami) Specification

## Problem Statement

O Diagnos não mede nada: ninguém sabe quantos visitantes chegam à landing, em que etapa do wizard os leads desistem, nem se o lead abriu o relatório compartilhado. O time comercial decide sem dado de comportamento. Esta feature instala o Umami self-hosted (cookieless) e liga o funil (landing → cadastro → etapas do wizard → consentimento → envio) e a jornada de cada lead ao `leadId`, sem enviar dado pessoal à ferramenta.

## Goals

- [ ] O funil completo (landing, cadastro, perfil, 10 dimensões, comercial, consentimento, envio) aparece na dashboard do Umami com a contagem de cada etapa
- [ ] Cada lead tem uma sessão no Umami identificada só pelo `leadId` (UUID), consultável a partir da ficha do lead no admin
- [ ] Os eventos de conversão (lead criado, diagnóstico enviado, relatório gerado, e-mail enviado, relatório aberto) saem do servidor e sobrevivem a adblock
- [ ] Nenhum nome, e-mail, telefone, empresa, site, CNPJ, frase do negócio ou resposta do questionário chega ao Umami
- [ ] Sem as variáveis de ambiente da feature, o app se comporta exatamente como hoje (zero script, zero chamada de rede, zero cookie)

## Out of Scope

Explicitamente excluído. Documentado para evitar scope creep.

| Feature | Reason |
| --- | --- |
| Session replay e heatmap | Decisão do dono: fase 2, em outra spec, só se o funil mostrar um gargalo; exige máscara nos campos do formulário |
| Dashboard de analytics dentro do `/admin` | O gerente usa a dashboard do Umami; o admin só ganha o `leadId` e um link |
| Exclusão de lead no admin (e apagar eventos junto) | O app não tem exclusão de lead; a exclusão por pedido segue runbook manual |
| Banner de cookies | A coleta é cookieless; não há cookie para consentir |
| Rastreio de `/admin/*`, `/api/*` e `/r/*` pelo tracker do navegador | `/r/[token]` carrega credencial na URL; admin é navegação interna |
| Core Web Vitals e captura de erros do Umami (`data-performance`, `data-errors`) | Não pedido; abre superfície de dados sem decisão associada |
| Pixels de anúncio, Google Analytics, A/B testing | Não pedido |
| Provisionar o Umami no Coolify de produção | Ação do dono, com o runbook desta spec; o agente não toca a produção sem instrução |
| Integrar o login do Umami ao `MANAGER_EMAILS` | O Umami tem usuários próprios; o acesso é controlado criando contas manualmente |

---

## Assumptions & Open Questions

Toda ambiguidade é resolvida ou registrada aqui.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Ferramenta | Umami self-hosted (MIT) com Postgres próprio, limite de ~400 MB de RAM | Decisão do dono (Q7); folga real do servidor é ~1 GB | y |
| Versão do Umami | Imagem fixada em tag ≥ 3.5 escolhida no provisionamento | `data-distinct-id` exige 3.4 e `APP_SECRET` obrigatório vem da 3.5 (docs.umami.is) | n |
| Junção entre eventos do navegador e do servidor | Os dois usam o mesmo Distinct ID (`leadId`): `umami.identify(leadId)` no navegador e `payload.id = leadId` no servidor | Documentado em Sending stats e Tracker functions; o comportamento de sessão no self-hosted será provado no smoke local (VAL-04, definido em `execution-plan.md` §4) | n |
| Fallback se a junção não funcionar | Manter os eventos separados por `leadId` e consultar pelo Distinct ID na lista de sessões | A jornada continua legível; só perde a linha única de sessão | n |
| Retenção | 12 meses para identificação por lead, 24 meses para eventos anônimos: aos 12 meses o job limpa `distinct_id` das sessões e remove os dados de sessão; aos 24 meses apaga os eventos | Decisão do dono (Q6) aplicada ao que o Umami permite; o Umami não tem retenção nativa | n |
| Nomes das tabelas do Umami usados no job de retenção | Validados no schema da instância instalada antes de escrever o SQL final do runbook | Não verificado nesta sessão; evita SQL inventado | n |
| Retenção automática | Coolify Scheduled Task mensal executada pelo dono | Padrão já usado pelo worker (migration 0015); produção é ação do dono | y |
| Exclusão por pedido do titular | Runbook manual: remover a sessão pelo `leadId` no Umami e o lead no Supabase | O app não tem exclusão de lead; construir uma é escopo novo | y |
| Eventos do servidor repetidos | `report_generated` e `report_email_sent` podem repetir se o job da fila for reexecutado (at-least-once) | A fila pgmq reentrega após o timeout de visibilidade; a análise conta sessões distintas | y |
| `lead_created` | Emitido só para lead novo; lead pendente reutilizado e e-mail já concluído (409) não emitem | Evita inflar o topo do funil | y |
| `report_opened` | Um evento por validação de token no portal público; a visão do gerente (`getForManager`) não emite | Sinal comercial é o lead abrindo, não o gerente | y |
| Rota `/r/*` no navegador | Excluída do tracker; a abertura vem só do servidor | O token da URL é credencial (AD-010); o navegador nunca o envia | y |
| URL dos eventos do servidor | `/_server/<evento>` | Mantém os eventos fora da lista de páginas reais | y |
| Nomes dos eventos | `snake_case` em inglês (`lead_created`, `wizard_step_viewed`) | Estáveis, sem acento, legíveis na dashboard | y |
| Opt-out do time interno | Chave `localStorage` `diagnos.analytics.optout` lida pelo `before-send` | Chave própria é determinística; a chave nativa do Umami não foi verificada | y |
| Origem do script | Subdomínio próprio do dono (ex.: `analytics.rhemadata.com`) com `TRACKER_SCRIPT_NAME` e `COLLECT_API_ENDPOINT` renomeados | Blocklists miram "umami"; nome final do domínio é do dono | n |
| E-mail de contato da política de privacidade | Constante única em `src/lib/privacy/copy.ts`, valor definido pelo dono antes do merge em `main` | Não há contato de privacidade no repositório | n |
| Revisão jurídica da `/privacidade` | O texto entregue é rascunho estrutural; o dono revisa antes do merge em `main` | Texto legal não é decisão do agente | n |
| Link direto para a sessão do lead | O link abre a lista de sessões do site no Umami e o `leadId` é copiável; a busca por Distinct ID é conferida no smoke | O formato de URL de busca do Umami não foi verificado | n |
| Eventos sem dado pessoal | Allowlist de chaves por evento; tudo fora dela é descartado | Decisão do dono (Q2): Umami nunca recebe dado pessoal | y |
| Spam no endpoint público de coleta do Umami | Aceito; `data-domains` limita o tracker legítimo e o ruído não afeta nenhuma decisão de segurança | `/api/send` é público por desenho; analytics não é fronteira de segurança | y |
| RAM do Umami | Medida no smoke local; acima de ~400 MB a escolha da ferramenta (Q7) volta à mesa | Folga de ~1 GB no servidor | n |

**Open questions:** none — todas resolvidas ou registradas acima. As linhas com `Confirmed? n` são premissas verificadas no smoke (VAL-04, VAL-05) ou decididas pelo dono antes do merge em `main`.

---

## User Stories

### P1: Funil e abandono no navegador ⭐ MVP

**User Story**: Como gerente comercial, quero ver em que etapa os visitantes desistem, para saber onde otimizar a conversão.

**Why P1**: É o ganho imediato e a pergunta central do pedido ("onde monitorou").

**Acceptance Criteria**:

1. ANL-01: WHERE `NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID` e `NEXT_PUBLIC_APP_URL` estão definidas, the layout raiz SHALL renderizar o script do Umami com `data-website-id`, `data-domains` igual ao hostname de `NEXT_PUBLIC_APP_URL`, `data-exclude-search="true"`, `data-do-not-track="true"` e `data-before-send`.
2. ANL-02: IF `NEXT_PUBLIC_UMAMI_SCRIPT_URL` ou `NEXT_PUBLIC_UMAMI_WEBSITE_ID` está ausente ou vazia THEN the layout SHALL renderizar nenhum script e `track()` SHALL ser no-op sem lançar erro.
3. ANL-03: WHEN o `before-send` recebe um payload cuja `url` começa com `/admin`, `/api` ou `/r/` THEN o `before-send` SHALL cancelar o envio retornando `false`.
4. ANL-04: WHEN `localStorage` contém a chave `diagnos.analytics.optout` THEN o `before-send` SHALL cancelar todo envio do navegador.
5. ANL-05: WHEN o visitante carrega a landing THEN the tracker SHALL registrar a pageview de `/`; WHEN clica no CTA principal THEN the landing SHALL emitir `landing_cta_click`; WHEN foca o primeiro campo do formulário de cadastro pela primeira vez na sessão THEN the landing SHALL emitir `lead_form_started`.
6. ANL-06: IF o cadastro do lead falha com status HTTP 400 ou 409 THEN the landing SHALL emitir `lead_form_error` com `{ status }` e sem mensagem de erro nem valor de campo.
7. ANL-07: WHEN o wizard exibe uma etapa THEN the wizard SHALL emitir `wizard_step_viewed` com `{ step, index }`, onde `step` é `info`, o id da dimensão (`DIMENSION_IDS`), `commercial` ou `consent`.
8. ANL-08: WHEN o lead avança de uma etapa válida THEN the wizard SHALL emitir `wizard_step_completed` com `{ step, index, durationMs }`, sendo `durationMs` o tempo inteiro em ms entre a exibição e o avanço.
9. ANL-09: WHEN o wizard restaura um rascunho do `localStorage` THEN the wizard SHALL emitir `wizard_draft_resumed` com `{ index }`.
10. ANL-10: IF o envio do diagnóstico falha THEN the wizard SHALL emitir `wizard_submit_error` com `{ status }`.

**Independent Test**: Com o Umami local e as variáveis ligadas, percorrer landing e wizard até a etapa 5; a dashboard mostra pageview `/`, `/diagnostico` e os eventos de etapa com a contagem esperada.

---

### P1: Conversão no servidor, sobrevive a adblock ⭐ MVP

**User Story**: Como gerente comercial, quero que cadastro, envio e abertura do relatório sejam contados mesmo com adblock, para o funil refletir a conversão real.

**Why P1**: O público B2B usa adblock; o evento de conversão não pode depender do navegador.

**Acceptance Criteria**:

1. ANL-11: WHEN `createLead` insere um lead novo THEN the lead service SHALL emitir `lead_created` com `id = leadId` e `data = { pais }`.
2. ANL-12: IF `createLead` reutiliza um lead pendente ou rejeita um e-mail concluído (409) THEN the lead service SHALL emitir nenhum evento.
3. ANL-13: WHEN `submitScreener` grava o diagnóstico e leva o lead a `concluido` THEN the screen service SHALL emitir `screener_submitted` com `id = leadId` e `data = { faixa }`, onde `faixa` é o rótulo da faixa de score.
4. ANL-14: IF `submitScreener` cai no honeypot, rejeita reenvio (409) ou falha validação THEN the screen service SHALL emitir nenhum evento.
5. ANL-15: WHEN o worker gera o PDF do relatório THEN the analysis service SHALL emitir `report_generated` com `id = leadId`; WHEN o e-mail ao comercial é enviado THEN the analysis service SHALL emitir `report_email_sent` com `id = leadId`.
6. ANL-16: WHEN `getByToken` valida um token no portal público THEN the portal service SHALL emitir `report_opened` com `id = leadId`; IF o token é inválido, expirado ou revogado THEN the portal service SHALL emitir nenhum evento.
7. ANL-17: WHEN o emissor envia um evento THEN the emitter SHALL fazer `POST` para `<UMAMI_HOST_URL>/api/send` com `type = "event"`, header `User-Agent: DiagnosServer/1.0`, `payload.website`, `payload.hostname` (hostname de `NEXT_PUBLIC_APP_URL`), `payload.url = "/_server/<evento>"`, `payload.name` e `payload.id = leadId`.
8. ANL-18: IF o Umami não responde em 2000 ms, recusa a conexão ou responde fora de 2xx THEN the emitter SHALL resolver sem lançar erro, o fluxo chamador SHALL concluir normalmente e o emissor SHALL registrar um aviso genérico sem `leadId` nem payload.
9. ANL-19: WHERE `ANALYTICS_SERVER_ENABLED` não é `true` ou `UMAMI_HOST_URL`/`UMAMI_WEBSITE_ID` estão ausentes, the emitter SHALL executar nenhuma chamada de rede.

**Independent Test**: Cadastrar um lead e enviar o diagnóstico com o Umami local no ar; os eventos `lead_created` e `screener_submitted` aparecem com o mesmo Distinct ID. Repetir com o Umami desligado: o cadastro e o envio concluem com sucesso.

---

### P1: Jornada por lead identificada só pelo UUID ⭐ MVP

**User Story**: Como gerente comercial, quero ver o que um lead específico fez, sem que nome ou e-mail estejam na ferramenta.

**Why P1**: É o pedido de "quem entrou"; a decisão do dono é ligar a sessão ao `leadId` e nada mais.

**Acceptance Criteria**:

1. ANL-20: WHEN uma página carrega com `leadId` não vazio em `sessionStorage` (`diagnos_lead`) THEN the client SHALL chamar `umami.identify(leadId)` uma vez por carga de página.
2. ANL-21: WHEN o cadastro na landing retorna um `leadId` THEN the landing SHALL chamar `umami.identify(leadId)` antes de redirecionar para `/diagnostico`.
3. ANL-22: IF não há `leadId` em `sessionStorage` THEN the client SHALL chamar `identify` nenhuma vez e a sessão SHALL permanecer anônima.
4. ANL-23: The system SHALL enviar ao Umami, em qualquer evento ou `identify`, somente chaves da allowlist do evento; nome, e-mail, telefone, empresa, cargo, site, CNPJ, frase do negócio e valores de resposta SHALL ser descartados por `sanitizeEventData`.
5. ANL-24: WHEN o gerente abre `/admin/leads/{leadId}` e o link do Umami está configurado THEN the admin SHALL exibir o `leadId` com botão de copiar e um link para a lista de sessões do site no Umami.
6. ANL-25: IF o link do Umami não está configurado THEN the admin SHALL ocultar o link e SHALL manter o `leadId` copiável.

**Independent Test**: Cadastrar um lead, abrir a dashboard do Umami, localizar a sessão pelo Distinct ID copiado da ficha do lead e ver pageviews e eventos dela, sem nome nem e-mail em nenhuma propriedade.

---

### P2: Privacidade e consentimento

**User Story**: Como lead, quero saber o que é medido e por quanto tempo, para decidir se concordo.

**Why P2**: Exigência de transparência (LGPD) antes de ligar a medição em produção; não bloqueia o desenvolvimento.

**Acceptance Criteria**:

1. ANL-26: The system SHALL expor a página pública `/privacidade` com finalidade, ferramenta própria sem cookies, identificador opaco (`leadId`), retenção de 12 e 24 meses, direitos do titular e o e-mail de contato de `src/lib/privacy/copy.ts`.
2. ANL-27: The rodapé (`SiteFooter`) SHALL exibir o link "Privacidade" apontando para `/privacidade`.
3. ANL-28: WHEN o wizard exibe a etapa de consentimento THEN the wizard SHALL exibir a frase de medição de `src/lib/privacy/copy.ts` com link para `/privacidade`.
4. ANL-29: WHEN o wizard envia o diagnóstico THEN the wizard SHALL enviar `consentText` igual ao `aviso_metodologico` do contrato seguido da frase de medição.

**Independent Test**: Abrir `/privacidade` e ver o conteúdo; chegar ao consentimento e ver a frase com o link; enviar e conferir o `consentText` persistido.

---

### P2: Operação: infraestrutura, retenção e exclusão

**User Story**: Como dono, quero um roteiro para subir o Umami, aplicar a retenção e atender um pedido de exclusão, para operar com segurança.

**Why P2**: A infraestrutura é ação do dono; a spec entrega o roteiro e o ambiente local para validar.

**Acceptance Criteria**:

1. ANL-30: The repository SHALL conter `docker-compose.analytics.yml` que sobe Umami e Postgres próprio localmente, com limite de memória do Umami em 400 MB, sem tocar o compose do Supabase.
2. ANL-31: The repository SHALL conter `docs/runbooks/analytics-umami.md` com: variáveis do Umami (`APP_SECRET`, `DATABASE_URL`, `TRACKER_SCRIPT_NAME`, `COLLECT_API_ENDPOINT`, `TRUSTED_PROXIES`), limite de memória, domínio, backup do Postgres, troca da senha padrão, criação das contas dos gerentes, opt-out do time interno, job mensal de retenção e procedimento de exclusão por `leadId`.
3. ANL-32: The runbook SHALL declarar que o SQL de retenção foi conferido contra o schema da versão instalada e SHALL registrar a versão do Umami usada.
4. ANL-33: The `.env.example` SHALL documentar `NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `UMAMI_HOST_URL`, `UMAMI_WEBSITE_ID`, `UMAMI_DASHBOARD_URL` e `ANALYTICS_SERVER_ENABLED`, todas vazias por padrão.

**Independent Test**: Seguir o runbook em uma máquina limpa: o Umami sobe, o site de teste recebe a primeira pageview.

---

### P1: Salvaguardas transversais ⭐ MVP

**User Story**: Como dono, quero que ligar o analytics nunca quebre o produto nem vaze dado.

**Why P1**: A flag desligada é o que torna o merge seguro sem o Umami no ar.

**Acceptance Criteria**:

1. ANL-34: The tracker SHALL não gravar cookie; `document.cookie` SHALL permanecer sem entrada do Umami após uma sessão completa.
2. ANL-35: WHERE `NEXT_PUBLIC_UMAMI_SCRIPT_URL` está definida, the CSP (`Content-Security-Policy-Report-Only`) SHALL incluir a origem desse URL em `script-src` e `connect-src`; IF a variável está ausente THEN the CSP SHALL permanecer idêntica à atual.
3. ANL-36: WHILE as variáveis da feature estão ausentes, the test suite e o smoke local SHALL executar sem script do Umami e sem chamada de rede ao Umami.
4. ANL-37: The system SHALL não criar rota HTTP pública nova; a coleta do navegador vai direto ao domínio do Umami e a do servidor é saída.
5. ANL-38: IF `getAnalyticsConfig()` é chamado com variáveis de feature inválidas (URL malformada) THEN the config SHALL desabilitar a feature e SHALL não lançar erro nem impedir o boot do app.

**Independent Test**: Suite completa e `npm run build` verdes sem nenhuma variável da feature; `grep` do HTML renderizado de `/` não contém `script` do Umami.

---

## Edge Cases

- WHEN o visitante usa adblock THEN the system SHALL continuar a registrar `lead_created`, `screener_submitted` e `report_opened` pelo servidor.
- IF o lead limpa `sessionStorage` no meio do wizard THEN the client SHALL tratar a sessão como anônima até o próximo `leadId` válido.
- IF `leadId` em `sessionStorage` não é um UUID THEN the client SHALL descartar o `identify` sem lançar erro.
- WHEN o mesmo `leadId` recebe `report_generated` duas vezes por reentrega da fila THEN the system SHALL aceitar o evento duplicado (Assumptions).
- IF `umami` ainda não carregou quando `track()` ou `identify` são chamados THEN the client SHALL manter até 20 operações em ordem e SHALL enviá-las quando `window.umami` existir; IF `umami` não carrega em 5000 ms THEN the client SHALL descartar as operações pendentes sem lançar erro.
- IF `NEXT_PUBLIC_APP_URL` está ausente THEN the config SHALL desabilitar o tracker e o emissor.
- WHEN o rascunho restaurado já passou da etapa de perfil THEN the wizard SHALL emitir `wizard_draft_resumed` uma única vez por carga.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| ANL-01 | P1: Funil no navegador | Design | Pending |
| ANL-02 | P1: Funil no navegador | Design | Pending |
| ANL-03 | P1: Funil no navegador | Design | Pending |
| ANL-04 | P1: Funil no navegador | Design | Pending |
| ANL-05 | P1: Funil no navegador | Design | Pending |
| ANL-06 | P1: Funil no navegador | Design | Pending |
| ANL-07 | P1: Funil no navegador | Design | Pending |
| ANL-08 | P1: Funil no navegador | Design | Pending |
| ANL-09 | P1: Funil no navegador | Design | Pending |
| ANL-10 | P1: Funil no navegador | Design | Pending |
| ANL-11 | P1: Conversão no servidor | Design | Pending |
| ANL-12 | P1: Conversão no servidor | Design | Pending |
| ANL-13 | P1: Conversão no servidor | Design | Pending |
| ANL-14 | P1: Conversão no servidor | Design | Pending |
| ANL-15 | P1: Conversão no servidor | Design | Pending |
| ANL-16 | P1: Conversão no servidor | Design | Pending |
| ANL-17 | P1: Conversão no servidor | Design | Pending |
| ANL-18 | P1: Conversão no servidor | Design | Pending |
| ANL-19 | P1: Conversão no servidor | Design | Pending |
| ANL-20 | P1: Jornada por lead | Design | Pending |
| ANL-21 | P1: Jornada por lead | Design | Pending |
| ANL-22 | P1: Jornada por lead | Design | Pending |
| ANL-23 | P1: Jornada por lead | Design | Pending |
| ANL-24 | P1: Jornada por lead | Design | Pending |
| ANL-25 | P1: Jornada por lead | Design | Pending |
| ANL-26 | P2: Privacidade | Design | Pending |
| ANL-27 | P2: Privacidade | Design | Pending |
| ANL-28 | P2: Privacidade | Design | Pending |
| ANL-29 | P2: Privacidade | Design | Pending |
| ANL-30 | P2: Operação | Design | Pending |
| ANL-31 | P2: Operação | Design | Pending |
| ANL-32 | P2: Operação | Design | Pending |
| ANL-33 | P2: Operação | Design | Pending |
| ANL-34 | P1: Salvaguardas | Design | Pending |
| ANL-35 | P1: Salvaguardas | Design | Pending |
| ANL-36 | P1: Salvaguardas | Design | Pending |
| ANL-37 | P1: Salvaguardas | Design | Pending |
| ANL-38 | P1: Salvaguardas | Design | Pending |

**Coverage:** 38 total, 0 mapped to tasks, 38 unmapped ⚠️ (as tasks nascem em `tasks.md`)

---

## Implicit-Requirement Dimensions

| Dimension | Resolution |
| --- | --- |
| Input validation & bounds | ANL-23 (allowlist), ANL-38 (config inválida); strings ≤ 500 e objetos ≤ 50 chaves por limite do Umami, respeitados pelos eventos curtos desta spec |
| Failure / partial-failure | ANL-18, ANL-02, edge case do `umami` não carregado |
| Idempotency / retry / duplicate handling | ANL-12 (sem duplicar `lead_created`), Assumptions (reentrega da fila) |
| Auth boundaries & rate limits | ANL-37: nenhuma rota nova, logo sem rate limit novo; acesso ao Umami por contas criadas pelo dono; spam no `/api/send` aceito (Assumptions) |
| Concurrency / ordering | N/A because os eventos são independentes e o Umami ordena por timestamp |
| Data lifecycle / expiry | Assumptions (retenção 12/24 meses), ANL-31, ANL-32 |
| Observability | ANL-18 registra aviso genérico; a própria dashboard do Umami é a observabilidade da feature |
| External-dependency failure | ANL-18, ANL-19, ANL-35 |
| State-transition integrity | N/A because os eventos saem só depois do commit da transição e nunca a alteram (ANL-12, ANL-14) |

---

## Success Criteria

- [ ] A dashboard do Umami mostra um funil de 16 etapas (landing, cadastro, `info`, 10 dimensões, `commercial`, `consent`, envio) com contagens coerentes em um smoke local
- [ ] Uma sessão de lead é encontrada pelo `leadId` copiado da ficha do admin e não contém nenhum dado pessoal
- [ ] Com o Umami desligado ou as variáveis ausentes, o cadastro, o envio, o worker e o portal funcionam sem erro novo
- [ ] O container do Umami fica abaixo de ~400 MB de RAM no smoke local
