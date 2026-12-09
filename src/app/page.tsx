"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageShell, Toolbar, SiteFooter, Icon } from "./components/PageShell";
import { submitLead, type LeadInput } from "@/lib/api/client";
import { getCities, getSubdivisions, type Subdivision } from "@/lib/api/localidades-client";
import { CARGOS } from "@/lib/screener/contract";
import { ESTADOS } from "@/lib/localidades/estados";
import { LEAD_STORAGE_KEY, type StoredLead } from "@/lib/lead-storage";
import CountrySelect from "./components/CountrySelect";
import SearchableCombobox from "./components/SearchableCombobox";
import type { PaisCode } from "@/lib/geo/countries";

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
      router.push("/diagnostico");
    } catch (err) {
      setStatus("error");
      setServerError(
        err instanceof Error ? err.message : "Erro ao enviar cadastro",
      );
    }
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
        {errors[f.id] && <p className="mt-1 text-xs text-[#b23a34]">{errors[f.id]}</p>}
      </div>
    );
  }

  return (
    <PageShell>
      <Toolbar>
        <a href="#como-funciona" className="rd-link">Como funciona</a>
        <Link href="/admin" className="rd-link">Painel gerencial</Link>
      </Toolbar>

      <section className="rd-container grid flex-1 items-center gap-12 py-16 md:grid-cols-[1fr_512px] md:gap-24">
        <div className="max-w-[640px]">
          <p className="rd-eyebrow mb-5 flex items-center gap-3">
            <span className="h-0.5 w-4 bg-[#4a2c7d]" />
            Diagnóstico de maturidade de dados
          </p>
          <h1 className="rd-h text-4xl leading-[1.1] md:text-5xl">
            Sua empresa está pronta para{" "}
            <span className="text-[#3b2366]">extrair valor real</span> dos dados?
          </h1>
          <p className="mt-6 max-w-[580px] text-base leading-relaxed text-[#6e6e73] md:text-lg">
            Avalie o nível de maturidade da gestão de dados da sua empresa com base no
            framework DAMA-DMBOK. Receba um relatório completo com recomendações práticas.
          </p>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs text-[#6e6e73]">
            {([["layers", "Framework DAMA-DMBOK"], ["timer", "Menos de 10 minutos"], ["file", "Relatório executivo"]] as const).map(([icon, text]) => (
              <li key={text} className="flex items-center gap-2">
                <Icon name={icon} size={14} />
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="rd-card p-8 md:p-[34px]">
          <h2 className="rd-h text-[22px]">Comece seu diagnóstico</h2>
          <p className="mb-6 mt-1 text-[13px] text-[#6e6e73]">
            Preencha os dados abaixo para iniciar agora.
          </p>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
                    error={errors.state || (estadoErro ? "Estados indisponíveis" : undefined)}
                    describedBy={estadoErro ? "state-error" : undefined}
                    emptyText={
                      estadoErro ? "Estados indisponíveis" : "Nenhum estado encontrado"
                    }
                  />
                  {estadoErro && (
                    <p id="state-error" role="alert" className="mt-1 text-xs text-[#b23a34]">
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
                  className="mt-1 text-xs text-[#4a2c7d] underline"
                  onClick={handleCityManual}
                >
                  Minha cidade não está na lista
                </button>
              )}
              {errors.city && <p className="mt-1 text-xs text-[#b23a34]">{errors.city}</p>}
            </div>
            <div>
              <label htmlFor="role" className="rd-label">Cargo</label>
              <select
                id="role"
                className={`rd-input ${errors.role ? "error" : ""}`}
                value={form.role}
                onChange={(e) => update("role", e.target.value)}
              >
                <option value="" disabled>Selecione seu cargo</option>
                {CARGOS.map((cargo) => (
                  <option key={cargo} value={cargo}>{cargo}</option>
                ))}
              </select>
              {errors.role && <p className="mt-1 text-xs text-[#b23a34]">{errors.role}</p>}
            </div>
            {contactFields.map(renderField)}
            {serverError && (
              <p className="rounded-xl bg-[#f9eae8] p-3 text-sm text-[#b23a34]">{serverError}</p>
            )}
            <button type="submit" disabled={status === "submitting"} className="rd-btn mt-2 w-full">
              {status === "submitting" ? "Enviando..." : <>Iniciar diagnóstico <Icon name="arrowRight" /></>}
            </button>
          </form>
        </div>
      </section>

      <section id="como-funciona" className="rd-container pt-8">
        <div className="mb-4 flex items-center gap-4">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4a2c7d]">Como funciona</span>
          <span className="h-px flex-1 bg-[#1d1d1f1f]" />
          <span className="text-xs text-[#707077]">Sem custo para começar</span>
        </div>
        <div className="rd-card grid gap-8 p-9 md:grid-cols-3 md:gap-0 md:p-9">
          {[
            ["01", "Cadastre-se", "Preencha o formulário ao lado com seus dados e os da sua empresa. Leva menos de 1 minuto."],
            ["02", "Responda o questionário", "Perguntas sobre práticas de gestão de dados da sua empresa. Leva menos de 10 minutos."],
            ["03", "Receba o relatório", "Nosso time comercial analisa seu diagnóstico e envia um relatório detalhado com scores, recomendações e plano de ação."],
          ].map(([n, title, desc], i) => (
            <div key={n} className={`md:px-9 ${i > 0 ? "md:border-l md:border-[#1d1d1f12]" : "md:pl-0"}`}>
              <p className="font-poppins text-[72px] font-semibold leading-none text-[#c9bedb]">{n}</p>
              <h3 className="rd-h mt-6 text-[17px]">{title}</h3>
              <p className="mt-3 text-[13px] leading-relaxed text-[#6e6e73]">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <SiteFooter showAttribution={false} />
    </PageShell>
  );
}
