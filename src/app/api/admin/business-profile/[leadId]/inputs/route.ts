import { NextResponse } from "next/server";
import { verifyInternalApiKey } from "@/lib/auth/internal-key";
import { requireManager, unauthorized } from "@/lib/auth/guard";
import { leadIdParamSchema, updateInputsSchema } from "@/lib/schemas/business-profile-admin";
import { BusinessProfileServiceError } from "@/lib/service/business-profile-service";
import { createRouteService } from "../../_service";

type RouteContext = { params: { leadId: string } };

export async function PUT(req: Request, context: RouteContext) {
  if (!verifyInternalApiKey(req)) {
    return NextResponse.json({ error: "Chave interna inválida" }, { status: 401 });
  }
  const manager = await requireManager(req);
  if (!manager) return unauthorized();

  const leadId = leadIdParamSchema.safeParse(context.params.leadId);
  if (!leadId.success) {
    return NextResponse.json({ error: "leadId inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = updateInputsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const profile = await createRouteService().updateInputs(
      leadId.data,
      { companySite: parsed.data.companySite, cnpj: parsed.data.cnpj },
      manager,
    );
    return NextResponse.json({ profile }, { status: 200 });
  } catch (err) {
    if (err instanceof BusinessProfileServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[business-profile] erro ao corrigir site/CNPJ:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
