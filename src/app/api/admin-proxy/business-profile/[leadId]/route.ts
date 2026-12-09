import { NextResponse } from "next/server";
import { proxyToInternal } from "@/lib/auth/proxy";
import { leadIdParamSchema } from "@/lib/schemas/business-profile-admin";

type RouteContext = { params: { leadId: string } };

function targetFor(
  context: RouteContext,
): { target: string } | { error: NextResponse } {
  const leadId = leadIdParamSchema.safeParse(context.params.leadId);
  if (!leadId.success) {
    return { error: NextResponse.json({ error: "leadId inválido" }, { status: 400 }) };
  }
  return { target: `admin/business-profile/${leadId.data}` };
}

export async function GET(req: Request, context: RouteContext) {
  const resolved = targetFor(context);
  if ("error" in resolved) return resolved.error;
  return proxyToInternal(req, { target: resolved.target });
}

export async function PUT(req: Request, context: RouteContext) {
  const resolved = targetFor(context);
  if ("error" in resolved) return resolved.error;
  return proxyToInternal(req, { target: resolved.target });
}
