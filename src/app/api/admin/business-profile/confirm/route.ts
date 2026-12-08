import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { verifyInternalApiKey } from "@/lib/auth/internal-key";
import { requireManager, unauthorized } from "@/lib/auth/guard";
import { confirmProfileSchema } from "@/lib/schemas/business-profile-admin";
import { createLeadRepository } from "@/lib/repository/lead-repo";
import { createAssessmentRepository } from "@/lib/repository/assessment-repo";
import { createMarketInsightsRepository } from "@/lib/repository/market-insights-repo";
import { createAnalysisQueueRepository } from "@/lib/repository/analysis-queue-repo";
import { createBusinessProfileRepository } from "@/lib/repository/business-profile-repo";
import { createAdminService, AdminServiceError } from "@/lib/service/admin-service";
import { BusinessProfileServiceError } from "@/lib/service/business-profile-service";
import { dispatchWorker } from "@/lib/http/dispatch-worker";
import { createRouteService } from "../_service";

export async function POST(req: Request) {
  if (!verifyInternalApiKey(req)) {
    return NextResponse.json({ error: "Chave interna inválida" }, { status: 401 });
  }
  const manager = await requireManager(req);
  if (!manager) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = confirmProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { leadId, perfil, semPerfil } = parsed.data;

  const supabase = getServiceClient();
  const queueRepo = createAnalysisQueueRepository(supabase);
  const insightsRepo = createMarketInsightsRepository(supabase);
  const adminService = createAdminService({
    leadRepo: createLeadRepository(supabase),
    assessmentRepo: createAssessmentRepository(supabase),
    marketInsightsRepo: insightsRepo,
    queueRepo,
    logLoader: async () => [],
    analysisService: {
      enqueue: async (id: string) => queueRepo.enqueue(id),
    },
    businessProfileRepo: createBusinessProfileRepository(supabase),
  });

  try {
    // Confirma e enfileira na mesma operação: se o job não entra na fila, o
    // service reverte a confirmação e o erro do enfileiramento sobe.
    await createRouteService().confirm(
      leadId,
      { perfil, semPerfil },
      manager,
      { enqueue: async () => { await adminService.generateReport(leadId); } },
    );
  } catch (err) {
    if (err instanceof BusinessProfileServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof AdminServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[business-profile] erro ao confirmar o perfil:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }

  await dispatchWorker(req);
  return NextResponse.json({ ok: true, queued: true }, { status: 200 });
}
