import "server-only";
import { z } from "zod";

import { stripControlChars } from "@/lib/agents/sanitize";
import { cnpjDadosSchema, type CnpjDados } from "@/lib/business-profile/schema";

const BASE_URL = "https://brasilapi.com.br/api/cnpj/v1";
const DEFAULT_TIMEOUT_MS = 6000;
const MAX_CNAES_SECUNDARIOS = 20;

export type CnpjLookup =
  | { status: "ok"; dados: CnpjDados }
  | { status: "nao_encontrado" | "invalido" | "indisponivel" };

// Schema não-estrito: chaves desconhecidas (qsa, sócios, e-mails) são descartadas
// pelo z.object e nunca chegam ao restante do pipeline.
const cnpjRawSchema = z.object({
  razao_social: z.string(),
  nome_fantasia: z.string().nullable().optional(),
  cnae_fiscal: z.union([z.number(), z.string()]).nullable().optional(),
  cnae_fiscal_descricao: z.string().nullable().optional(),
  cnaes_secundarios: z
    .array(
      z.object({
        codigo: z.union([z.number(), z.string()]),
        descricao: z.string(),
      }),
    )
    .nullable()
    .optional(),
  municipio: z.string().nullable().optional(),
  uf: z.string().nullable().optional(),
  descricao_situacao_cadastral: z.string().nullable().optional(),
  porte: z.string().nullable().optional(),
  descricao_porte: z.string().nullable().optional(),
  data_inicio_atividade: z.string().nullable().optional(),
});

type CnpjRaw = z.infer<typeof cnpjRawSchema>;

const TIMEOUT = Symbol("timeout");
const ABORTED = Symbol("aborted");

function truncar(valor: string, max: number): string {
  return stripControlChars(valor).slice(0, max);
}

function textoOpcional(valor: string | null | undefined, max: number): string | null {
  if (valor == null) return null;
  const limpo = truncar(valor, max);
  return limpo.length > 0 ? limpo : null;
}

function codigoCnae(valor: number | string | null | undefined): string | null {
  if (valor == null) return null;
  const limpo = truncar(String(valor), 10);
  return limpo.length > 0 ? limpo : null;
}

function mapearCnaesSecundarios(raw: CnpjRaw): CnpjDados["cnaes_secundarios"] {
  const mapeados: CnpjDados["cnaes_secundarios"] = [];
  for (const item of raw.cnaes_secundarios ?? []) {
    const codigo = codigoCnae(item.codigo);
    if (codigo == null || codigo === "0") continue;
    mapeados.push({ codigo, descricao: truncar(item.descricao, 200) });
    if (mapeados.length >= MAX_CNAES_SECUNDARIOS) break;
  }
  return mapeados;
}

function mapearDados(raw: CnpjRaw): unknown {
  const codigoPrincipal = codigoCnae(raw.cnae_fiscal);
  return {
    razao_social: truncar(raw.razao_social, 200),
    nome_fantasia: textoOpcional(raw.nome_fantasia, 200),
    cnae_principal:
      codigoPrincipal == null
        ? null
        : { codigo: codigoPrincipal, descricao: truncar(raw.cnae_fiscal_descricao ?? "", 200) },
    cnaes_secundarios: mapearCnaesSecundarios(raw),
    municipio: textoOpcional(raw.municipio, 120),
    uf: textoOpcional(raw.uf, 2),
    situacao_cadastral: textoOpcional(raw.descricao_situacao_cadastral, 60),
    porte: textoOpcional(raw.porte ?? raw.descricao_porte, 60),
    data_inicio_atividade: textoOpcional(raw.data_inicio_atividade, 10),
  };
}

function statusPorCodigo(httpStatus: number, cnpjAlfanumerico: boolean): CnpjLookup {
  // PERF-29: CNPJ alfanumérico pode estar fora da base da BrasilAPI; qualquer
  // resposta de erro significa "sem dados", nunca "inválido/não encontrado".
  if (cnpjAlfanumerico) return { status: "indisponivel" };
  if (httpStatus === 404) return { status: "nao_encontrado" };
  if (httpStatus === 400) return { status: "invalido" };
  return { status: "indisponivel" };
}

function corpoParaDados(body: unknown): CnpjLookup {
  const parsed = cnpjRawSchema.safeParse(body);
  if (!parsed.success) return { status: "indisponivel" };
  const dados = cnpjDadosSchema.safeParse(mapearDados(parsed.data));
  if (!dados.success) return { status: "indisponivel" };
  return { status: "ok", dados: dados.data };
}

export async function fetchCnpjData(
  cnpj: string,
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<CnpjLookup> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cnpjAlfanumerico = /[A-Z]/i.test(cnpj);

  if (opts.signal?.aborted) return { status: "indisponivel" };

  const controller = new AbortController();
  const abortarExterno = () => controller.abort();
  opts.signal?.addEventListener("abort", abortarExterno, { once: true });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const estouro = new Promise<typeof TIMEOUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMEOUT), timeoutMs);
  });
  const abortado = new Promise<typeof ABORTED>((resolve) => {
    controller.signal.addEventListener("abort", () => resolve(ABORTED), { once: true });
  });

  try {
    const resultado = await Promise.race([
      fetchImpl(`${BASE_URL}/${encodeURIComponent(cnpj)}`, {
        headers: { accept: "application/json" },
        signal: controller.signal,
      }),
      estouro,
      abortado,
    ]);

    if (resultado === TIMEOUT) {
      controller.abort();
      return { status: "indisponivel" };
    }
    if (resultado === ABORTED) return { status: "indisponivel" };

    if (resultado.status !== 200) return statusPorCodigo(resultado.status, cnpjAlfanumerico);

    const body: unknown = await resultado.json();
    return corpoParaDados(body);
  } catch {
    return { status: "indisponivel" };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    opts.signal?.removeEventListener("abort", abortarExterno);
  }
}
