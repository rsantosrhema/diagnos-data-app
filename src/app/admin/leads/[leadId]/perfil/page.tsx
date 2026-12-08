"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PageShell, Toolbar, SiteFooter, Icon } from "@/app/components/PageShell";
import { ApiError, getManagerPortal } from "@/lib/api/client";
import {
  confirmBusinessProfile,
  generateBusinessProfile,
  getBusinessProfile,
  saveBusinessProfile,
  updateBusinessProfileInputs,
} from "@/lib/api/business-profile-client";
import { BusinessProfileEditor } from "@/components/admin/BusinessProfileEditor";
import type { BusinessProfile, ProfileIdentity } from "@/lib/business-profile/schema";
import type { BusinessProfileDTO } from "@/lib/dto/business-profile";
import { formatCnpj, isValidCnpj, normalizeCnpj } from "@/lib/validation/cnpj";
import { normalizeCompanySite } from "@/lib/validation/site-url";

type Phase = "carregando" | "gerando" | "pronto" | "erro";
type PageError = "unauthorized" | "notfound" | "generic";
type Busy = "save" | "confirm" | "inputs" | null;

interface Toast {
  id: number;
  kind: "success" | "error";
  message: string;
}

let toastSeq = 0;

const CNPJ_SHAPE = /^[0-9A-Z]{12}[0-9]{2}$/;

const ERROR_COPY: Record<PageError, { title: string; description: string }> = {
  unauthorized: {
    title: "Acesso não autorizado",
    description: "Faça login como gerente para revisar o perfil deste lead.",
  },
  notfound: {
    title: "Diagnóstico não encontrado",
    description: "Este lead ainda não concluiu o diagnóstico ou não existe.",
  },
  generic: {
    title: "Erro interno",
    description: "Não foi possível carregar o perfil. Tente novamente.",
  },
};

const PROFILE_STATUS_LABEL: Record<BusinessProfileDTO["status"], string> = {
  gerando: "Gerando",
  gerado: "Gerado",
  confirmado: "Confirmado",
  falha: "Falha",
};

const IDENTITY_LABEL: Record<ProfileIdentity["status"], string> = {
  confirmada: "Confirmada",
  provavel: "Provável",
  divergente: "Divergente",
  insuficiente: "Insuficiente",
};

const IDENTITY_TONE: Record<ProfileIdentity["status"], string> = {
  confirmada: "rd-pill--ok",
  provavel: "rd-pill--amber",
  divergente: "rd-pill--risk",
  insuficiente: "rd-pill--risk",
};

const CNPJ_STATUS_LABEL: Record<string, string> = {
  ok: "Consultado na BrasilAPI",
  nao_encontrado: "CNPJ não encontrado",
  indisponivel: "BrasilAPI indisponível",
  invalido: "CNPJ inválido",
  ausente: "Sem CNPJ",
  nao_aplicavel: "Não se aplica (lead fora do Brasil)",
};

const SITE_STATUS_LABEL: Record<string, string> = {
  ok: "Site lido",
  vazio: "Site sem conteúdo",
  indisponivel: "Site indisponível",
  ausente: "Sem site",
};

const FRASE_STATUS_LABEL: Record<string, string> = {
  ok: "Frase informada",
  ausente: "Sem frase",
};

function mapError(err: unknown): PageError {
  if (err instanceof ApiError) {
    if (err.status === 401 || err.status === 403) return "unauthorized";
    if (err.status === 404) return "notfound";
  }
  return "generic";
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function formatProfileCnpj(value: string | null): string | null {
  if (!value) return null;
  return CNPJ_SHAPE.test(value) ? formatCnpj(value) : value;
}

function maskCnpj(value: string): string {
  const chars = value
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 14);
  const parts = [
    chars.slice(0, 2),
    chars.slice(2, 5),
    chars.slice(5, 8),
    chars.slice(8, 12),
    chars.slice(12, 14),
  ];
  return parts.reduce((acc, part, index) => {
    if (!part) return acc;
    const separator = [".", ".", "/", "-"][index - 1] ?? "";
    return `${acc}${separator}${part}`;
  });
}

