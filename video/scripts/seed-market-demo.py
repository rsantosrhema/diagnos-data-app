#!/usr/bin/env python3
"""Grava no Supabase LOCAL (Docker) uma análise de mercado FICTÍCIA para o lead do vídeo (ana.souza@exemplo.com),
para o relatório público (/r/[token]) mostrar "Concorrentes diretos" e "Referências de mercado" na captura.
Todos os nomes são inventados ("... Exemplo"), sem URLs. Nunca rode contra produção.
  python3 scripts/seed-market-demo.py"""
import json, subprocess
DB = "supabase_db_diagnos-data-app"
EMAIL = "ana.souza@exemplo.com"
def psql(sql):
    return subprocess.run(["docker", "exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1"],
                          input=sql, capture_output=True, text=True, check=True).stdout.strip()
lead = psql(f"select id from public.leads where email = '{EMAIL}' order by created_at desc limit 1;")
assert lead, "lead fictício não encontrado no banco local"
analysis = {
  "resumo": "Rede de utilidades domésticas com base técnica sólida, mas com indicadores comerciais e financeiros que não batem entre si; os concorrentes diretos já tratam dado de cliente e estoque como ativo.",
  "dores": [
    {"dimensao_id": "d04", "dimensao": "Qualidade de Dados", "dor": "Receita do mês diverge entre comercial e financeiro, sem regra única de fechamento.",
     "evidencia_mercado": True, "confianca": 0.8, "nivel_atual": 1,
     "impacto_negocio": "Metas e comissões calculadas sobre números diferentes.", "recomendacao_curta": "Definir a regra de fechamento da receita e um dono para o indicador."},
    {"dimensao_id": "d06", "dimensao": "Dados Mestres e Cadastros", "dor": "Cadastro de clientes separado entre loja física e e-commerce.",
     "evidencia_mercado": True, "confianca": 0.74, "nivel_atual": 3,
     "impacto_negocio": "Impede ver a recompra por família.", "recomendacao_curta": "Unificar o ID de cliente entre os canais."}
  ],
  "contexto_concorrentes": [
    {"nome": "Rede Lar Exemplo", "contexto": "Rede regional de utilidades domésticas com 40 lojas e e-commerce próprio.",
     "diferencial": "Já unificou o cadastro de clientes entre loja física e online."},
    {"nome": "Utilidades Exemplo Online", "contexto": "E-commerce de casa e cozinha com entrega em 24 h nas capitais.",
     "diferencial": "Ajusta preço e reposição com dados de estoque em tempo real."}
  ],
  "referencias_mercado": [
    {"nome": "Marketplace Exemplo", "contexto": "Marketplace nacional de casa e decoração, referência em catálogo.",
     "diferencial": "Governança de dados de produto com donos por categoria."},
    {"nome": "Atacarejo Exemplo", "contexto": "Líder regional em atacado e varejo de bairro.",
     "diferencial": "Indicadores auditáveis por loja publicados todo dia."}
  ],
  "posicionamento_setor": "No varejo de utilidades, os líderes competem por recompra e disponibilidade de estoque; ambos dependem de cadastro e receita confiáveis.",
  "oportunidade_principal": "Fechar a receita em uma regra única e unificar o cliente entre canais antes de investir em IA."
}
insights = {"bullets": [
  {"titulo": "Receita sem regra única", "texto": "Comercial e financeiro fecham o mês com números diferentes; a IA aprenderia o conflito.", "prioridade": "alta", "dimensao_ids": ["d04"]},
  {"titulo": "Cliente partido em dois", "texto": "Loja e e-commerce não compartilham o cadastro; concorrentes diretos já unificaram.", "prioridade": "media", "dimensao_ids": ["d06"]},
  {"titulo": "Base técnica pronta", "texto": "A arquitetura comporta a próxima etapa: o gargalo é governança, não tecnologia.", "prioridade": "baixa", "dimensao_ids": ["d03"]}
]}
a, i = json.dumps(analysis, ensure_ascii=False), json.dumps(insights, ensure_ascii=False)
psql(f"""delete from public.market_insights where lead_id = '{lead}';
insert into public.market_insights (lead_id, research, analysis, insights, sources, status, completed_at)
values ('{lead}', '{{}}'::jsonb, $j${a}$j$::jsonb, $j${i}$j$::jsonb, '[]'::jsonb, 'analisado', now());""")
print("ok", lead, psql(f"select status from public.market_insights where lead_id = '{lead}';"))
