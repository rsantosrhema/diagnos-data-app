# ADR-013: Analytics de funil e jornada com Umami self-hosted

- **Data**: 2026-12-21
- **Status**: Aceito
- **Decisores**: Rafael (tech lead), time comercial
- **Tags**: analytics, privacidade, LGPD, Umami, funil, jornada, self-hosted

## Contexto e Declaração do Problema

O Diagnos não mede nada: ninguém sabe quantos visitantes chegam à landing, em que etapa do wizard os leads desistem, nem se o lead abriu o relatório compartilhado. O time comercial decide sem dado de comportamento. A necessidade é enxergar o funil completo (landing → cadastro → perfil → 10 dimensões → pergunta comercial → consentimento → envio) e a jornada de cada lead, sem enviar dado pessoal à ferramenta.

Restrições do problema:

- **Privacidade e LGPD:** a ferramenta não pode receber nome, e-mail, telefone, empresa, cargo, site, CNPJ, frase do negócio nem respostas do questionário. O único elo com o lead no analytics pode ser o `leadId` (UUID já existente, opaco).
- **RAM do servidor:** a folga real é de ~1 GB; a ferramenta precisa caber em ~400 MB com o Postgres próprio.
- **Conversão não pode depender do navegador:** parte do público B2B usa adblock; os eventos de conversão precisam sair do servidor.
- **Desligado por padrão:** sem as variáveis de ambiente, o app tem que se comportar exatamente como hoje (zero script, zero chamada de rede, zero cookie) e o merge não pode depender de infraestrutura no ar.
- **Sem rota pública nova no app:** a coleta do navegador vai direto ao domínio do analytics e a do servidor é saída HTTP; o app não ganha endpoint nem rate limit novo.
- **Operação simples:** o dono provisiona e opera; o painel do gerente continua sendo o admin do app, com um link para a dashboard do Umami.

## Drivers da Decisão

- Funil com contagem por etapa e sessão por lead consultável pelo `leadId`.
- Nenhum dado pessoal na ferramenta de analytics, por construção (allowlist de dados por evento).
- Eventos de conversão emitidos depois do commit, sem nunca alterar nem atrasar o fluxo do lead.
- Consumo baixo e previsível de memória (~400 MB), com Postgres já conhecido pela equipe.
- Licença aberta, self-hosted, sem custo por evento e sem enviar dados a terceiros de publicidade.
- Adiar recursos pesados (session replay, heatmap, captura de erros, Core Web Vitals) para outra spec.

## Opções Consideradas

1. **Plausible CE self-hosted** — cookieless e leve, mas sem jornada por usuário: não dá para abrir a sequência de páginas e eventos de um lead específico pelo `leadId`. Atenderia só o funil agregado, não o pedido de "quem entrou".
2. **Matomo self-hosted** — completo, porém mais pesado para operar (PHP + MySQL e mais memória) e os recursos avançados ficam em plugins pagos. Complexidade desproporcional a um funil de 16 etapas.
3. **Rybbit ou OpenPanel self-hosted** — interfaces modernas, mas dependem de ClickHouse, um banco analítico separado que consome RAM no limite da folga do servidor (~1 GB) e adiciona mais um componente para operar e fazer backup.
4. **PostHog self-hosted** — rico em session replay, experimentos e feature flags, mas consome vários GB de RAM; a versão cloud enviaria dados a terceiro. Inviável na folga de memória e maior do que a fase pede.
5. **Umami self-hosted (MIT) com Postgres próprio e limite de 400 MB** — cookieless, leve, suporta `identify`/Distinct ID (`umami.identify`, a partir da 3.4) e coleta por `POST /api/send` com `payload.id`; fixado em tag ≥ 3.4 (usado 3.5.1, que exige `APP_SECRET`). Sem retenção nativa, resolvida por job SQL do dono.

**Decisão: opção 5.**

## Resultado da Decisão

