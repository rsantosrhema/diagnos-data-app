# Evidências visuais — landing-redesign

Capturadas em 2026-12-09 com Chrome headless (DevTools Protocol, emulação de dispositivo) contra `npm run dev` em `http://localhost:3010`, HEAD `5ee756f`.

| Arquivo | Tela | Viewport | Observação |
| --- | --- | --- | --- |
| `landing-1280.png` | `/` | 1280×800 | Menu em pílula; hero com animação (quadro intermediário). Título, subtítulo e o campo "Nome completo" visíveis sem rolar (HERO-07) |
| `landing-1280-full.png` | `/` inteira | 1280, página toda | Movimento reduzido: hero, Como funciona, prévia em 5 seções com sumário lateral (PREV-10), estágio em cor sólida e barras sólidas (PORT-02, PORT-05), CTA |
| `landing-1280-lista-pais.png` | `/` com a lista de País aberta | 1280×800 | Painel flutuante com rolagem, sem corte (SEL-01); setas iguais nos 4 campos (SEL-02); legenda da onda em duas linhas (HERO-10) |
| `landing-1100-reduced.png` | `/` | 1100×1000 | Legenda da onda alternada em duas linhas, sem sobreposição (HERO-10) |
| `landing-390.png` | `/` | 390×844 | Celular, botão do menu compacto |
| `landing-390-full.png` | `/` inteira | 390, página toda | Movimento reduzido; sem o sumário lateral da prévia (só a partir de 1024px, PREV-10) |
| `landing-360-reduced.png` | `/` | 360×800 | Movimento reduzido |
| `landing-390-menu-aberto.png` | `/` com o menu aberto | 390×844 | Menu hambúrguer com os 3 links (NAV-03); onda com 01–10 e legenda em texto (HERO-12) |
| `landing-820.png` | `/` | 820×900 | Botão de menu abaixo de 1024px (NAV-03); legenda de 9–11px numa linha e "maior risco" dentro da coluna (HERO-11, HERO-14) |
| `wizard-1280-perfil.png` | `/diagnostico` etapa de perfil | 1280×800 | Lead fictício no `sessionStorage` |
| `wizard-390-perfil.png` | `/diagnostico` etapa de perfil | 390×844 | |
| `wizard-360-perfil.png` | `/diagnostico` etapa de perfil | 360×800 | |
| `admin-login-1280.png` | `/admin` (login) | 1280×800 | |

Rolagem horizontal medida (`document.documentElement.scrollWidth` = `clientWidth`): `/` a 360, 390 e 1280; `/diagnostico` a 360, 390 e 1280. Nenhuma. Varredura de elementos que passam da borda direita a 360 e 390 (sem contar o recorte do `body`): nenhum.

Não capturado aqui (exige sessão de gerente ou lead com relatório no Supabase local): `/admin` logado, `/admin/fila`, `/admin/leads/[leadId]` e `/r/[token]`. Cobertos pelos testes de componente do portal e do admin; conferência visual fica com o dono.
