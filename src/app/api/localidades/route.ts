import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyInternalApiKey } from "@/lib/auth/internal-key";
import { isPaisCode } from "@/lib/geo/countries";
import { UF_SIGLAS } from "@/lib/localidades/estados";
import {
  createLocalidadesService,
  LocalidadesServiceError,
} from "@/lib/service/localidades-service";

const ufSchema = z.enum(UF_SIGLAS);
const estadoSchema = z.string().regex(/^[A-Z0-9]{1,10}$/);

const CACHE_CONTROL = "public, max-age=86400";

function ok(body: Record<string, unknown>) {
  return NextResponse.json(body, {
    status: 200,
    headers: { "cache-control": CACHE_CONTROL },
  });
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function toErrorResponse(err: unknown) {
  if (err instanceof LocalidadesServiceError) {
    return fail(err.message, err.status);
  }
  console.error("[localidades] falha inesperada ao listar localidades:", err);
  return fail("Erro interno", 500);
}

export async function GET(req: Request) {
  if (!verifyInternalApiKey(req)) {
    return fail("Chave interna inválida", 401);
  }

  const params = new URL(req.url).searchParams;
  const pais = params.get("pais");
  const estado = params.get("estado");

  if (pais !== null) {
    if (!isPaisCode(pais)) {
      return fail("País inválido", 400);
    }

    const service = createLocalidadesService();

    if (estado !== null) {
      const codigo = estado.toUpperCase();
      if (!estadoSchema.safeParse(codigo).success) {
        return fail("Estado inválido", 400);
      }

      try {
        const cidades = await service.listCities(pais, codigo);
        return ok({ cidades });
      } catch (err) {
        return toErrorResponse(err);
      }
    }

    try {
      const subdivisoes = await service.listSubdivisions(pais);
      return ok({ subdivisoes });
    } catch (err) {
      return toErrorResponse(err);
    }
  }

  const parsed = ufSchema.safeParse(params.get("uf"));
  if (!parsed.success) {
    return fail("UF inválida", 400);
  }

  try {
    const municipios = await createLocalidadesService().listMunicipios(
      parsed.data,
    );
    return ok({ municipios });
  } catch (err) {
    return toErrorResponse(err);
  }
}
