import { apiFetch } from "@/lib/api/client";
import type { BusinessProfile } from "@/lib/business-profile/schema";
import type { BusinessProfileDTO } from "@/lib/dto/business-profile";

export interface UpdateBusinessProfileInputsInput {
  companySite: string;
  cnpj?: string | null;
}

export interface ConfirmBusinessProfileInput {
  leadId: string;
  perfil?: BusinessProfile;
  semPerfil?: true;
}

export async function getBusinessProfile(
  leadId: string,
): Promise<{ profile: BusinessProfileDTO | null }> {
  return apiFetch(`/admin-proxy/business-profile/${encodeURIComponent(leadId)}`);
}

export async function generateBusinessProfile(
  leadId: string,
  regenerate = false,
): Promise<{ profile: BusinessProfileDTO }> {
  return apiFetch("/admin-proxy/business-profile/generate", {
    method: "POST",
    body: regenerate ? { leadId, regenerate: true } : { leadId },
  });
}

export async function saveBusinessProfile(
  leadId: string,
  perfil: BusinessProfile,
): Promise<{ profile: BusinessProfileDTO }> {
  return apiFetch(`/admin-proxy/business-profile/${encodeURIComponent(leadId)}`, {
    method: "PUT",
    body: { perfil },
  });
}

export async function updateBusinessProfileInputs(
  leadId: string,
  input: UpdateBusinessProfileInputsInput,
): Promise<{ profile: BusinessProfileDTO }> {
  const body: UpdateBusinessProfileInputsInput = { companySite: input.companySite };
  if ("cnpj" in input) body.cnpj = input.cnpj ?? null;

  return apiFetch(
    `/admin-proxy/business-profile/${encodeURIComponent(leadId)}/inputs`,
    { method: "PUT", body },
  );
}

export async function confirmBusinessProfile(
  input: ConfirmBusinessProfileInput,
): Promise<{ ok: true; queued: true }> {
  return apiFetch("/admin-proxy/business-profile/confirm", {
    method: "POST",
    body: input,
  });
}
