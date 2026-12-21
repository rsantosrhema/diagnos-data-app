"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageShell, Toolbar, SiteFooter, Icon } from "./components/PageShell";
import { HeroBackdrop } from "@/components/motion/HeroBackdrop";
import { VoiceMark } from "@/components/motion/VoiceMark";
import { MaturityWave } from "@/components/motion/MaturityWave";
import { ReportPreview } from "@/components/landing/ReportPreview";
import { PREVIEW_LEVELS, REPORT_PREVIEW } from "@/lib/report-preview/fixture";
import { LANDING_FAQ } from "@/lib/seo/faq";
import { getSiteUrl } from "@/lib/seo/site-url";
import { buildLandingJsonLd, serializeJsonLd } from "@/lib/seo/structured-data";
import { submitLead, ApiError, type LeadInput } from "@/lib/api/client";
import { identifyLead, track } from "@/lib/analytics/client";
import { getCities, getSubdivisions, type Subdivision } from "@/lib/api/localidades-client";
import { CARGOS, SCREENER_CONTRACT } from "@/lib/screener/contract";
import { ESTADOS } from "@/lib/localidades/estados";
import { LEAD_STORAGE_KEY, type StoredLead } from "@/lib/lead-storage";
import CountrySelect from "./components/CountrySelect";
import SearchableCombobox from "./components/SearchableCombobox";
import type { PaisCode } from "@/lib/geo/countries";

const NAV_LINKS = [
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#relatorio", label: "O relatório" },
  { href: "/admin", label: "Painel gerencial" },
];

const HERO_DIMENSIONS = SCREENER_CONTRACT.dimensoes.map((d) => ({ id: d.id, nome: d.nome }));

// Ordem de entrada de cada bloco do hero
function rise(order: number): CSSProperties {
  return { "--order": order } as CSSProperties;
}

function focusLeadForm() {
  const field = document.getElementById("name");
  if (!field) return;
  field.scrollIntoView?.({ behavior: "smooth", block: "center" });
  field.focus({ preventScroll: true });
}

type LeadForm = LeadInput & { city: string; state: string };

const INITIAL_FORM: LeadForm = {
  name: "",
  company: "",
  phone: "",
  email: "",
  role: "",
  website: "",
  pais: "BR",
  city: "",
  state: "",
  stateName: "",
};

