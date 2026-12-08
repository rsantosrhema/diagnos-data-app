import { NextResponse } from "next/server";
import { verifyInternalApiKey } from "@/lib/auth/internal-key";
import { requireManager, unauthorized } from "@/lib/auth/guard";
import { generateProfileSchema } from "@/lib/schemas/business-profile-admin";
import { BusinessProfileServiceError } from "@/lib/service/business-profile-service";
import { createRouteService } from "../_service";

export const maxDuration = 90;

export async function POST(req: Request) {
  if (!verifyInternalApiKey(req)) {
    return NextResponse.json({ error: "Chave interna inválida" }, { status: 401 });
  }
  if (!(await requireManager(req))) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = generateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const service = createRouteService({ withGeneration: true });
    const profile = await service.generate(parsed.data.leadId, {
      regenerate: parsed.data.regenerate,
    });
    return NextResponse.json({ profile }, { status: 200 });
  } catch (err) {
    if (err instanceof BusinessProfileServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[business-profile] erro ao gerar o perfil:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
