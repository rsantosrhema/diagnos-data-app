import "server-only";
import { z } from "zod";

import { stripControlChars } from "@/lib/agents/sanitize";
import { cnpjDadosSchema, type CnpjDados } from "@/lib/business-profile/schema";

const BASE_URL = "https://brasilapi.com.br/api/cnpj/v1";

// A BrasilAPI responde 403 a chamadas sem User-Agent; o header identifica o app.
export const BRASILAPI_USER_AGENT = "DiagnosDataApp/1.0 (+https://rhemadata.com.br)";

const DEFAULT_TIMEOUT_MS = 6000;
const MAX_CNAES_SECUNDARIOS = 20;
const MAX_BODY_BYTES = 512 * 1024;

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

function corpoParaDados(body: string): CnpjLookup {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return { status: "indisponivel" };
  }
  const parsed = cnpjRawSchema.safeParse(json);
  if (!parsed.success) return { status: "indisponivel" };
  const dados = cnpjDadosSchema.safeParse(mapearDados(parsed.data));
  if (!dados.success) return { status: "indisponivel" };
  return { status: "ok", dados: dados.data };
}

// Lê o corpo em streaming para limitar o tamanho: a BrasilAPI não justifica
// payloads grandes e um corpo infinito não pode consumir memória nem segurar
// a geração do perfil além do prazo.
async function readLimitedBody(response: Response): Promise<string | null> {
  if (!response.body) {
    const text = await response.text();
    return text.length > MAX_BODY_BYTES ? null : text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(buffer);
}

type Attempt =
  | { kind: "status"; status: number }
  | { kind: "lookup"; lookup: CnpjLookup };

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
    timer = setTimeout(() => {
      controller.abort();
      resolve(TIMEOUT);
    }, timeoutMs);
  });
  const abortado = new Promise<typeof ABORTED>((resolve) => {
    controller.signal.addEventListener("abort", () => resolve(ABORTED), { once: true });
  });

  // O prazo cobre a chamada e a leitura do corpo: um corpo que nunca resolve
  // também degrada para indisponível no tempo limite.
  const pedido: Promise<Attempt> = (async () => {
    try {
      const response = await fetchImpl(`${BASE_URL}/${encodeURIComponent(cnpj)}`, {
        headers: { accept: "application/json", "user-agent": BRASILAPI_USER_AGENT },
        signal: controller.signal,
      });
      if (response.status !== 200) return { kind: "status", status: response.status };
      const body = await readLimitedBody(response);
      if (body === null) return { kind: "lookup", lookup: { status: "indisponivel" } };
      return { kind: "lookup", lookup: corpoParaDados(body) };
    } catch {
      return { kind: "lookup", lookup: { status: "indisponivel" } };
    }
  })();

  try {
    const resultado = await Promise.race([pedido, estouro, abortado]);

    if (resultado === TIMEOUT || resultado === ABORTED) {
      controller.abort();
      return { status: "indisponivel" };
    }
    if (resultado.kind === "status") {
      return statusPorCodigo(resultado.status, cnpjAlfanumerico);
    }
    return resultado.lookup;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    opts.signal?.removeEventListener("abort", abortarExterno);
  }
}
