export function buildLlmsTxt(origin: string): string {
  return [
    "# Diagnos by Rhema Data",
    "",
    "> O Diagnos é um diagnóstico gratuito de maturidade de dados da Rhema Data. Em menos de 10 minutos, avalia a sua empresa em 10 dimensões do DAMA-DMBOK2 e entrega um relatório executivo com o que priorizar, os principais riscos e como empresas do seu setor usam dados.",
    "",
    "## Páginas públicas",
    "",
    `- [Início](${origin}/): o que é o Diagnos e o formulário de diagnóstico.`,
    `- [Metodologia](${origin}/metodologia): as 10 dimensões avaliadas, a escala de níveis, as faixas de maturidade e o aviso metodológico.`,
    `- [Privacidade](${origin}/privacidade): o que é medido no site, os prazos de retenção e como exercer os direitos previstos na LGPD.`,
    "",
    "## Organização",
    "",
    "- [Rhema Data](https://rhemadata.com): empresa responsável pelo Diagnos.",
    "",
  ].join("\n");
}
