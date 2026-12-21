const API_BASE = "/api";

interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
}

export async function apiFetch<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const { method = "GET", body } = opts;

  const headers: Record<string, string> = {};

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      (data as { error?: string })?.error ?? `Erro ${res.status}`;
    throw new ApiError(message, res.status, data);
  }

  return data as T;
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

// ─── Public API (via proxy) ───

export interface LeadInput {
  name: string;
  company: string;
  phone: string;
  email: string;
  role: string;
  website?: string;
  pais: string;
  city: string;
  state?: string;
  stateName?: string;
  cityManual?: true;
  estadoIndisponivel?: true;
}

export async function submitLead(
  input: LeadInput,
): Promise<{ ok: boolean; leadId?: string }> {
  return apiFetch("/public-proxy/leads", { method: "POST", body: input });
}

export async function getMunicipios(uf: string): Promise<string[]> {
  const data = await apiFetch<{ municipios?: unknown }>(
    `/public-proxy/localidades?uf=${encodeURIComponent(uf)}`,
  );

  const municipios = data?.municipios;

  if (!Array.isArray(municipios)) {
    throw new ApiError("Resposta inválida do serviço de localidades", 502, data);
  }

  return municipios.flatMap((nome) => (typeof nome === "string" ? [nome] : []));
}

export interface ScreenerInput {
  leadId?: string;
  name: string;
  role?: string;
  email: string;
  consent: boolean;
  consentText: string;
  context: Record<string, string>;
  profile?: Record<string, string>;
  answers: { dimensionId: string; nivel: number }[];
  commercialAnswer?: string;
  company?: { name?: string; size?: string };
  businessDescription: string;
  companySite: string;
  cnpj?: string;
  website?: string;
}

export async function submitScreener(input: ScreenerInput): Promise<{ ok: true }> {
  return apiFetch("/public-proxy/screener", { method: "POST", body: input });
}

// ─── Admin API (via proxy, requires auth) ───

export type AnalysisStatus = "pendente" | "processando" | "analisado" | "falha" | null;

export interface AdminLeadRow {
  leadId: string;
  name: string;
  company: string;
  email: string;
  leadStatus: string;
  hasDiagnostic: boolean;
  analysisStatus: AnalysisStatus;
  analysisUpdatedAt: string | null;
  analysisQueuedAt: string | null;
  processingStartedAt: string | null;
  attempts: number;
  errorMessage: string | null;
  ageSeconds: number | null;
}

export interface AdminKpis {
  leadsTotal: number;
  diagnosticosConcluidos: number;
  relatoriosPendentes: number;
  relatoriosFalha: number;
  relatoriosEmProcessamento: number;
}

export interface AdminQueueStats {
  queueLength: number;
  oldestAgeSec: number | null;
  pendente: number;
  processando: number;
  analisado: number;
  falha: number;
}

export interface AdminLogEntry {
  leadId: string;
  leadName: string | null;
  step: string;
  message: string | null;
  durationMs: number | null;
  createdAt: string;
}

export interface AdminDashboardResponse {
  kpis: AdminKpis;
  rows: AdminLeadRow[];
  queue: AdminQueueStats;
  logs: AdminLogEntry[];
}

export async function getAdminDashboard(): Promise<AdminDashboardResponse> {
  return apiFetch("/admin-proxy/dashboard");
}

export async function generateReport(
  leadId: string,
): Promise<{ ok: true; queued: boolean }> {
  return apiFetch("/admin-proxy/analysis/reprocess", {
    method: "POST",
    body: { leadId },
  });
}

export async function cancelReport(
  leadId: string,
): Promise<{ ok: true; cancelled: true }> {
  return apiFetch("/admin-proxy/analysis/cancel", {
    method: "POST",
    body: { leadId },
  });
}

// ─── Portal (admin) ───

export interface PortalShareState {
  active: boolean;
  url: string | null;
  expiresAt: string | null;
}

export interface ManagerPortalResponse {
  lead: {
    id: string;
    name: string;
    company: string;
    city?: string | null;
    state?: string | null;
    pais?: string | null;
  };
  email: string;
  segmento?: string | null;
  score: { valor: number; faixa: string; descricao: string };
  dimensions: {
    id: string;
    name: string;
    nivel: number;
    peso: number;
    pesoPadrao: number;
    areaDmbok: string;
    score: number;
    pergunta: string;
    resposta: string;
  }[];
  risk: { id: string; name: string; nivel: number };
  imbalance: boolean;
  stage: {
    rotulo: string;
    cor: string;
    range: { min: number; max: number };
    descricaoExecutiva: string;
    caracteristicas: string[];
    sinaisRisco: string[];
    comoSubir: string[];
  };
  analysisStatus: "pendente" | "processando" | "analisado" | "falha";
  analysis?: unknown;
  insights?: unknown;
  sources: { url: string; titulo?: string }[];
  commercialAnswer: string;
  share: PortalShareState;
  analytics: { leadId: string; dashboardUrl: string | null };
}

export async function getManagerPortal(
  leadId: string,
): Promise<ManagerPortalResponse> {
  return apiFetch(`/admin-proxy/portal/${leadId}`);
}

export async function createShareLink(
  leadId: string,
): Promise<{ url: string; expiresAt: string }> {
  return apiFetch(`/admin-proxy/portal/${leadId}/share`, { method: "POST" });
}

export async function revokeShareLink(leadId: string): Promise<{ ok: true }> {
  return apiFetch(`/admin-proxy/portal/${leadId}/share`, { method: "DELETE" });
}

export interface ReportPdfDownload {
  blob: Blob;
  filename: string;
}

export async function downloadReportPdf(
  leadId: string,
): Promise<ReportPdfDownload> {
  const res = await fetch(
    `${API_BASE}/admin-proxy/portal/${encodeURIComponent(leadId)}/report-pdf`,
    { method: "GET", credentials: "same-origin" },
  );

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const message = (data as { error?: string })?.error ?? `Erro ${res.status}`;
    throw new ApiError(message, res.status, data);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? `diagnostico-${leadId}.pdf`;
  return { blob, filename };
}

export interface PublicPortalResponse {
  lead: {
    id: string;
    name: string;
    company: string;
    city?: string | null;
    state?: string | null;
    pais?: string | null;
  };
  score: { valor: number; faixa: string; descricao: string };
  dimensions: ManagerPortalResponse["dimensions"];
  risk: ManagerPortalResponse["risk"];
  imbalance: boolean;
  stage: ManagerPortalResponse["stage"];
  analysisStatus: ManagerPortalResponse["analysisStatus"];
  analysis?: unknown;
  insights?: unknown;
  sources: { url: string; titulo?: string }[];
  commercialAnswer: string;
}

export async function getPublicPortal(token: string): Promise<PublicPortalResponse> {
  return apiFetch(`/public-proxy/portal/${token}`);
}

// ─── Admin session (cookie-based, httpOnly) ───

export interface AdminSessionInfo {
  authenticated: boolean;
  email: string | null;
}

export async function loginAdminSession(
  email: string,
  password: string,
): Promise<AdminSessionInfo> {
  return apiFetch("/admin-proxy/session", { method: "POST", body: { email, password } });
}

export async function getAdminSessionInfo(): Promise<AdminSessionInfo> {
  return apiFetch("/admin-proxy/session");
}

export async function logoutAdminSession(): Promise<{ ok: boolean }> {
  return apiFetch("/admin-proxy/session", { method: "DELETE" });
}
