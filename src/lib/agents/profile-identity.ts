import type { AgentPayload } from "@/lib/screener/agent-payload";
import type { IdentidadeEmpresa, IdentidadeStatus } from "./types";
import { usableProfile } from "./research-queries";

export function identityFromProfile(payload: AgentPayload): IdentidadeEmpresa | null {
  const perfil = usableProfile(payload);
  if (!perfil) return null;

  const status: IdentidadeStatus =
    perfil.identidade.status === "confirmada" ? "confirmada" : "provavel";

  const site = perfil.site;
  const cnpj = perfil.cnpj;
  const nome =
    cnpj?.nome_fantasia ?? cnpj?.razao_social ?? payload.empresa.nome ?? "";

  const sinais: IdentidadeEmpresa["sinais"] = ["perfil", "nome"];
  if (site) sinais.push("site");
  if (cnpj) sinais.push("cnpj");

  const identidade: IdentidadeEmpresa = {
    status,
    nome_pesquisado: nome,
    pontuacao: perfil.identidade.confianca,
    sinais,
    origem: "perfil",
    descricao: perfil.perfil.descricao_curta,
    fontes: site ? [site] : [],
    verificacao_llm: "sim",
    dominio_email: { uso: "ausente" },
  };

  if (site) identidade.site = site;

  return identidade;
}
