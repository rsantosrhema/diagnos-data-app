"use client";

import { useState, useEffect, useCallback, useRef, type FormEvent } from "react";
import Link from "next/link";
import { PageShell, Toolbar, Icon } from "../components/PageShell";
import { VoiceMark } from "@/components/motion/VoiceMark";
import { submitScreener, ApiError } from "@/lib/api/client";
import { track } from "@/lib/analytics/client";
import { ANALYTICS_CONSENT_SENTENCE } from "@/lib/privacy/copy";
import {
  SCREENER_CONTRACT,
  DIMENSION_IDS,
  PERFIL_IDS,
  COMMERCIAL_ID,
} from "@/lib/screener/contract";
import {
  LEAD_STORAGE_KEY,
  readStoredLead,
  clearStoredLead,
} from "@/lib/lead-storage";
import { isValidCnpj, normalizeCnpj } from "@/lib/validation/cnpj";
import { normalizeCompanySite } from "@/lib/validation/site-url";

const STORAGE_KEY = "diagnos_screener_draft";
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const DESCRIPTION_MIN = 30;
const DESCRIPTION_MAX = 1500;

interface DraftEnvelope {
  savedAt: number;
  data: FormData;
}

interface FormData {
  leadId: string;
  name: string;
  email: string;
  company: string;
  businessDescription: string;
  companySite: string;
  cnpj: string;
  consent: boolean;
  profile: Record<string, string>;
  answers: Record<string, number>;
  commercialAnswer: string;
}

const EMPTY_FORM: FormData = {
  leadId: "",
  name: "",
  email: "",
  company: "",
  businessDescription: "",
  companySite: "",
  cnpj: "",
  consent: false,
  profile: {},
  answers: {},
  commercialAnswer: "",
};

const LEVEL_LABELS = [
  "Não fazemos",
  "Pontual",
  "Definido",
  "Gerenciado",
  "Otimizado",
];

type Step =
  | { kind: "info" }
  | { kind: "dimension"; index: number }
  | { kind: "commercial" }
  | { kind: "consent" };

const TOTAL_STEPS =
  1 + DIMENSION_IDS.length + 1 + 1; // info + dims + commercial + consent

function describeStep(step: Step): { step: string; index: number } {
  if (step.kind === "info") return { step: "info", index: 0 };
  if (step.kind === "dimension") {
    return { step: DIMENSION_IDS[step.index], index: 1 + step.index };
  }
  if (step.kind === "commercial") {
    return { step: "commercial", index: 1 + DIMENSION_IDS.length };
  }
  return { step: "consent", index: 1 + DIMENSION_IDS.length + 1 };
}

function stepKey(step: Step): string {
  return `${step.kind}-${step.kind === "dimension" ? step.index : 0}`;
}

function loadDraft(): FormData {
  if (typeof window === "undefined") return EMPTY_FORM;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_FORM;
    const parsed = JSON.parse(raw) as Partial<DraftEnvelope> | FormData;
    // envelope novo: expira após DRAFT_TTL_MS (PII não deve persistir indefinidamente)
    if ("savedAt" in parsed && parsed.savedAt && parsed.data) {
      if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
        localStorage.removeItem(STORAGE_KEY);
        return EMPTY_FORM;
      }
      return { ...EMPTY_FORM, ...(parsed.data as FormData) };
    }
    // formato legado (sem TTL): descartar para forçar re-save com envelope
    return { ...EMPTY_FORM, ...(parsed as FormData) };
  } catch {
    return EMPTY_FORM;
  }
}

function saveDraft(data: FormData): void {
  try {
    const envelope: DraftEnvelope = { savedAt: Date.now(), data };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // ignore
  }
}

// Máscara 00.000.000/0000-00; letras são aceitas nas 12 primeiras posições
// (CNPJ alfanumérico da IN RFB 2.229/2024).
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

function clearDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export default function DiagnosticoPage() {
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [step, setStep] = useState<Step>({ kind: "info" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [serverError, setServerError] = useState("");
  const [pais, setPais] = useState("BR");
  const stepShownAt = useRef(Date.now());
  const draftResumed = useRef(false);
  const lastStepKey = useRef<string | null>(null);

  useEffect(() => {
    const stored = readStoredLead();
    const draft = loadDraft();
    setPais(stored?.pais || "BR");
    setForm({
      ...draft,
      ...(stored
        ? {
            leadId: stored.leadId,
            name: stored.name,
            email: stored.email,
            company: stored.company,
          }
        : {}),
    });
    if (
      JSON.stringify(draft) !== JSON.stringify(EMPTY_FORM) &&
      !draftResumed.current
    ) {
      draftResumed.current = true;
      track("wizard_draft_resumed", { index: 0 });
    }
  }, []);

  useEffect(() => {
    stepShownAt.current = Date.now();
    const key = stepKey(step);
    if (lastStepKey.current === key) return;
    lastStepKey.current = key;
    track("wizard_step_viewed", describeStep(step));
  }, [step]);

  useEffect(() => {
    if (form !== EMPTY_FORM) saveDraft(form);
  }, [form]);

  const stepIndex = useCallback((): number => {
    if (step.kind === "info") return 0;
    if (step.kind === "dimension") return 1 + step.index;
    if (step.kind === "commercial") return 1 + DIMENSION_IDS.length;
    return 1 + DIMENSION_IDS.length + 1; // consent
  }, [step]);

  const progress = ((stepIndex() + 1) / TOTAL_STEPS) * 100;

  function update<K extends keyof FormData>(field: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  }

  function updateProfile(id: string, value: string) {
    setForm((prev) => ({
      ...prev,
      profile: { ...prev.profile, [id]: value },
    }));
    if (errors[`prof_${id}`]) setErrors((prev) => ({ ...prev, [`prof_${id}`]: "" }));
  }

  function updateAnswer(dimId: string, nivel: number) {
    setForm((prev) => ({
      ...prev,
      answers: { ...prev.answers, [dimId]: nivel },
    }));
    if (errors[`ans_${dimId}`]) setErrors((prev) => ({ ...prev, [`ans_${dimId}`]: "" }));
  }

  const isBrazil = pais === "BR";

  function validateInfo(): boolean {
    const e: Record<string, string> = {};
    for (const pid of PERFIL_IDS) {
      if (!form.profile[pid]) e[`prof_${pid}`] = "Selecione uma opção";
    }
    if (form.businessDescription.replace(/[<>]/g, "").trim().length < DESCRIPTION_MIN) {
      e.businessDescription = `Descreva em pelo menos ${DESCRIPTION_MIN} caracteres`;
    }
    if (!normalizeCompanySite(form.companySite).ok) {
      e.companySite = "Informe um site válido (ex.: www.suaempresa.com.br)";
    }
    if (isBrazil && form.cnpj.trim() !== "" && !isValidCnpj(form.cnpj)) {
      e.cnpj = "Informe um CNPJ válido";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function validateDimension(dimId: string): boolean {
    if (form.answers[dimId] !== undefined) return true;
    setErrors({ [`ans_${dimId}`]: "Selecione uma opção" });
    return false;
  }

  function validateConsent(): boolean {
    if (!form.consent) {
      setErrors({ consent: "É necessário consentir para receber o diagnóstico" });
      return false;
    }
    return true;
  }

  function emitStepCompleted() {
    const { step: name, index } = describeStep(step);
    const durationMs = Math.max(0, Math.round(Date.now() - stepShownAt.current));
    track("wizard_step_completed", { step: name, index, durationMs });
  }

  function goNext() {
    if (step.kind === "info") {
      if (!validateInfo()) return;
      emitStepCompleted();
      setStep({ kind: "dimension", index: 0 });
    } else if (step.kind === "dimension") {
      const dimId = DIMENSION_IDS[step.index];
      if (!validateDimension(dimId)) return;
      emitStepCompleted();
      if (step.index < DIMENSION_IDS.length - 1) {
        setStep({ kind: "dimension", index: step.index + 1 });
      } else {
        setStep({ kind: "commercial" });
      }
    } else if (step.kind === "commercial") {
      emitStepCompleted();
      setStep({ kind: "consent" });
    }
  }

  function goBack() {
    if (step.kind === "dimension") {
      if (step.index > 0) setStep({ kind: "dimension", index: step.index - 1 });
      else setStep({ kind: "info" });
    } else if (step.kind === "commercial") {
      setStep({ kind: "dimension", index: DIMENSION_IDS.length - 1 });
    } else if (step.kind === "consent") {
      setStep({ kind: "commercial" });
    }
  }

  async function handleSubmit() {
    if (!validateConsent()) return;
    setStatus("submitting");
    setServerError("");

    const site = normalizeCompanySite(form.companySite);

    try {
      await submitScreener({
        leadId: form.leadId || undefined,
        name: form.name.trim(),
        email: form.email.trim(),
        consent: form.consent,
        consentText: SCREENER_CONTRACT.meta.aviso_metodologico + "\n\n" + ANALYTICS_CONSENT_SENTENCE,
        context: {},
        profile: form.profile,
        answers: DIMENSION_IDS.map((id) => ({
          dimensionId: id,
          nivel: form.answers[id],
        })),
        commercialAnswer: form.commercialAnswer,
        company: {
          name: form.company.trim(),
          size: form.profile["perfil_02"],
        },
        businessDescription: form.businessDescription.trim(),
        companySite: site.ok ? site.url : form.companySite.trim(),
        ...(isBrazil && form.cnpj.trim() !== ""
          ? { cnpj: normalizeCnpj(form.cnpj) }
          : {}),
      });
      setStatus("success");
      clearDraft();
      try {
        sessionStorage.removeItem(LEAD_STORAGE_KEY);
      } catch {
        // ignore
      }
    } catch (err) {
      if (err instanceof ApiError) {
        track("wizard_submit_error", { status: err.status });
      }
      setStatus("error");
      setServerError(
        err instanceof ApiError ? err.message : "Erro ao enviar diagnóstico",
      );
    }
  }

  if (status === "success") {
    return (
      <PageShell>
        <Toolbar>
          <span className="rd-pill rd-pill--ok gap-1.5">
            <Icon name="check" size={11} /> Concluído
          </span>
        </Toolbar>
        <section className="flex flex-1 items-center justify-center px-6 pb-24">
          <div className="rd-card w-full max-w-[580px] p-11 text-center animate-fade-in-up">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-bg-surface text-accent">
              <Icon name="check" size={28} />
            </div>
            {/* A onda quebra a frase em spans; o sr-only preserva o título inteiro para leitores de tela. */}
            <h1 className="rd-h text-[32px]">
              <span className="sr-only">Diagnóstico enviado!</span>
              <span aria-hidden="true">
                Diagnóstico <span className="wave-text">enviado</span>!
              </span>
            </h1>
            <p className="mx-auto mt-3 max-w-[460px] text-[15px] leading-relaxed text-ink/70">
              Recebemos suas respostas. Nosso time comercial fará a análise e entrará em contato.
            </p>
            <div className="mx-auto my-7 h-px bg-ink/10" />
            <h2 className="rd-h text-[17px]">Obrigado!</h2>
            <p className="mt-2 text-[13px] text-ink/70">
              Nosso time comercial fará a análise do seu diagnóstico e entrará em contato.
            </p>
            <a href="/" className="rd-btn rd-btn--sm mt-7">
              Voltar ao início <Icon name="arrowRight" size={14} />
            </a>
          </div>
        </section>
      </PageShell>
    );
  }

  let questionTitle = "";
  let questionSub = "";
  let questionBody: React.ReactNode = null;

  const errorText = (msg?: string) =>
    msg ? <p className="mt-1 text-xs text-error">{msg}</p> : null;

  if (step.kind === "info") {
    questionTitle = `Olá, ${form.name || "visitante"}`;
    questionSub = `Responda essas perguntas para entendermos mais sobre a ${form.company || "sua empresa"}.`;
    questionBody = (
      <div className="space-y-5">
        {SCREENER_CONTRACT.perfil_empresa.map((profQ) => (
          <div key={profQ.id}>
            <label htmlFor={profQ.id} className="rd-label">{profQ.pergunta}</label>
            <select
              id={profQ.id}
              className={`rd-input h-[52px] font-medium ${errors[`prof_${profQ.id}`] ? "error" : ""} ${form.profile[profQ.id] ? "" : "text-ink/70"}`}
              value={form.profile[profQ.id] || ""}
              onChange={(e) => updateProfile(profQ.id, e.target.value)}
            >
              <option value="" disabled>Selecione</option>
              {profQ.opcoes.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            {errorText(errors[`prof_${profQ.id}`])}
          </div>
        ))}

        <div>
          <label htmlFor="businessDescription" className="rd-label">
            Em uma frase: o que sua empresa vende e para quem?
          </label>
          <textarea
            id="businessDescription"
            className={`rd-input h-auto min-h-[110px] py-3 leading-relaxed ${errors.businessDescription ? "error" : ""}`}
            value={form.businessDescription}
            maxLength={DESCRIPTION_MAX}
            rows={3}
            placeholder="Ex.: Fabricamos embalagens plásticas para indústrias de alimentos do interior de São Paulo."
            onChange={(e) => update("businessDescription", e.target.value)}
          />
          <p className="mt-1 text-right text-xs text-ink/70">
            {form.businessDescription.length}/{DESCRIPTION_MAX}
          </p>
          {errorText(errors.businessDescription)}
        </div>

        <div>
          <label htmlFor="companySite" className="rd-label">Site da empresa</label>
          <input
            id="companySite"
            type="text"
            inputMode="url"
            autoComplete="url"
            className={`rd-input font-medium ${errors.companySite ? "error" : ""}`}
            value={form.companySite}
            maxLength={300}
            placeholder="www.suaempresa.com.br"
            onChange={(e) => update("companySite", e.target.value)}
            onBlur={() => {
              const normalized = normalizeCompanySite(form.companySite);
              if (normalized.ok) update("companySite", normalized.url);
            }}
          />
          {errorText(errors.companySite)}
        </div>

        {isBrazil && (
          <div>
            <label htmlFor="cnpj" className="rd-label">CNPJ (opcional)</label>
            <input
              id="cnpj"
              type="text"
              autoComplete="off"
              className={`rd-input font-medium ${errors.cnpj ? "error" : ""}`}
              value={form.cnpj}
              maxLength={18}
              placeholder="00.000.000/0000-00"
              onChange={(e) => update("cnpj", maskCnpj(e.target.value))}
            />
            {errorText(errors.cnpj)}
          </div>
        )}
      </div>
    );
  } else if (step.kind === "dimension") {
    const dimId = DIMENSION_IDS[step.index];
    const dim = SCREENER_CONTRACT.dimensoes.find((d) => d.id === dimId)!;
    questionTitle = dim.pergunta;
    questionSub = "Escolha o nível que melhor descreve a realidade da empresa.";
    questionBody = (
      <div className="space-y-2.5">
        {dim.opcoes.map((opt) => {
          const isSelected = form.answers[dimId] === opt.nivel;
          return (
            <button key={opt.nivel} type="button" onClick={() => updateAnswer(dimId, opt.nivel)} className="rd-option" data-selected={isSelected}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${isSelected ? "bg-action text-on-action" : "bg-bg-surface text-ink/70"}`}>{opt.nivel}</span>
              <span className="flex-1">
                <span className="block text-sm font-semibold text-ink">{LEVEL_LABELS[opt.nivel - 1]}</span>
                <span className="mt-0.5 block text-xs text-ink/70">{opt.texto}</span>
              </span>
              {isSelected && <Icon name="check" className="text-action" />}
            </button>
          );
        })}
        {errorText(errors[`ans_${dimId}`])}
      </div>
    );
  } else if (step.kind === "commercial") {
    const cta = SCREENER_CONTRACT.pergunta_comercial;
    questionTitle = cta.pergunta;
    questionBody = (
      <div className="space-y-2.5">
        {cta.opcoes.map((opt) => {
          const isSelected = form.commercialAnswer === opt;
          return (
            <button key={opt} type="button" onClick={() => update("commercialAnswer", opt)} className="rd-option h-14" data-selected={isSelected}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${isSelected ? "border-action" : "border-ink/30"}`}>
                {isSelected && <span className="h-2.5 w-2.5 rounded-full bg-action" />}
              </span>
              <span className="text-sm text-ink">{opt}</span>
            </button>
          );
        })}
        <p className="flex items-center gap-2 pt-3 text-xs text-ink/70">
          <Icon name="info" size={14} />
          Pergunta não pontuada: entra como gancho comercial e qualificação de dor, não no cálculo de maturidade.
        </p>
      </div>
    );
  } else {
    questionTitle = "Consentimento";
    questionBody = (
      <div className="space-y-4">
        <p className="flex gap-3 rounded-xl bg-bg-surface p-4 text-[13px] leading-relaxed text-ink/70">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          {SCREENER_CONTRACT.meta.aviso_metodologico}
        </p>
        <p className="rounded-xl bg-bg-surface p-4 text-[13px] leading-relaxed text-ink/70">
          <span>{ANALYTICS_CONSENT_SENTENCE}</span>{" "}
          <Link
            href="/privacidade"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline"
          >
            Política de privacidade
          </Link>
        </p>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-ink/15 p-4">
          <input type="checkbox" checked={form.consent} onChange={(e) => update("consent", e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-action" />
          <span className="text-sm leading-relaxed text-ink/70">
            Autorizo o uso dos meus dados para fins de diagnóstico de maturidade de dados e contato comercial pela Rhema Data.
          </span>
        </label>
        {errorText(errors.consent)}
      </div>
    );
  }

  const isLastStep = step.kind === "consent";
  const dimBadge =
    step.kind === "dimension"
      ? SCREENER_CONTRACT.dimensoes[step.index].nome
      : step.kind === "commercial"
        ? "Comercial"
        : step.kind === "consent"
          ? "Consentimento"
          : "Seus dados";

  return (
    <PageShell>
      <Toolbar>
        <div className="flex items-center gap-3">
          <VoiceMark className="h-5" />
          <span className="font-poppins text-sm font-medium text-ink/80">
            Etapa {stepIndex() + 1} de {TOTAL_STEPS}
          </span>
        </div>
        <div className="hidden h-2 w-40 items-end border-b border-ink/15 sm:flex" aria-hidden="true">
          <div className="h-px bg-action" style={{ width: `${progress}%` }} />
        </div>
      </Toolbar>

      <section className="flex flex-1 items-start justify-center px-6 pb-32 pt-12 md:pt-16">
        <div className="rd-card w-full max-w-[760px] px-6 py-8 md:px-11 md:py-10 animate-fade-in" key={stepKey(step)}>
          <div className="flex flex-col gap-3.5 pb-7">
            <span className="rd-badge">{dimBadge}</span>
            <h2 className="rd-h text-2xl leading-tight md:text-[32px]">{questionTitle}</h2>
            {questionSub && <p className="text-sm text-ink/70">{questionSub}</p>}
          </div>
          {questionBody}
          {serverError && (
            <p className="mt-4 rounded-xl bg-error/10 p-3 text-sm text-error">{serverError}</p>
          )}
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 flex justify-center px-6 pb-6">
        <div className="flex w-full max-w-[1280px] items-center justify-between rounded-2xl border border-ink/15 bg-white px-6 py-4">
          <button type="button" onClick={goBack} disabled={step.kind === "info"} className="rd-link flex items-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed">
            <Icon name="arrowLeft" size={14} /> Anterior
          </button>
          {isLastStep ? (
            <button type="button" onClick={handleSubmit} disabled={!form.consent || status === "submitting"} className="rd-btn rd-btn--sm">
              {status === "submitting" ? "Enviando..." : <>Enviar diagnóstico <Icon name="arrowRight" size={14} /></>}
            </button>
          ) : (
            <button type="button" onClick={goNext} className="rd-btn rd-btn--sm">
              Próxima <Icon name="arrowRight" size={14} />
            </button>
          )}
        </div>
      </div>
    </PageShell>
  );
}