- **Ferramenta:** Umami self-hosted (tag fixa `3.5.1`), com Postgres próprio, `mem_limit` de 400 MB, domínio próprio com HTTPS e `TRACKER_SCRIPT_NAME`/`COLLECT_API_ENDPOINT` renomeados para reduzir blocklists. Provisionamento no Coolify é ação do dono pelo runbook `docs/runbooks/analytics-umami.md`.
- **Distinct ID único:** só o `leadId`. O navegador chama `umami.identify(leadId)` (e `LeadIdentity` repete na carga quando há `leadId` no `sessionStorage`) e o servidor envia `payload.id = leadId`. Nenhum outro identificador é enviado ao Umami; a junção com nome e empresa acontece só no Supabase.
- **Allowlist por evento:** `src/lib/analytics/events.ts` define um schema Zod `.strict()` por evento e `sanitizeEventData` descarta tudo o que não está na lista. Nem valores de campo, nem frase do negócio, nem respostas saem do app.
- **Eventos do navegador:** `landing_cta_click`, `lead_form_started`, `lead_form_error`, `wizard_step_viewed`, `wizard_step_completed`, `wizard_draft_resumed` e `wizard_submit_error`. A guarda `data-before-send` cancela `/admin`, `/api`, `/r/` e o opt-out do time interno (`localStorage` `diagnos.analytics.optout`).
- **Conversão no servidor:** `lead_created`, `screener_submitted`, `report_generated`, `report_email_sent` e `report_opened` saem de `createAnalyticsEmitter` depois do commit, em fire-and-forget com `POST` para `UMAMI_HOST_URL/api/send`, `User-Agent: DiagnosServer/1.0`, `url: /_server/<evento>` e teto de 2000 ms. Falha do Umami degrada sem erro e sem alterar o fluxo. `/r/<token>` só emite `report_opened` pelo servidor, nunca pelo navegador, porque o token é credencial (AD-010).
- **Opcional e desligado por padrão:** as seis variáveis (`NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `UMAMI_HOST_URL`, `UMAMI_WEBSITE_ID`, `UMAMI_DASHBOARD_URL`, `ANALYTICS_SERVER_ENABLED`) nascem vazias. Sem elas, nenhum script é renderizado, nenhuma chamada de rede é feita e a CSP não muda; `getAnalyticsConfig()` nunca lança e desliga só a parte afetada quando falta ou está inválido.
- **Sem rota HTTP nova no app:** o tracker fala direto com o domínio do Umami e o emissor é saída do servidor; não há migration no Supabase.
- **Retenção em dois estágios, pelo dono:** como o Umami não tem retenção nativa, uma Coolify Scheduled Task mensal roda o SQL do runbook: aos 12 meses remove `distinct_id` e os dados de sessão (`session_link`, `session_data`); aos 24 meses apaga os eventos (`website_event`), o que os referencia (`event_data`, `revenue`, `heatmap_event`, `session_replay`, `error_event`) e as sessões antigas sem eventos. O SQL é conferido contra o schema da versão instalada antes de agendar.
- **Exclusão por pedido do titular:** procedimento manual no runbook pelo `leadId` (sessões ligadas por `session.distinct_id` e `session_link`, eventos e dados associados) mais a remoção do lead no Supabase, pois o app não tem rotina de exclusão de lead.

## Consequências

### Positivas

- Funil de 16 etapas visível na dashboard do Umami e jornada de cada lead consultável pelo `leadId` copiado da ficha no admin.
- Eventos de conversão sobrevivem a adblock porque saem do servidor; analytics não é ponto de falha do cadastro, envio, worker nem portal.
- Nenhum dado pessoal chega à ferramenta: a allowlist é validada por schema no boundary, não por revisão manual.
- Sem cookie, sem banner de consentimento e sem custo por evento; RAM limitada a 400 MB e banco já conhecido (Postgres).
- Merge seguro antes de provisionar: flag desligada por padrão mantém o app idêntico ao de hoje.
- Nenhuma rota, migration ou rate limit novo; menos superfície de ataque.

### Negativas

- Dois logins separados: o Umami tem contas próprias de gerente, sem integração com `MANAGER_EMAILS` (ação manual do dono).
- Retenção, exclusão por titular e backup são procedimentos manuais/agendados pelo dono; o Umami não tem retenção nativa nem exclusão de lead no admin do app.
- `NEXT_PUBLIC_*` entram no bundle no build: mudar as variáveis do tracker exige variável de build e runtime no Coolify e redeploy.
- `report_generated` e `report_email_sent` podem duplicar se o job da fila for reentregue; a análise considera sessões distintas.
- A RAM precisa ser observada; a escolha da ferramenta volta à mesa se o container passar de ~400 MB.
- O texto de `/privacidade`, a frase de consentimento e o e-mail de contato (`PRIVACY_CONTACT_EMAIL`) aguardam revisão do dono antes do merge em `main`.
- Session replay, heatmap, erros, Core Web Vitals e dashboard dentro do `/admin` ficam fora desta fase.

## Gatilho para rever a decisão

- Se o container do Umami passar de **~400 MB de RAM** em produção (ou o limite de 400 MB causar OOM/restart), reavaliar a escolha da ferramenta (Q7) — as alternativas com ClickHouse ou PostHog não cabem na folga atual; a saída seria outra ferramenta leve ou mover o Umami para infraestrutura com mais memória.
- Se a retenção manual ou a falta de exclusão pelo app virar exigência recorrente, abrir feature própria para exclusão de lead e retenção.

## Links

- [Spec: Monitor de Funil e Jornada (Umami)](../../.specs/features/analytics-funil/spec.md)
- [Design: Monitor de Funil e Jornada (Umami)](../../.specs/features/analytics-funil/design.md)
- [Runbook do Umami](../runbooks/analytics-umami.md)
- [ADR-010: Observabilidade do pipeline de relatórios](010-observabilidade-pipeline-relatorios.md) — token do portal e `report_opened` só pelo servidor
- [ADR-007: Arquitetura em camadas no backend](007-arquitetura-em-camadas-backend.md) — emissão pelos services, sem rota nova