export default function HomePage() {
  const router = useRouter();
  const [form, setForm] = useState<LeadForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof LeadForm, string>>>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [serverError, setServerError] = useState("");
  const [subdivisoes, setSubdivisoes] = useState<Subdivision[]>([]);
  const [loadingEstado, setLoadingEstado] = useState(true);
  const [estadoErro, setEstadoErro] = useState(false);
  const [estadoAttempt, setEstadoAttempt] = useState(0);
  const [cidades, setCidades] = useState<string[]>([]);
  const [loadingCidades, setLoadingCidades] = useState(false);
  const [cityFallback, setCityFallback] = useState(false);
  const [cityManual, setCityManual] = useState(false);
  const latestStateRequest = useRef(0);
  const latestCityRequest = useRef(0);
  const leadFormStarted = useRef(false);

  useEffect(() => {
    const requestId = latestStateRequest.current + 1;
    latestStateRequest.current = requestId;
    setLoadingEstado(true);
    setSubdivisoes([]);
    setEstadoErro(false);

    getSubdivisions(form.pais)
      .then((lista) => {
        if (latestStateRequest.current !== requestId) return;
        setSubdivisoes(lista);
      })
      .catch(() => {
        if (latestStateRequest.current !== requestId) return;
        if (form.pais === "BR") {
          setSubdivisoes(
            ESTADOS.map(({ sigla, nome }) => ({ codigo: sigla, nome })),
          );
          return;
        }
        // Falha de rede/servidor não é o mesmo que país sem subdivisões: manter o
        // campo visível (com aviso e recarga) evita perder o estado silenciosamente.
        setSubdivisoes([]);
        setEstadoErro(true);
      })
      .finally(() => {
        if (latestStateRequest.current === requestId) setLoadingEstado(false);
      });

    return () => {
      latestStateRequest.current += 1;
    };
  }, [form.pais, estadoAttempt]);

  async function loadCities(pais: string, estado: string) {
    const requestId = latestCityRequest.current + 1;
    latestCityRequest.current = requestId;
    setLoadingCidades(true);
    setCidades([]);
    setCityFallback(false);

    try {
      const lista = await getCities(pais, estado);
      if (latestCityRequest.current !== requestId) return;
      if (lista.length === 0) {
        setCityFallback(true);
        return;
      }
      setCidades(lista);
    } catch {
      if (latestCityRequest.current !== requestId) return;
      setCidades([]);
      setCityFallback(true);
    } finally {
      if (latestCityRequest.current === requestId) setLoadingCidades(false);
    }
  }

  function handleStateChange(codigo: string) {
    const subdivisao = subdivisoes.find((item) => item.codigo === codigo);
    latestCityRequest.current += 1;
    setForm((prev) => ({
      ...prev,
      state: codigo,
      stateName: subdivisao?.nome ?? "",
      city: "",
    }));
    setErrors((prev) => ({ ...prev, state: undefined, city: undefined }));
    setCidades([]);
    setCityFallback(false);
    setCityManual(false);
    setLoadingCidades(false);

    if (codigo) void loadCities(form.pais, codigo);
  }

  function handleCountryChange(code: PaisCode) {
    if (code === form.pais) return;
    latestCityRequest.current += 1;
    setForm((prev) => ({
      ...prev,
      pais: code,
      state: "",
      stateName: "",
      city: "",
    }));
    setErrors((prev) => ({
      ...prev,
      pais: undefined,
      state: undefined,
      city: undefined,
    }));
    setSubdivisoes([]);
    setEstadoErro(false);
    setLoadingEstado(true);
    setCidades([]);
    setCityFallback(false);
    setCityManual(false);
    setLoadingCidades(false);
  }

  function handleCityManual() {
    latestCityRequest.current += 1;
    setCityManual(true);
    setCityFallback(false);
    setCidades([]);
    setLoadingCidades(false);
    setForm((prev) => ({ ...prev, city: "" }));
    setErrors((prev) => ({ ...prev, city: undefined }));
  }

  const estadoListaVazia = !estadoErro && !loadingEstado && subdivisoes.length === 0;
  const mostrarEstado = !estadoListaVazia;
  const cidadeTexto = cityManual || cityFallback || estadoListaVazia || estadoErro;

  function validate(): boolean {
    const e: Partial<Record<keyof LeadForm, string>> = {};
    if (!form.pais) e.pais = "Selecione o país";
    if (form.name.trim().length < 2) e.name = "Informe seu nome completo";
    if (form.company.trim().length < 2) e.company = "Informe sua empresa";
    if (form.phone.trim().length < 8) e.phone = "Informe um telefone válido";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Informe um email válido";
    if (!estadoListaVazia && !estadoErro && !form.state) e.state = "Informe o estado";
    if (form.city.trim().length < 2) e.city = "Informe a cidade";
    if (!form.role) e.role = "Selecione seu cargo";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: FormEvent) {
    ev.preventDefault();
    setServerError("");
    if (!validate()) return;

    const stateName = subdivisoes.find((item) => item.codigo === form.state)?.nome;

    setStatus("submitting");
    try {
      const result = await submitLead({
        ...form,
        pais: form.pais,
        city: form.city.trim(),
        state: form.state || undefined,
        stateName: stateName || undefined,
        cityManual: cityManual || undefined,
        estadoIndisponivel: estadoErro || undefined,
      });
      try {
        const lead: StoredLead = {
          leadId: result.leadId ?? "",
          name: form.name.trim(),
          email: form.email.trim(),
          company: form.company.trim(),
          role: form.role,
          pais: form.pais,
          city: form.city.trim(),
          state: form.state,
          stateName: stateName ?? "",
        };
        sessionStorage.setItem(LEAD_STORAGE_KEY, JSON.stringify(lead));
      } catch {
        // storage indisponível: wizard segue com fallback por email
      }
      if (typeof result.leadId === "string" && result.leadId.length > 0) {
        identifyLead(result.leadId);
      }
      router.push("/diagnostico");
    } catch (err) {
      if (err instanceof ApiError && (err.status === 400 || err.status === 409)) {
        track("lead_form_error", { status: err.status });
      }
      setStatus("error");
      setServerError(
        err instanceof Error ? err.message : "Erro ao enviar cadastro",
      );
    }
  }

  function handleCtaClick() {
    track("landing_cta_click");
    focusLeadForm();
  }

  function handleFormFocus() {
    if (leadFormStarted.current) return;
    leadFormStarted.current = true;
    track("lead_form_started");
  }

  function update(field: keyof LeadForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  const fields = [
    { id: "name", label: "Nome completo", type: "text", placeholder: "Seu nome" },
    { id: "company", label: "Empresa", type: "text", placeholder: "Nome da empresa" },
  ] as const;
  const contactFields = [
    { id: "email", label: "Email corporativo", type: "email", placeholder: "voce@empresa.com" },
    { id: "phone", label: "Telefone", type: "tel", placeholder: "(11) 99999-9999" },
  ] as const;

  function renderField(f: { id: "name" | "company" | "email" | "phone"; label: string; type: string; placeholder: string }) {
    return (
      <div key={f.id}>
        <label htmlFor={f.id} className="rd-label">{f.label}</label>
        <input
          id={f.id}
          type={f.type}
          className={`rd-input ${errors[f.id] ? "error" : ""}`}
          placeholder={f.placeholder}
          value={form[f.id]}
          onChange={(e) => update(f.id, e.target.value)}
        />
        {errors[f.id] && <p className="mt-1 text-xs text-error">{errors[f.id]}</p>}
      </div>
    );
  }

  return (
    <PageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(buildLandingJsonLd(getSiteUrl())),
        }}
      />
      <Toolbar links={NAV_LINKS}>
        <button
          type="button"
          onClick={handleCtaClick}
          aria-label="Fazer diagnóstico"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-action font-poppins text-sm font-semibold tracking-[-0.032em] text-on-action transition-colors hover:bg-action-hover sm:w-auto sm:px-4 lg:h-11 lg:px-5"
        >
          <VoiceMark className="h-3.5 gap-[3px] [&>span]:w-[3px] [&>span]:bg-on-action" />
          <span className="hidden sm:inline">Fazer diagnóstico</span>
        </button>
      </Toolbar>

      <section className="relative overflow-hidden">
        <div
          style={rise(1)}
          className="hero-fade pointer-events-none absolute inset-x-0 top-0 h-[420px] [mask-image:linear-gradient(to_bottom,black,black_40%,transparent)] lg:h-[440px]"
        >
          <HeroBackdrop className="h-full w-full" />
        </div>
        <div className="rd-container relative grid items-start gap-12 pb-20 pt-12 lg:grid-cols-[minmax(0,1fr)_480px] lg:gap-16 lg:pt-16">
          <div className="min-w-0">
            <p
              style={rise(0)}
              className="mb-3 font-poppins text-sm font-medium tracking-[-0.032em] text-action"
            >
              Diagnóstico de maturidade de dados
            </p>
            <h1
              style={rise(0)}
              className="hero-rise text-[clamp(2.5rem,5.6vw,4.5rem)] font-semibold leading-[1.04] text-heading"
            >
              Quanto os seus <span className="wave-text font-bold">dados já falam</span>?
            </h1>
            <p
              style={rise(1)}
              className="hero-rise mt-6 max-w-[54ch] font-poppins text-lg leading-snug tracking-[-0.032em] text-ink/80"
            >
              O Diagnos é um diagnóstico gratuito de maturidade de dados. Avalia a sua empresa em 10
              dimensões do DAMA-DMBOK e entrega um relatório com o que priorizar, quem está à frente no seu
              setor e por onde começar.
            </p>
            <ul style={rise(2)} className="hero-rise mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm text-ink/70">
              {([["layers", "10 dimensões DAMA-DMBOK"], ["timer", "Menos de 10 minutos"], ["file", "Relatório executivo"]] as const).map(([icon, text]) => (
                <li key={text} className="flex items-center gap-2">
                  <Icon name={icon} size={15} className="text-action" />
                  {text}
                </li>
              ))}
            </ul>
            <div style={rise(3)} className="hero-fade mt-10">
              <MaturityWave
                dimensions={HERO_DIMENSIONS}
                levels={PREVIEW_LEVELS}
                band={REPORT_PREVIEW.score.faixa}
                className="h-[230px] w-full lg:h-[280px]"
              />
            </div>
          </div>

          <div style={rise(2)} className="hero-rise rd-card p-6 md:p-8">
            <h2 className="rd-h text-[22px]">Comece seu diagnóstico</h2>
            <p className="mb-6 mt-1 text-sm text-ink/70">
              Preencha os dados abaixo para iniciar agora.
            </p>
            <form onSubmit={handleSubmit} onFocus={handleFormFocus} className="space-y-4" noValidate>
              <input
                type="text"
                name="website"
                value={form.website}
                onChange={(e) => update("website", e.target.value)}
                className="hidden"
                tabIndex={-1}
                autoComplete="off"
              />
              {fields.map(renderField)}
              <div
                className="grid grid-cols-1 gap-4 md:grid-cols-2"
                data-testid="localizacao-pais-estado"
              >
                <CountrySelect
                  id="pais"
                  value={form.pais as PaisCode | ""}
                  onChange={handleCountryChange}
                  error={errors.pais}
                />
                {mostrarEstado && (
                  <div>
                    <SearchableCombobox
                      id="state"
                      label="Estado / província"
                      options={subdivisoes.map((subdivisao) => ({
                        value: subdivisao.codigo,
                        label: subdivisao.nome,
                        hint: subdivisao.codigo,
                      }))}
                      value={form.state}
                      onChange={handleStateChange}
                      placeholder="Selecione o estado"
                      loading={loadingEstado}
                      disabled={loadingEstado}
                      error={errors.state}
                      invalid={estadoErro}
                      describedBy={estadoErro ? "state-error" : undefined}
                      emptyText={estadoErro ? "Estados indisponíveis" : "Nenhum estado encontrado"}
                    />
                    {estadoErro && (
                      <p id="state-error" role="alert" className="mt-1 text-xs text-error">
                        Não foi possível carregar os estados.{" "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setEstadoAttempt((attempt) => attempt + 1)}
                        >
                          Tentar novamente
                        </button>
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div>
                {cidadeTexto ? (
                  <>
                    <label htmlFor="city" className="rd-label">Cidade</label>
                    <input
                      id="city"
                      type="text"
                      className={`rd-input ${errors.city ? "error" : ""}`}
                      placeholder={form.pais === "BR" ? "Sua cidade" : "Cidade da empresa"}
                      value={form.city}
                      onChange={(e) => update("city", e.target.value)}
                    />
                  </>
                ) : (
                  <SearchableCombobox
                    id="city"
                    label="Cidade"
                    options={cidades.map((nome) => ({ value: nome, label: nome }))}
                    value={form.city}
                    onChange={(nome) => update("city", nome)}
                    placeholder="Selecione sua cidade"
                    loading={loadingCidades}
                    disabled={!form.state || loadingCidades}
                    emptyText="Nenhuma cidade encontrada"
                  />
                )}
                {form.pais !== "BR" && !cityManual && !cityFallback && !estadoListaVazia && !estadoErro && (
                  <button
                    type="button"
                    className="mt-1 text-xs text-accent underline"
                    onClick={handleCityManual}
                  >
                    Minha cidade não está na lista
                  </button>
                )}
                {errors.city && <p className="mt-1 text-xs text-error">{errors.city}</p>}
              </div>
              <div>
                <label htmlFor="role" className="rd-label">Cargo</label>
                <select
                  id="role"
                  className={`rd-input ${form.role ? "" : "text-ink/45"} [&>option]:text-ink ${errors.role ? "error" : ""}`}
                  value={form.role}
                  onChange={(e) => update("role", e.target.value)}
                >
                  <option value="" disabled>Selecione seu cargo</option>
                  {CARGOS.map((cargo) => (
                    <option key={cargo} value={cargo}>{cargo}</option>
                  ))}
                </select>
                {errors.role && <p className="mt-1 text-xs text-error">{errors.role}</p>}
              </div>
              {contactFields.map(renderField)}
              {serverError && (
                <p className="rounded-xl bg-error/10 p-3 text-sm text-error">{serverError}</p>
              )}
              <button type="submit" disabled={status === "submitting"} className="rd-btn mt-2 w-full">
                {status === "submitting" ? "Enviando..." : <>Iniciar diagnóstico <Icon name="arrowRight" /></>}
              </button>
            </form>
          </div>
        </div>
      </section>

      <section id="como-funciona" aria-labelledby="como-funciona-titulo" className="rd-container pt-4">
        <div className="mb-4 flex items-center gap-4">
          <h2 id="como-funciona-titulo" className="font-poppins text-base font-semibold text-heading">
            Como funciona
          </h2>
          <span className="h-px flex-1 bg-ink/15" />
          <span className="text-xs text-ink/70">Sem custo para começar</span>
        </div>
        <ol className="rd-card grid gap-8 p-9 md:grid-cols-3 md:gap-0">
          {[
            ["01", "Cadastre-se", "Preencha o formulário ao lado com seus dados e os da sua empresa. Leva menos de 1 minuto."],
            ["02", "Responda o questionário", "Perguntas sobre práticas de gestão de dados da sua empresa. Leva menos de 10 minutos."],
            ["03", "Receba o relatório", "Nosso time comercial analisa seu diagnóstico e envia um relatório detalhado com scores, recomendações e plano de ação."],
          ].map(([n, title, desc], i) => (
            <li key={n} className={`md:px-9 ${i > 0 ? "md:border-l md:border-ink/15" : "md:pl-0"} ${i === 2 ? "md:pr-0" : ""}`}>
              <p className="font-poppins text-[72px] font-semibold leading-none tracking-[-0.032em] text-[color:var(--step-number)]">
                {n}
              </p>
              <h3 className="mt-6 text-[17px] text-heading">{title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-ink/80">{desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <ReportPreview />

      <section aria-labelledby="perguntas-frequentes-titulo" className="rd-container pb-4 pt-16">
        <h2 id="perguntas-frequentes-titulo" className="rd-h text-2xl">
          Perguntas frequentes
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {LANDING_FAQ.map((item) => (
            <article key={item.id} className="rd-card p-6">
              <h3 className="rd-h text-[17px]">{item.question}</h3>
              <p className="mt-3 text-sm leading-relaxed text-ink/80">
                {item.answer.map((part, index) =>
                  typeof part === "string" ? (
                    <span key={index}>{part}</span>
                  ) : (
                    <Link
                      key={index}
                      href={part.href}
                      className="text-accent underline underline-offset-2 hover:text-heading"
                    >
                      {part.label}
                    </Link>
                  ),
                )}
              </p>
            </article>
          ))}
        </div>
      </section>

      <SiteFooter />
    </PageShell>
  );
}
