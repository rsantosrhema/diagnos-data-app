# Runbook — Umami (analytics do Diagnos)

Roteiro para o dono provisionar, operar e desligar o Umami. Toda ação em produção — Coolify, DNS, Postgres, backup, contas e agendamentos — é do dono; o agente não executa nada em produção.

**Versão conferida:** Umami **3.5.1** (`docker.umami.is/umami-software/umami:3.5.1`) com `postgres:16-alpine`. O SQL de retenção e de exclusão deste runbook foi executado contra o schema real dessa versão no banco local (tabelas `session`, `session_link`, `session_data`, `website_event`, `event_data`, `revenue`, `heatmap_event`, `session_replay`, `session_replay_saved`, `error_event` e `error_issue`), em transações revertidas com dados de exemplo. Se a tag da imagem mudar, confira o schema antes de rodar: `psql -U umami -d umami -c '\dt'` e `\d <tabela>`.

**RAM medida no ensaio local:** `docker stats --no-stream` no container `umami` deu **169.2 MiB / 400 MiB** (`42.29%`) depois de receber eventos de teste. O limite do compose é 400 MB (`mem_limit: 400m`). Se o consumo passar de ~400 MB, reveja a escolha da ferramenta (ADR-013).

---

## 1. Pré-requisitos

- Acesso ao Coolify e ao DNS do domínio que hospeda o Umami (ex.: `analytics.rhemadata.com`).
- Domínio com certificado HTTPS (Let's Encrypt pelo Coolify).
- `APP_SECRET` gerado para o Umami (`openssl rand -hex 32`) e senha própria do Postgres do Umami — nunca reutilize senha ou banco do Supabase.
- Decisão do dono para o domínio e para os nomes de `TRACKER_SCRIPT_NAME` e `COLLECT_API_ENDPOINT`.
- No local: Docker e Docker Compose.

## 2. Subir local

O compose local usa porta `3010` e não toca o compose do Supabase.

```bash
# Defina os segredos locais uma vez nesta sessão do shell; os comandos abaixo reutilizam os mesmos valores.
export UMAMI_APP_SECRET=$(openssl rand -hex 32)
export UMAMI_DB_PASSWORD=local-only
docker compose -f docker-compose.analytics.yml up -d
```

- Umami: `http://localhost:3010`. Postgres do Umami: sem porta publicada, volume nomeado `umami-db-data`.
- O serviço `umami` tem `mem_limit: 400m` e `DISABLE_BOT_CHECK: "true"`. O filtro de bots padrão do Umami casa `server` no `User-Agent`; como o emissor do servidor envia `User-Agent: DiagnosServer/1.0` (ANL-17), sem essa variável os eventos do servidor são descartados. `/api/send` é público por desenho (spam aceito; `data-domains` limita o tracker legítimo).
- Acompanhe a subida (as migrations rodam sozinhas, na mesma sessão do shell):

```bash
docker compose -f docker-compose.analytics.yml logs umami --tail 40
```

- Primeiro acesso local: usuário `admin`, senha `umami`. Não use essa senha em produção.
- Para derrubar e apagar o volume de teste (na mesma sessão do shell):

```bash
docker compose -f docker-compose.analytics.yml down -v
```

## 3. Provisionar no Coolify (produção)

Crie um Postgres exclusivo do Umami e um serviço Umami (pode partir do `docker-compose.analytics.yml`), ambos com **tag fixa** (`docker.umami.is/umami-software/umami:3.5.1` e `postgres:16-alpine`). Não compartilhe o Postgres com o app nem com o Supabase.

### Variáveis do serviço Umami

| Variável | Valor / papel |
| --- | --- |
| `APP_SECRET` | Segredo de 32+ caracteres aleatórios (`openssl rand -hex 32`). Obrigatório na 3.5; assina as sessões de login. Trocar o valor desloga todas as contas. |
| `DATABASE_URL` | `postgresql://umami:<UMAMI_DB_PASSWORD>@<servico-postgres>:5432/umami` |
| `DISABLE_BOT_CHECK` | `true` desliga o filtro de bots do Umami. Necessário porque o emissor do servidor envia `User-Agent: DiagnosServer/1.0` (ANL-17), que o filtro padrão descarta por casar `server`. `/api/send` é público por desenho (spam aceito; `data-domains` limita o tracker legítimo). |
| `TRACKER_SCRIPT_NAME` | Nome do script do tracker (sem `/`), ex.: `analytics.js`; aceita lista separada por vírgula. O script fica em `https://<domínio-do-umami>/<nome>`. Sem a variável, vale `script.js`. |
| `COLLECT_API_ENDPOINT` | Caminho alternativo de coleta, ex.: `/analytics/collect`. O Umami reescreve o endpoint do tracker para esse caminho e o serve como alias de `/api/send`. **O emissor do servidor sempre chama `UMAMI_HOST_URL` + `/api/send`** (`src/lib/analytics/config.ts`), então não bloqueie `/api/send` no proxy. Sem a variável, vale `/api/send`. |
| `TRUSTED_PROXIES` | IPs ou CIDRs do proxy do Coolify (ex.: `10.0.0.0/8,172.16.0.0/12`, conforme a rede do servidor), para o Umami ler o IP real do visitante no `X-Forwarded-For`. Sem isso, todos os acessos aparecem com o IP do proxy. |

- **Memória:** configure `mem_limit: 400m` no serviço Umami (igual ao compose local) e `DISABLE_BOT_CHECK=true` (ver tabela acima e §2).
- **Domínio:** aponte `analytics.<seu-dominio>` para o Coolify, emita HTTPS e faça proxy para a porta `3000` do container. Nunca publique a porta do Postgres.
- **Backup do Postgres do Umami:** agende backup diário (recurso de backup do Coolify ou `pg_dump`) para armazenamento fora do container e teste uma restauração. Exemplo de dump manual:

```bash
docker exec <container-do-postgres> \
  pg_dump -U umami -d umami -Fc -f /tmp/umami-$(date +%F).dump
```

- **Troque a senha inicial:** faça o primeiro login com `admin`/`umami`, troque a senha em Configurações → Perfil/Segurança e só depois exponha o domínio.
- **Contas dos gerentes:** crie uma conta no Umami para cada gerente (tela de usuários do admin do Umami). O acesso ao Umami tem usuários próprios; não há integração com `MANAGER_EMAILS`.
- **Crie o site** no dashboard do Umami (Websites → Add website): nome `Diagnos Data`, domínio `diagnosdata.rhemadata.com` (no teste local, `localhost`), e copie o **Website ID** (UUID). O mesmo UUID vai em `NEXT_PUBLIC_UMAMI_WEBSITE_ID` e `UMAMI_WEBSITE_ID`.
- **Link da ficha do lead:** `UMAMI_DASHBOARD_URL=https://<domínio-do-umami>/websites/<WEBSITE_ID>/sessions` (lista de sessões do site).

## 4. Variáveis do app no Coolify

As seis variáveis são opcionais e nascem vazias. Sem elas, o app não renderiza script do Umami, não faz chamada de rede e não grava cookie.

| Variável | Uso | Exemplo |
| --- | --- | --- |
| `NEXT_PUBLIC_UMAMI_SCRIPT_URL` | URL completa do tracker no navegador; a origem entra na CSP quando definida. Vazia desliga o tracker. | `https://analytics.<domínio>/analytics.js` |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID` | UUID do site usado pelo tracker. | `<WEBSITE_ID>` |
| `UMAMI_HOST_URL` | Base do Umami para o emissor do servidor (`POST .../api/send`). | `https://analytics.<domínio>` |
| `UMAMI_WEBSITE_ID` | UUID do site usado pelo emissor do servidor. | `<WEBSITE_ID>` |
| `UMAMI_DASHBOARD_URL` | Link exibido na ficha do lead no admin; opcional. | `https://analytics.<domínio>/websites/<WEBSITE_ID>/sessions` |
| `ANALYTICS_SERVER_ENABLED` | `true` liga o emissor do servidor; vazio (ou qualquer outro valor) desliga. | `true` |

No Coolify, cadastre as variáveis **como variáveis de build e de runtime** e faça **redeploy**. `NEXT_PUBLIC_*` são embutidas no bundle no build; sem redeploy a mudança não vale. Mantenha `NEXT_PUBLIC_APP_URL` definida (`https://diagnosdata.rhemadata.com`), pois o domínio do tracker e o `hostname` dos eventos do servidor saem dela.

## 5. Ordem de ligação

1. Suba o Umami no Coolify com HTTPS e `DISABLE_BOT_CHECK=true`, crie o site, copie o Website ID, troque a senha inicial e crie as contas dos gerentes.
2. Defina as seis variáveis do app no Coolify (build **e** runtime).
3. Faça redeploy do app.
4. Confira uma pageview: abra o site em aba anônima, recarregue e veja `/` no dashboard do Umami. Depois percorra landing → diagnóstico → envio → relatório e confira os eventos `lead_created`, `wizard_step_viewed`, `screener_submitted` e `report_opened`.
5. Na ficha do lead no admin, copie o `leadId` e use o link do Umami para achar a sessão pelo Distinct ID.

Se a pageview não aparecer: confira se `NEXT_PUBLIC_UMAMI_SCRIPT_URL` termina com o mesmo nome de `TRACKER_SCRIPT_NAME`, se os dois Website IDs são iguais ao do site e se `ANALYTICS_SERVER_ENABLED=true` com `UMAMI_HOST_URL` correto. Se só os eventos do servidor faltarem, confira se `DISABLE_BOT_CHECK=true` está definido no serviço Umami (o `User-Agent: DiagnosServer/1.0` é descartado pelo filtro de bots padrão).

## 6. Retenção em dois estágios

O Umami não tem retenção nativa. Agende uma **Coolify Scheduled Task mensal** que rode os dois blocos abaixo contra o Postgres do Umami. Diferente da Scheduled Task do worker (`supabase/migrations/0015_worker_cron.sql`), que chama um endpoint HTTP com `curl`, a retenção precisa executar um **comando** — uma chamada HTTP/endpoint do app não executa SQL no Postgres. O cron da Scheduled Task é o que dispara o comando mensalmente, por exemplo:

```bash
docker exec -i <container-do-postgres> \
  psql -U umami -d umami -f /caminho/retention-umami.sql
```

Monte o arquivo `/caminho/retention-umami.sql` (com os dois blocos abaixo) em um volume ou embutido na imagem do container do Postgres, ajustando o caminho ao seu volume; o comando `docker exec` roda de onde a Scheduled Task estiver configurada.

- **Estágio 1 (12 meses):** remove a identificação das sessões antigas (`session_link`, `distinct_id` e `session_data`).
- **Estágio 2 (24 meses):** apaga eventos antigos (`website_event`), seus dados (`event_data`, `revenue`, `heatmap_event`, `session_replay`, `session_replay_saved`, `error_event`, `error_issue`) e as sessões antigas que ficaram sem eventos, e limpa órfãos de `event_data`, `session_link` e `session_data`.
- Os dois são idempotentes e podem rodar juntos todo mês. Antes de automatizar, rode manualmente e, para ensaiar, troque o `COMMIT` final por `ROLLBACK`.
- O bloco traz um `SELECT count(*)` antes de cada `DELETE`/`UPDATE`: confira as contagens antes do `COMMIT`.

### Estágio 1 — 12 meses

```sql
BEGIN;

-- 1. Vínculos distinct_id -> sessão das sessões com mais de 12 meses
SELECT count(*) AS vinculos_12m
FROM session_link
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '12 months'
);

DELETE FROM session_link
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '12 months'
);

-- 2. Dados de sessão das sessões com mais de 12 meses
SELECT count(*) AS dados_sessao_12m
FROM session_data
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '12 months'
)
   OR created_at < now() - interval '12 months';

DELETE FROM session_data
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '12 months'
)
   OR created_at < now() - interval '12 months';

-- 3. Identificação das sessões com mais de 12 meses
SELECT count(*) AS sessoes_a_anonimizar
FROM session
WHERE created_at < now() - interval '12 months'
  AND distinct_id IS NOT NULL;

UPDATE session
SET distinct_id = NULL
WHERE created_at < now() - interval '12 months'
  AND distinct_id IS NOT NULL;

-- Conferência: deve devolver 0 antes do COMMIT
SELECT count(*) AS sessoes_identificadas_12m_restantes
FROM session
WHERE created_at < now() - interval '12 months'
  AND distinct_id IS NOT NULL;

COMMIT;
```

Ensaio local na 3.5.1 (transação revertida, duas sessões antigas identificadas): `vinculos_12m = 2`, `dados_sessao_12m = 3`, `sessoes_a_anonimizar = 2` e `sessoes_identificadas_12m_restantes = 0`; a sessão recente ficou intacta.

### Estágio 2 — 24 meses

```sql
BEGIN;

-- 1. Propriedades dos eventos com mais de 24 meses
SELECT count(*) AS dados_evento_24m
FROM event_data
WHERE website_event_id IN (
  SELECT event_id FROM website_event
  WHERE created_at < now() - interval '24 months'
);

DELETE FROM event_data
WHERE website_event_id IN (
  SELECT event_id FROM website_event
  WHERE created_at < now() - interval '24 months'
);

-- 2. Receitas ligadas a eventos ou sessões com mais de 24 meses
SELECT count(*) AS receitas_24m
FROM revenue
WHERE created_at < now() - interval '24 months'
   OR event_id IN (
     SELECT event_id FROM website_event
     WHERE created_at < now() - interval '24 months'
   )
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

DELETE FROM revenue
WHERE created_at < now() - interval '24 months'
   OR event_id IN (
     SELECT event_id FROM website_event
     WHERE created_at < now() - interval '24 months'
   )
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

-- 3. Heatmaps, replays e erros com mais de 24 meses (recursos hoje desligados no app)
SELECT count(*) AS heatmaps_24m
FROM heatmap_event
WHERE created_at < now() - interval '24 months'
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

DELETE FROM heatmap_event
WHERE created_at < now() - interval '24 months'
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

SELECT count(*) AS replays_salvos_24m
FROM session_replay_saved
WHERE created_at < now() - interval '24 months'
   OR visit_id IN (
     SELECT visit_id FROM website_event
     WHERE created_at < now() - interval '24 months'
   )
   OR visit_id IN (
     SELECT visit_id FROM session_replay
     WHERE session_id IN (
       SELECT session_id FROM session
       WHERE created_at < now() - interval '24 months'
     )
   );

DELETE FROM session_replay_saved
WHERE created_at < now() - interval '24 months'
   OR visit_id IN (
     SELECT visit_id FROM website_event
     WHERE created_at < now() - interval '24 months'
   )
   OR visit_id IN (
     SELECT visit_id FROM session_replay
     WHERE session_id IN (
       SELECT session_id FROM session
       WHERE created_at < now() - interval '24 months'
     )
   );

SELECT count(*) AS replays_24m
FROM session_replay
WHERE created_at < now() - interval '24 months'
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

DELETE FROM session_replay
WHERE created_at < now() - interval '24 months'
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

SELECT count(*) AS erros_24m
FROM error_event
WHERE created_at < now() - interval '24 months'
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

DELETE FROM error_event
WHERE created_at < now() - interval '24 months'
   OR session_id IN (
     SELECT session_id FROM session
     WHERE created_at < now() - interval '24 months'
   );

-- Título de erro guardado em error_issue (sem coluna de sessão/lead): apaga os que ficaram sem nenhum error_event
SELECT count(*) AS issues_sem_eventos_24m
FROM error_issue i
WHERE NOT EXISTS (
  SELECT 1 FROM error_event e WHERE e.issue_id = i.issue_id
);

DELETE FROM error_issue i
WHERE NOT EXISTS (
  SELECT 1 FROM error_event e WHERE e.issue_id = i.issue_id
);

-- 4. Eventos com mais de 24 meses
SELECT count(*) AS eventos_24m
FROM website_event
WHERE created_at < now() - interval '24 months';

DELETE FROM website_event
WHERE created_at < now() - interval '24 months';

-- 5. Vínculos e dados de sessão das sessões com mais de 24 meses
SELECT count(*) AS vinculos_24m
FROM session_link
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '24 months'
);

DELETE FROM session_link
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '24 months'
);

SELECT count(*) AS dados_sessao_24m
FROM session_data
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '24 months'
)
   OR created_at < now() - interval '24 months';

DELETE FROM session_data
WHERE session_id IN (
  SELECT session_id FROM session
  WHERE created_at < now() - interval '24 months'
)
   OR created_at < now() - interval '24 months';

-- 6. Sessões com mais de 24 meses que ficaram sem eventos
SELECT count(*) AS sessoes_sem_eventos_24m
FROM session s
WHERE s.created_at < now() - interval '24 months'
  AND NOT EXISTS (
    SELECT 1 FROM website_event e WHERE e.session_id = s.session_id
  );

DELETE FROM session s
WHERE s.created_at < now() - interval '24 months'
  AND NOT EXISTS (
    SELECT 1 FROM website_event e WHERE e.session_id = s.session_id
  );

-- 7. Órfãos de execuções anteriores (o Umami usa relationMode = "prisma", sem FKs no banco)
SELECT count(*) AS dados_evento_orfaos
FROM event_data d
WHERE NOT EXISTS (
  SELECT 1 FROM website_event e WHERE e.event_id = d.website_event_id
);

DELETE FROM event_data d
WHERE NOT EXISTS (
  SELECT 1 FROM website_event e WHERE e.event_id = d.website_event_id
);

SELECT count(*) AS vinculos_orfaos
FROM session_link l
WHERE NOT EXISTS (
  SELECT 1 FROM session s WHERE s.session_id = l.session_id
);

DELETE FROM session_link l
WHERE NOT EXISTS (
  SELECT 1 FROM session s WHERE s.session_id = l.session_id
);

SELECT count(*) AS dados_sessao_orfaos
FROM session_data d
WHERE NOT EXISTS (
  SELECT 1 FROM session s WHERE s.session_id = d.session_id
);

DELETE FROM session_data d
WHERE NOT EXISTS (
  SELECT 1 FROM session s WHERE s.session_id = d.session_id
);

COMMIT;
```

Ensaio local na 3.5.1 (transação revertida, duas sessões antigas, uma recente, uma `error_issue` compartilhada entre evento antigo e recente, uma `error_issue` só com evento antigo, uma `error_issue` vazia, um `session_replay_saved` ligado a visita antiga e órfãos de `event_data`, `session_link` e `session_data`): `dados_evento_24m = 2`, `receitas_24m = 1`, `heatmaps_24m = 1`, `replays_salvos_24m = 1`, `replays_24m = 2`, `erros_24m = 2`, `issues_sem_eventos_24m = 2`, `eventos_24m = 2`, `vinculos_24m = 2`, `dados_sessao_24m = 2`, `sessoes_sem_eventos_24m = 2`, `dados_evento_orfaos = 1`, `vinculos_orfaos = 1`, `dados_sessao_orfaos = 1`; a sessão, os eventos, a `error_issue` compartilhada, o replay salvo e os vínculos/dados de sessão recentes permaneceram.

## 7. Exclusão por pedido do titular (por `leadId`)

O app não tem rotina de exclusão de lead. Atenda o pedido manualmente:

1. Copie o `leadId` (UUID) na ficha do lead no admin.
2. Rode o bloco abaixo no Postgres do Umami, trocando `<LEAD_ID>` pelo UUID (é o único ponto a editar; o `::uuid` recusa valor inválido). O bloco apaga sessões, eventos e dados associados a esse `Distinct ID`, inclusive pelas sessões ligadas em `session_link` ou identificadas só em `session_data.distinct_id`, além de replays salvos (`session_replay_saved`) e títulos de erro (`error_issue`) que ficarem sem eventos.
3. Confira as contagens antes do `COMMIT`; as conferências finais devem devolver 0.
4. No Supabase, remova também o lead e os dados derivados (respostas, diagnóstico, insights e arquivos do relatório) conforme o procedimento do dono.
5. Registre data, `leadId` e responsável pelo atendimento.

```sql
BEGIN;

-- Troque <LEAD_ID> pelo UUID do lead do pedido (único ponto a editar).
CREATE TEMP TABLE lead_alvo ON COMMIT DROP AS
SELECT '<LEAD_ID>'::uuid::text AS id;

CREATE TEMP TABLE alvo_sessoes ON COMMIT DROP AS
SELECT session_id FROM session WHERE distinct_id = (SELECT id FROM lead_alvo)
UNION
SELECT session_id FROM session_link WHERE distinct_id = (SELECT id FROM lead_alvo)
UNION
SELECT session_id FROM session_data WHERE distinct_id = (SELECT id FROM lead_alvo);

CREATE TEMP TABLE alvo_eventos ON COMMIT DROP AS
SELECT event_id FROM website_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

CREATE TEMP TABLE alvo_issues ON COMMIT DROP AS
SELECT DISTINCT issue_id FROM error_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS sessoes_alvo
FROM session WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS dados_evento_alvo
FROM event_data WHERE website_event_id IN (SELECT event_id FROM alvo_eventos);

DELETE FROM event_data
WHERE website_event_id IN (SELECT event_id FROM alvo_eventos);

SELECT count(*) AS receitas_alvo
FROM revenue
WHERE event_id IN (SELECT event_id FROM alvo_eventos)
   OR session_id IN (SELECT session_id FROM alvo_sessoes);

DELETE FROM revenue
WHERE event_id IN (SELECT event_id FROM alvo_eventos)
   OR session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS heatmaps_alvo
FROM heatmap_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

DELETE FROM heatmap_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS replays_salvos_alvo
FROM session_replay_saved
WHERE visit_id IN (
  SELECT visit_id FROM website_event
  WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
)
   OR visit_id IN (
  SELECT visit_id FROM session_replay
  WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
);

DELETE FROM session_replay_saved
WHERE visit_id IN (
  SELECT visit_id FROM website_event
  WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
)
   OR visit_id IN (
  SELECT visit_id FROM session_replay
  WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
);

SELECT count(*) AS replays_alvo
FROM session_replay
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

DELETE FROM session_replay
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS erros_alvo
FROM error_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

DELETE FROM error_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

-- Título de erro guardado em error_issue (sem coluna de sessão/lead): apaga os issues do alvo que ficaram sem nenhum error_event
SELECT count(*) AS issues_alvo_sem_eventos
FROM error_issue i
WHERE i.issue_id IN (SELECT issue_id FROM alvo_issues)
  AND NOT EXISTS (
    SELECT 1 FROM error_event e WHERE e.issue_id = i.issue_id
  );

DELETE FROM error_issue i
WHERE i.issue_id IN (SELECT issue_id FROM alvo_issues)
  AND NOT EXISTS (
    SELECT 1 FROM error_event e WHERE e.issue_id = i.issue_id
  );

SELECT count(*) AS dados_sessao_alvo
FROM session_data
WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
   OR distinct_id = (SELECT id FROM lead_alvo);

DELETE FROM session_data
WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
   OR distinct_id = (SELECT id FROM lead_alvo);

SELECT count(*) AS vinculos_alvo
FROM session_link
WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
   OR distinct_id = (SELECT id FROM lead_alvo);

DELETE FROM session_link
WHERE session_id IN (SELECT session_id FROM alvo_sessoes)
   OR distinct_id = (SELECT id FROM lead_alvo);

SELECT count(*) AS eventos_alvo
FROM website_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

DELETE FROM website_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS sessoes_alvo_restantes
FROM session
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

DELETE FROM session
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

-- Conferência: deve devolver 0 antes do COMMIT
SELECT count(*) AS eventos_restantes
FROM website_event
WHERE session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS sessoes_restantes
FROM session
WHERE distinct_id = (SELECT id FROM lead_alvo)
   OR session_id IN (SELECT session_id FROM alvo_sessoes);

SELECT count(*) AS issues_restantes
FROM error_issue i
WHERE i.issue_id IN (SELECT issue_id FROM alvo_issues)
  AND NOT EXISTS (
    SELECT 1 FROM error_event e WHERE e.issue_id = i.issue_id
  );

COMMIT;
```

Ensaio local na 3.5.1 com o lead `11111111-1111-4111-8111-111111111111` (transação revertida): 3 sessões (uma pelo `session.distinct_id`, uma só por `session_data.distinct_id` e uma por `session_link`), 4 eventos, 4 `event_data`, 1 `revenue`, 1 `heatmap_event`, 2 `session_replay_saved`, 1 `session_replay`, 2 `error_event`, 1 `error_issue` sem eventos, `session_data` e `session_link` do alvo foram apagados; a `error_issue` compartilhada com outro lead e as sessões dos outros leads ficaram intactas.

## 8. Opt-out do time interno

No navegador, na origem do app, rode no console:

```js
localStorage.setItem("diagnos.analytics.optout", "1");
```

Recarregue a página. A guarda `before-send` cancela os envios do navegador para quem tem essa chave. Para desfazer:

```js
localStorage.removeItem("diagnos.analytics.optout");
```

O opt-out vale para o tracker do navegador; os eventos de conversão emitidos pelo servidor não leem o `localStorage`.

## 9. Rollback

1. No Coolify, esvazie `NEXT_PUBLIC_UMAMI_SCRIPT_URL` e `ANALYTICS_SERVER_ENABLED` (nas variáveis de build e de runtime).
2. Faça redeploy do app.
3. Confira que o HTML não carrega script do Umami e que o app não faz chamada ao domínio do Umami; a CSP deixa de citar a origem do script.

O rollback não apaga dados: o Umami e o Postgres dele continuam com o histórico, sujeito à retenção da seção 6. Para desligar o Umami, pare o serviço no Coolify; para apagar tudo, remova o volume do Postgres depois do backup.
