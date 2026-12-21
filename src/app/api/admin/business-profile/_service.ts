import "server-only";
import { Exa } from "exa-js";
import { getServiceClient } from "@/lib/supabase/server";
import { getEnv } from "@/lib/env";
import { createLeadRepository } from "@/lib/repository/lead-repo";
import { createAssessmentRepository } from "@/lib/repository/assessment-repo";
import { createBusinessProfileRepository } from "@/lib/repository/business-profile-repo";
import { createMarketInsightsRepository } from "@/lib/repository/market-insights-repo";
import { createBusinessProfileService } from "@/lib/service/business-profile-service";
import { fetchCnpjData } from "@/lib/integrations/brasilapi";
import { fetchSiteContent } from "@/lib/integrations/site-content";
import { fetchCompanyWebSearch } from "@/lib/integrations/company-web-search";
import { createBusinessProfileAgent } from "@/lib/agents/business-profile";
import { getStageLlmModel, getStageModelId } from "@/lib/agents/llm";

function notUsed(): never {
  throw new Error("Dependência de geração não usada nesta rota");
}

export function createRouteService(options: { withGeneration?: boolean } = {}) {
  const supabase = getServiceClient();
  const insightsRepo = createMarketInsightsRepository(supabase);
  const generate = options.withGeneration === true;

  return createBusinessProfileService({
    leadRepo: createLeadRepository(supabase),
    assessmentRepo: createAssessmentRepository(supabase),
    profileRepo: createBusinessProfileRepository(supabase),
    logEvent: (leadId, step, message, durationMs) =>
      insightsRepo.logEvent(leadId, step, message, durationMs),
    fetchCnpj: generate
      ? (cnpj, signal) => fetchCnpjData(cnpj, { signal })
      : () => notUsed(),
    fetchSite: generate
      ? (url, signal) =>
          fetchSiteContent(url, { exa: new Exa(getEnv().EXA_API_KEY), signal })
      : () => notUsed(),
    fetchWeb: generate
      ? (input, signal) =>
          fetchCompanyWebSearch(input, { exa: new Exa(getEnv().EXA_API_KEY), signal })
      : () => notUsed(),
    agent: generate
      ? createBusinessProfileAgent({ llm: getStageLlmModel("profile") })
      : { run: () => notUsed() },
    modelId: generate ? getStageModelId("profile") : "",
  });
}