function emptyData(leadId: string): BusinessProfileDTO {
  return {
    leadId,
    status: "falha",
    origem: "legado",
    perfil: null,
    perfilGerado: null,
    editado: false,
    identidade: null,
    fontes: null,
    entradas: { descricao: null, site: null, cnpj: null },
    semPerfil: false,
    modelo: null,
    erro: null,
    geradoEm: null,
    editadoEm: null,
    editadoPorEmail: null,
    confirmadoEm: null,
    confirmadoPorEmail: null,
    entradasEditadasEm: null,
    entradasEditadasPorEmail: null,
  };
}

function ToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 md:right-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          aria-live="polite"
          className="animate-fade-in-up flex items-start gap-3 rounded-2xl border border-rhema-lavender-light bg-white px-4 py-3 shadow-[0_8px_32px_rgba(59,35,102,0.12)]"
        >
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
              t.kind === "success" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
            }`}
          >
            {t.kind === "success" ? (
              <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8.5l3.5 3.5L13 4.5" />
              </svg>
            ) : (
              <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M8 4v5" />
                <circle cx="8" cy="12" r="0.5" fill="currentColor" />
              </svg>
            )}
          </span>
          <p className="font-inter text-sm leading-snug">{t.message}</p>
        </div>
      ))}
    </div>
  );
}

function DataRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="rd-eyebrow">{label}</dt>
      <dd className="mt-1 text-sm leading-relaxed text-[#1d1d1f]">{children}</dd>
    </div>
  );
}

function Spinner() {
  return (
    <svg
      className="h-5 w-5 animate-spin text-[#4a2c7d]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}

export default function BusinessProfileReviewPage() {
  const params = useParams<{ leadId: string }>();
  const leadId = params?.leadId ?? "";
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("carregando");
  const [data, setData] = useState<BusinessProfileDTO | null>(null);
  const [perfil, setPerfil] = useState<BusinessProfile | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pais, setPais] = useState<string | null>(null);
  const [segmento, setSegmento] = useState<string | null>(null);
  const [pageError, setPageError] = useState<PageError | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [inputSite, setInputSite] = useState("");
  const [inputCnpj, setInputCnpj] = useState("");
  const [inputErrors, setInputErrors] = useState<Record<string, string>>({});
  const [inputsSaved, setInputsSaved] = useState(false);

  const startedRef = useRef(false);
  const retryRef = useRef<number | null>(null);
  const dataRef = useRef<BusinessProfileDTO | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const pushToast = useCallback((kind: Toast["kind"], message: string) => {
    const id = ++toastSeq;
    setToasts((prev) => [...prev, { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const applyProfile = useCallback((profile: BusinessProfileDTO) => {
    setData(profile);
    setPerfil(profile.perfil);
    setErrors({});
    setInputSite(profile.entradas.site ?? "");
    setInputCnpj(formatProfileCnpj(profile.entradas.cnpj) ?? "");
    setInputsSaved(false);
  }, []);

  const reloadAndApply = useCallback(async (): Promise<boolean> => {
    const { profile } = await getBusinessProfile(leadId);
    if (!profile) return false;
    applyProfile(profile);
    return true;
  }, [leadId, applyProfile]);

  const runGenerate = useCallback(
    async (regenerate: boolean) => {
      setPhase("gerando");
      setGenerateError(null);
      try {
        const { profile } = await generateBusinessProfile(leadId, regenerate);
        applyProfile(profile);
        setPhase("pronto");
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setPageError("notfound");
          setPhase("erro");
          return;
        }
        if (err instanceof ApiError && err.status === 409) {
          retryRef.current = window.setTimeout(async () => {
            retryRef.current = null;
            try {
              const loaded = await reloadAndApply();
              if (loaded) {
                setPhase("pronto");
                return;
              }
              setGenerateError("O perfil ainda está sendo gerado. Tente novamente em instantes.");
            } catch (retryErr) {
              setPageError(mapError(retryErr));
            }
            setPhase("erro");
          }, 5000);
          return;
        }
        setGenerateError(messageOf(err, "Não foi possível gerar o perfil do negócio."));
        // Um perfil já em tela nunca é descartado por uma falha de regeração.
        setPhase(dataRef.current ? "pronto" : "erro");
      }
    },
    [leadId, applyProfile, reloadAndApply],
  );

  useEffect(() => {
    if (!leadId || startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        const { profile } = await getBusinessProfile(leadId);
        if (profile) {
          applyProfile(profile);
          setPhase("pronto");
          return;
        }
        await runGenerate(false);
      } catch (err) {
        setPageError(mapError(err));
        setPhase("erro");
      }
    })();
  }, [leadId, applyProfile, runGenerate]);

  useEffect(() => {
    if (!leadId) return;
    let active = true;
    getManagerPortal(leadId)
      .then((portal) => {
        if (active) {
          setPais(portal.lead.pais ?? null);
          setSegmento(portal.segmento ?? null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [leadId]);

  useEffect(() => {
    return () => {
      if (retryRef.current) window.clearTimeout(retryRef.current);
    };
  }, []);

  const handleProfileChange = useCallback(
    (next: BusinessProfile | null, nextErrors: Record<string, string>) => {
      setPerfil(next);
      setErrors(nextErrors);
    },
    [],
  );

  async function handleSave() {
    if (!perfil) return;
    setBusy("save");
    try {
      const { profile } = await saveBusinessProfile(leadId, perfil);
      applyProfile(profile);
      pushToast("success", "Perfil salvo");
    } catch (err) {
      pushToast("error", messageOf(err, "Não foi possível salvar o perfil"));
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveInputs(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};

    const site = normalizeCompanySite(inputSite);
    if (!site.ok) nextErrors.companySite = "Informe um site válido (ex.: empresa.com.br)";

    const cnpjNormalized = isBrazil ? normalizeCnpj(inputCnpj) : "";
    const cnpjValue = cnpjNormalized ? cnpjNormalized : null;
    if (isBrazil && cnpjValue && !isValidCnpj(cnpjValue)) {
      nextErrors.cnpj = "Informe um CNPJ válido";
    }

    setInputErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (!site.ok) return;

    setBusy("inputs");
    try {
      const { profile } = await updateBusinessProfileInputs(leadId, {
        companySite: site.url,
        cnpj: cnpjValue,
      });
      // Não usa applyProfile: as edições do perfil ainda não salvas na tela
      // precisam sobreviver ao salvamento de site/CNPJ.
      setData(profile);
      setInputSite(profile.entradas.site ?? "");
      setInputCnpj(formatProfileCnpj(profile.entradas.cnpj) ?? "");
      setInputsSaved(true);
      pushToast("success", "Site e CNPJ atualizados");
    } catch (err) {
      pushToast("error", messageOf(err, "Não foi possível salvar site e CNPJ"));
    } finally {
      setBusy(null);
    }
  }

  async function handleRegenerate() {
    if (!window.confirm("As edições serão descartadas. Deseja regerar o perfil?")) return;
    await runGenerate(true);
  }

  async function handleConfirm() {
    if (!perfil) return;
    setBusy("confirm");
    try {
      await confirmBusinessProfile({ leadId, perfil });
      router.push(`/admin/leads/${leadId}?enfileirado=1`);
    } catch (err) {
      pushToast("error", messageOf(err, "Não foi possível confirmar o perfil"));
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirmWithoutProfile() {
    if (!window.confirm("Gerar o relatório sem perfil do negócio?")) return;
    setBusy("confirm");
    try {
      await confirmBusinessProfile({ leadId, semPerfil: true });
      router.push(`/admin/leads/${leadId}?enfileirado=1`);
    } catch (err) {
      pushToast("error", messageOf(err, "Não foi possível confirmar o perfil"));
    } finally {
      setBusy(null);
    }
  }

  const isBrazil = pais === null || pais === "BR";
  const errorCopy = ERROR_COPY[pageError ?? "generic"];
  const canGenerateWithoutProfile = data?.status === "falha" || data?.origem === "legado";
  const actionsDisabled = busy !== null;
  const saveDisabled = !perfil || actionsDisabled || Object.keys(errors).length > 0;

  return (
    <PageShell as="div">
      <Toolbar>
        <Link href="/admin" className="rd-link">Início</Link>
      </Toolbar>

      <main id="main-content" className="rd-container flex-1 pb-20 pt-14">
        <p className="rd-eyebrow inline-flex items-center gap-2 rounded-full border border-[#1d1d1f1f] bg-white px-3 py-1.5">
          <Icon name="pulse" size={12} className="text-[#4a2c7d]" /> Diagnos Data · Gerencial
        </p>
        <h1 className="rd-h mt-3 text-[40px] leading-tight">Perfil do negócio</h1>
        <p className="mt-3 max-w-[620px] text-[15px] text-[#6e6e73]">
          Revise o entendimento da empresa antes de gerar o relatório. A pesquisa de mercado
          parte deste perfil.
        </p>

        {phase === "carregando" && (
          <p className="mt-8 text-sm text-[#6e6e73]">Carregando o perfil…</p>
        )}

        {phase === "gerando" && (
          <section className="rd-card mt-8 flex items-center gap-4 p-8" aria-live="polite">
            <Spinner />
            <div>
              <p className="rd-h text-base">Gerando o perfil do negócio…</p>
              <p className="mt-1 text-sm text-[#6e6e73]">
                Isso pode levar até um minuto. A página atualiza sozinha.
              </p>
            </div>
          </section>
        )}

        {phase === "erro" && pageError && (
          <section className="rd-card mt-8 p-8">
            <h2 className="rd-h text-lg">{errorCopy.title}</h2>
            <p className="mt-2 text-sm text-[#6e6e73]">{errorCopy.description}</p>
            <Link href="/admin" className="rd-btn mt-6">Voltar ao painel</Link>
          </section>
        )}

        {phase === "erro" && !pageError && (
          <section className="rd-card mt-8 p-8">
            <h2 className="rd-h text-lg">Não foi possível gerar o perfil do negócio</h2>
            <p className="mt-2 text-sm text-[#6e6e73]">
              {generateError ?? "Tente novamente ou preencha o perfil à mão."}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button type="button" className="rd-btn" onClick={() => void runGenerate(false)}>
                Tentar novamente
              </button>
              <button
                type="button"
                className="rounded-full border border-rhema-lavender-light px-5 py-2.5 font-poppins text-sm font-medium text-rhema-dark/70 transition-all hover:border-rhema-primary hover:text-rhema-primary"
                onClick={() => {
                  setData(emptyData(leadId));
                  setPerfil(null);
                  setErrors({});
                  setPhase("pronto");
                }}
              >
                Preencher perfil manualmente
              </button>
              <Link href="/admin" className="rd-link">Voltar ao painel</Link>
            </div>
          </section>
        )}

        {phase === "pronto" && data && (
          <>
            {generateError && (
              <div className="mt-6 rounded-xl bg-[#fbe9e8] px-4 py-3" role="alert">
                <p className="text-sm text-[#b23a34]">{generateError}</p>
                <button
                  type="button"
                  className="mt-2 text-sm font-medium text-[#b23a34] underline disabled:opacity-50"
                  disabled={actionsDisabled}
                  onClick={() => void runGenerate(true)}
                >
                  Tentar gerar novamente
                </button>
              </div>
            )}
            <section className="rd-card mt-8 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="rd-h text-lg">Entradas do lead</h2>
                <span className="rd-pill rd-pill--gray">
                  Perfil: {PROFILE_STATUS_LABEL[data.status]}
                </span>
              </div>

              {data.origem === "legado" && (
                <p className="mt-4 rounded-xl bg-[#fdf3e7] px-4 py-3 text-sm text-[#8a5a12]">
                  Este lead não informou frase, site nem CNPJ
                </p>
              )}

              <dl className="mt-5 grid gap-4 md:grid-cols-3">
                <DataRow label="Frase do lead">{data.entradas.descricao ?? "—"}</DataRow>
                <DataRow label="Site">{data.entradas.site ?? "—"}</DataRow>
                {isBrazil && (
                  <DataRow label="CNPJ">
                    {formatProfileCnpj(data.entradas.cnpj) ?? "—"}
                  </DataRow>
                )}
              </dl>
            </section>

            <section className="rd-card mt-6 p-6">
              <h2 className="rd-h text-lg">Site e CNPJ do lead</h2>
              <p className="mt-1 text-sm text-[#6e6e73]">
                Corrija as informações usadas como fonte do perfil e regere com os novos dados.
              </p>
              {data.entradasEditadasEm && (
                <p className="mt-2 text-xs text-[#707077]">
                  Corrigido por {data.entradasEditadasPorEmail ?? "gerente"} em{" "}
                  {new Date(data.entradasEditadasEm).toLocaleString("pt-BR")}.
                </p>
              )}

              <form className="mt-5 grid gap-4 md:grid-cols-2" onSubmit={handleSaveInputs} noValidate>
                <div>
                  <label htmlFor="lead-site" className="rd-label">Site</label>
                  <input
                    id="lead-site"
                    type="text"
                    inputMode="url"
                    autoComplete="url"
                    className={`rd-input font-medium ${inputErrors.companySite ? "error" : ""}`}
                    value={inputSite}
                    maxLength={300}
                    placeholder="www.suaempresa.com.br"
                    disabled={actionsDisabled}
                    onChange={(event) => setInputSite(event.target.value)}
                    onBlur={() => {
                      const normalized = normalizeCompanySite(inputSite);
                      if (normalized.ok) setInputSite(normalized.url);
                    }}
                  />
                  {inputErrors.companySite && (
                    <p role="alert" className="mt-1 text-xs text-[#b23a34]">
                      {inputErrors.companySite}
                    </p>
                  )}
                </div>

                {isBrazil && (
                  <div>
                    <label htmlFor="lead-cnpj" className="rd-label">CNPJ</label>
                    <input
                      id="lead-cnpj"
                      type="text"
                      autoComplete="off"
                      className={`rd-input font-medium ${inputErrors.cnpj ? "error" : ""}`}
                      value={inputCnpj}
                      maxLength={18}
                      placeholder="00.000.000/0000-00"
                      disabled={actionsDisabled}
                      onChange={(event) => setInputCnpj(maskCnpj(event.target.value))}
                    />
                    {inputErrors.cnpj && (
                      <p role="alert" className="mt-1 text-xs text-[#b23a34]">
                        {inputErrors.cnpj}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                  <button
                    type="submit"
                    className="rd-btn rd-btn--sm"
                    disabled={actionsDisabled}
                  >
                    {busy === "inputs" ? "Salvando…" : "Salvar site e CNPJ"}
                  </button>
                  {inputsSaved && (
                    <button
                      type="button"
                      className="rounded-full border border-rhema-lavender-light bg-transparent px-5 py-2.5 font-poppins text-sm font-medium text-rhema-dark/70 transition-all duration-300 hover:border-rhema-primary hover:text-rhema-primary disabled:opacity-50"
                      disabled={actionsDisabled}
                      onClick={() => void runGenerate(true)}
                    >
                      Regerar perfil com os novos dados
                    </button>
                  )}
                </div>
              </form>
            </section>

            {data.fontes && (
              <section className="rd-card mt-6 p-6">
                <h2 className="rd-h text-lg">Fontes consultadas</h2>
                <dl className="mt-5 grid gap-4 md:grid-cols-3">
                  <DataRow label="CNPJ">
                    <span className="block font-medium">
                      {CNPJ_STATUS_LABEL[data.fontes.cnpj.status] ?? data.fontes.cnpj.status}
                    </span>
                    {data.fontes.cnpj.dados && (
                      <span className="mt-1 block text-[#6e6e73]">
                        {data.fontes.cnpj.dados.razao_social}
                        {data.fontes.cnpj.dados.cnae_principal
                          ? ` · ${data.fontes.cnpj.dados.cnae_principal.descricao}`
                          : ""}
                        {data.fontes.cnpj.dados.municipio
                          ? ` · ${data.fontes.cnpj.dados.municipio}${
                              data.fontes.cnpj.dados.uf ? `/${data.fontes.cnpj.dados.uf}` : ""
                            }`
                          : ""}
                      </span>
                    )}
                  </DataRow>
                  <DataRow label="Site">
                    <span className="block font-medium">
                      {SITE_STATUS_LABEL[data.fontes.site.status] ?? data.fontes.site.status}
                    </span>
                    {data.fontes.site.titulo && (
                      <span className="mt-1 block text-[#6e6e73]">{data.fontes.site.titulo}</span>
                    )}
                    <span className="mt-1 block text-[#6e6e73]">
                      {data.fontes.site.caracteres} caracteres lidos
                    </span>
                  </DataRow>
                  <DataRow label="Frase">
                    {FRASE_STATUS_LABEL[data.fontes.frase.status] ?? data.fontes.frase.status}
                  </DataRow>
                </dl>
              </section>
            )}

            {data.identidade && (
              <section className="rd-card mt-6 p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="rd-h text-lg">Identidade</h2>
                  <span className={`rd-pill ${IDENTITY_TONE[data.identidade.status]}`}>
                    {IDENTITY_LABEL[data.identidade.status]}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-[#6e6e73]">
                    Confiança: {Math.round(data.identidade.confianca * 100)}%
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#6e6e73]">
                  {data.identidade.justificativa}
                </p>
                {data.identidade.alertas.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {data.identidade.alertas.map((alerta) => (
                      <li key={alerta} className="text-sm text-[#b23a34]">
                        {alerta}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {data.erro && (
              <p className="mt-4 rounded-xl bg-[#fbe9e8] px-4 py-3 text-sm text-[#b23a34]">
                {data.erro}
              </p>
            )}

            <section className="rd-card mt-6 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="rd-h text-lg">Perfil do negócio</h2>
                <span className="text-xs text-[#6e6e73]">
                  {data.editado ? "Perfil editado pelo gerente" : "Perfil gerado automaticamente"}
                </span>
              </div>
              <div className="mt-5">
                <BusinessProfileEditor
                  value={perfil}
                  segmento={segmento}
                  disabled={actionsDisabled}
                  onChange={handleProfileChange}
                />
              </div>
            </section>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rounded-full border border-rhema-lavender-light bg-transparent px-5 py-2.5 font-poppins text-sm font-medium text-rhema-dark/70 transition-all duration-300 hover:border-rhema-primary hover:text-rhema-primary disabled:opacity-50"
                disabled={saveDisabled}
                onClick={handleSave}
              >
                {busy === "save" ? "Salvando…" : "Salvar edição"}
              </button>
              <button
                type="button"
                className="rounded-full border border-rhema-lavender-light bg-transparent px-5 py-2.5 font-poppins text-sm font-medium text-rhema-dark/70 transition-all duration-300 hover:border-rhema-primary hover:text-rhema-primary disabled:opacity-50"
                disabled={actionsDisabled}
                onClick={data.status === "falha" ? () => void runGenerate(true) : handleRegenerate}
              >
                {data.status === "falha" ? "Tentar novamente" : "Regerar perfil"}
              </button>
              <button
                type="button"
                className="btn-primary px-5 py-2.5"
                disabled={!perfil || actionsDisabled}
                onClick={handleConfirm}
              >
                {busy === "confirm" ? "Enviando…" : "Confirmar e gerar"}
              </button>
              {canGenerateWithoutProfile && (
                <button
                  type="button"
                  className="rounded-full border border-[#1d1d1f1f] bg-transparent px-5 py-2.5 font-poppins text-sm font-medium text-[#6e6e73] transition-all duration-300 hover:border-[#b23a34] hover:text-[#b23a34] disabled:opacity-50"
                  disabled={actionsDisabled}
                  onClick={handleConfirmWithoutProfile}
                >
                  Gerar sem perfil
                </button>
              )}
            </div>
          </>
        )}

        {data?.confirmadoEm && (
          <p className="mt-4 text-xs text-[#707077]">
            Perfil confirmado em {new Date(data.confirmadoEm).toLocaleString("pt-BR")}
            {data.confirmadoPorEmail ? ` por ${data.confirmadoPorEmail}` : ""}.
          </p>
        )}
      </main>

      <ToastStack toasts={toasts} />
      <SiteFooter />
    </PageShell>
  );
}
