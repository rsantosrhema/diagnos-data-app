import { NextResponse } from "next/server";
import { proxyToInternal } from "@/lib/auth/proxy";
import { leadIdParamSchema } from "@/lib/schemas/business-profile-admin";

type RouteContext = { params: { leadId: string } };

export async function PUT(req: Request, context: RouteContext) {
  const leadId = leadIdParamSchema.safeParse(context.params.leadId);
  if (!leadId.success) {
    return NextResponse.json({ error: "leadId inválido" }, { status: 400 });
  }
  return proxyToInternal(req, {
    target: `admin/business-profile/${leadId.data}/inputs`,
  });
}
