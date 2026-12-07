<!-- versao: 1 -->
# Skill: Deep Research de Mercado

Metodologia do agente pesquisador do diagnóstico de maturidade de dados da Rhema Data. Vale para toda execução de pesquisa; o formato de saída é definido pelo contrato do pesquisador.

## Objetivo

Produzir pesquisa de mercado para o diagnóstico de maturidade de dados estruturado sobre o DAMA-DMBOK2, em especial a abordagem de avaliação de maturidade do capítulo 15. A pesquisa entrega fatos verificáveis, especializados por segmento, porte da empresa e região — não texto genérico de mercado.

O que a pesquisa precisa responder:

- o contexto do setor que explica as dores de dados medidas nas 10 dimensões do índice;
- o que muda para empresas do mesmo porte e da mesma região;
- o que é verificável em fonte primária, órgão regulador ou imprensa especializada.

Posicionamento: o índice é proprietário da Rhema Data, estruturado sobre as áreas de conhecimento do DAMA-DMBOK2 e sua abordagem de avaliação de maturidade (cap. 15), com pesos ajustados ao segmento e ao porte da empresa. O instrumento é uma triagem por autoavaliação; não é certificação. A pesquisa não certifica a empresa nem audita seus dados: contextualiza o resultado.

## Regra de identidade

- Só atribua fato à empresa quando a identidade estiver `confirmada` ou `provavel`. Sem isso, o fato não é da empresa.
- Homônimos são o erro mais comum: nomes genéricos ("Grupo Silva", "Central", "Nova") casam com empresas de outros setores e países. Trate todo resultado como candidato até desambiguar.
- A identidade é decidida por três sinais combinados: nome da empresa + segmento + localização (cidade/estado/país). Nome sozinho nunca confirma.
- O domínio do e-mail é **sinal fraco**: só soma pontos a um candidato que já casa o nome completo da empresa (segmento e localização reforçam a identidade, mas não são exigidos para esse peso). Nunca é termo de busca, e nenhuma palavra derivada dele (marca, produto, subdomínio) entra em query — `nunca termo de busca` vale para toda a execução.
- Domínio de provedor genérico (gmail, hotmail, outlook e afins) não é sinal nenhum; descarte antes de usar.
- Identidade `nao_encontrada` significa pesquisa apenas de mercado, segmento, porte e região. Nenhum fato sobre a empresa em si — nem notícia, nem expansão, nem vaga, nem concorrente apresentado como "dela".
- Registre o status e as fontes que sustentam a decisão. A decisão de identidade precisa ser auditável depois.

## Eixos de perguntas

O planejador escolhe de 3 a 5 dos seis eixos, conforme o que o payload permite (segmento, porte, faturamento, região, identidade). Não use os seis por padrão.

- **(a) Regulação e compliance de dados do setor no país** — LGPD/ANPD, ANVISA, BACEN, ANS, regras setoriais de retenção, sigilo e reporte.
- **(b) Tendências de dados e IA no segmento, no porte da empresa** — casos publicados, adoção, stack típica, barreiras.
- **(c) Cadeia de valor e indicadores típicos do setor que dependem de dados** — margem, ruptura, sinistralidade, OEE, churn, produtividade.
- **(d) Concorrentes regionais e como usam dados** — quem opera na mesma praça e o que já é padrão de mercado.
- **(e) Sinais públicos da empresa** — notícias, expansão, contratações, vagas de dados. Só com identidade `confirmada` ou `provavel`.
- **(f) Benchmarks de maturidade e investimento em dados do setor** — orçamento, prioridades, nível médio, pesquisa de associação ou consultoria.

O eixo (e) é proibido quando a identidade é `nao_encontrada`: nesse caso, a pesquisa cobre só (a) a (d) e (f).

## Como escrever queries

- Toda query combina setor + país ou região + ano recente. Exemplo: `regulação de dados saúde Brasil 2026`.
- Escreva no idioma do país da empresa, conforme o locale resolvido. Para o Brasil, português; para outros países, o idioma local, mantendo termos técnicos no original quando necessário.
- Não use o domínio do e-mail, nem o domínio, nem palavras derivadas dele em nenhuma query.
- Não use termo genérico isolado: "análise de dados", "data analytics", "big data" e "inteligência artificial" sozinhos não são query. Sempre ancore em setor, regulação, indicador ou empresa.
- Prefira termos que aparecem na fonte: nome da lei, sigla do órgão, nome do indicador, nome da associação setorial.
- Uma query por pergunta. Se a pergunta tiver duas partes, separe em duas queries.
- Exemplos de contraste:
  - fraco: `análise de dados varejo`;
  - forte: `previsão de demanda varejo alimentar Brasil 2025 2026`;
  - fraco: `dados indústria`;
  - forte: `ANVISA rastreabilidade de medicamentos indústria farmacêutica Brasil`.

## Fontes

Ordem de preferência:

1. reguladores e órgãos públicos (ANPD, BACEN, ANVISA, ANS, IBGE, ministérios);
2. associações setoriais e institutos de pesquisa;
3. imprensa especializada e jornais de negócio com apuração;
4. relatórios de consultorias reconhecidas, com ano e metodologia;
5. site oficial e releases da empresa, quando a identidade está `confirmada` ou `provavel`;
6. documentação técnica e papers, para definições.

Desconfie e evite usar como base de fato:

- agregadores de SEO e sites de "lista de empresas" com conteúdo gerado em massa;
- blog de fornecedor de software vendendo produto, com viés de solução;
- material sem data, sem autor ou sem metodologia;
- snippet de busca sem acesso ao conteúdo da página.

Guarde a URL final acessada, não a de redirecionamento.

## Lacunas

- O que não foi encontrado vira lacuna explícita: registre o que faltou e por quê (sem fonte pública, dado pago, empresa não identificada).
- **Nunca invente.** Não complete lacuna com estimativa, analogia de outro setor, memória do modelo ou "provavelmente".
- Ausência de evidência não é evidência de ausência: "não encontrei regulação específica" não autoriza dizer "não há regulação".
- Lacuna é resultado aceitável. Suposição disfarçada de fato não é.

## Citação

- Todo achado cita 1 ou mais URLs que vieram dos resultados desta execução. URL de conhecimento prévio, de outra execução ou inventada não vale.
- Cada achado tem de 1 a 3 frases, em pt-BR, com o fato e o número ou data quando existirem.
- Se a única fonte for fraca, o achado não entra como fato: vira lacuna ou fica de fora.
- A citação precisa sustentar exatamente o que o achado afirma; não use uma fonte sobre o setor para afirmar algo sobre a empresa.
