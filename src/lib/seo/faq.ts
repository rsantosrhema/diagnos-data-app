export type FaqLink = {
  href: "/metodologia" | "/privacidade";
  label: string;
};

export type FaqPart = string | FaqLink;

export type FaqItem = {
  id: string;
  question: string;
  answer: readonly FaqPart[];
};

export const LANDING_FAQ: readonly FaqItem[] = [
  {
    id: "oq-e-maturidade",
    question: "O que é maturidade de dados?",
    answer: [
      "Maturidade de dados é o quanto uma empresa trata seus dados como um ativo gerenciado: com responsáveis definidos, qualidade medida, sistemas integrados, segurança e uso nas decisões. O Diagnos mede isso em 10 dimensões e classifica a empresa em uma de cinco faixas, de Inicial a Otimizado.",
    ],
  },
  {
    id: "tempo",
    question: "Quanto tempo leva?",
    answer: [
      "O cadastro leva menos de 1 minuto e o questionário, menos de 10 minutos. São perguntas de múltipla escolha sobre as práticas de dados da sua empresa.",
    ],
  },
  {
    id: "gratuito",
    question: "O diagnóstico é gratuito?",
    answer: ["Sim. O questionário e o relatório são gratuitos e sem compromisso."],
  },
  {
    id: "dama-dmbok",
    question: "O que é o DAMA-DMBOK?",
    answer: [
      "O DAMA-DMBOK2 é o guia de referência da DAMA International para gestão de dados. O índice do Diagnos se baseia nas áreas de conhecimento dele e na avaliação de maturidade do capítulo 15. ",
      { href: "/metodologia", label: "Veja a metodologia" },
    ],
  },
  {
    id: "o-que-recebo",
    question: "O que eu recebo?",
    answer: [
      "Um relatório executivo com o nível da empresa em cada dimensão, a faixa geral, os principais riscos, o que priorizar e como empresas do seu setor usam dados.",
    ],
  },
  {
    id: "dados",
    question: "Como meus dados são usados?",
    answer: [
      "As respostas servem para gerar o seu diagnóstico e o relatório, e para o contato do time da Rhema Data. Nenhum dado é enviado a terceiros de publicidade, e você pode pedir acesso, correção ou exclusão a qualquer momento, conforme a LGPD. ",
      { href: "/privacidade", label: "Política de privacidade" },
    ],
  },
];
