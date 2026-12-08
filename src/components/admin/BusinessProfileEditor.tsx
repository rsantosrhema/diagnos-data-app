"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MODELOS_NEGOCIO,
  PUBLICOS,
  SEGMENTO_PARA_MODELO,
  businessProfileSchema,
  type BusinessProfile,
  type ModeloNegocio,
  type Publico,
} from "@/lib/business-profile/schema";

export const MODELO_NEGOCIO_LABEL: Record<ModeloNegocio, string> = {
  industria: "Indústria",
  distribuicao_atacado: "Distribuição / atacado",
  varejo_fisico: "Varejo físico",
  ecommerce: "E-commerce",
  servicos_b2b: "Serviços B2B",
  servicos_b2c: "Serviços B2C",
  software_saas: "Software / SaaS",
  saude: "Saúde",
  financeiro: "Financeiro",
  educacao: "Educação",
  agronegocio: "Agronegócio",
  construcao_imobiliario: "Construção / imobiliário",
  logistica_transporte: "Logística / transporte",
  holding_grupo: "Holding / grupo empresarial",
  setor_publico: "Setor público",
  outro: "Outro",
};

const LIST_LIMITS = {
  o_que_vende: 6,
  canais: 6,
  palavras_chave_mercado: 10,
  tipos_concorrente: 5,
} as const;

type ListField = keyof typeof LIST_LIMITS;

const FIELD_MESSAGES: Record<string, string> = {
  descricao_curta: "Descreva o negócio entre 10 e 300 caracteres",
  modelo_negocio: "Selecione o modelo de negócio",
  modelo_negocio_detalhe: "Informe o detalhe do modelo entre 3 e 200 caracteres",
  o_que_vende: "Informe de 1 a 6 itens, cada um com 2 a 120 caracteres",
  publico: "Selecione o público",
  clientes_alvo: "Informe o cliente-alvo entre 3 e 200 caracteres",
  canais: "Informe até 6 canais, cada um com 2 a 80 caracteres",
  palavras_chave_mercado: "Informe de 1 a 10 palavras-chave, cada uma com 2 a 60 caracteres",
  tipos_concorrente: "Informe de 1 a 5 tipos, cada um com 2 a 120 caracteres",
};

interface Draft {
  descricao_curta: string;
  modelo_negocio: ModeloNegocio;
  modelo_negocio_detalhe: string;
  o_que_vende: string[];
  publico: Publico;
  clientes_alvo: string;
  canais: string[];
  palavras_chave_mercado: string[];
  tipos_concorrente: string[];
}

export interface BusinessProfileEditorProps {
  value: BusinessProfile | null;
  segmento: string | null;
  disabled: boolean;
  onChange: (perfil: BusinessProfile | null, errors: Record<string, string>) => void;
}

function emptyDraft(segmento: string | null): Draft {
  const mapped = segmento ? SEGMENTO_PARA_MODELO[segmento] : undefined;
  return {
    descricao_curta: "",
    modelo_negocio: mapped ?? "outro",
    modelo_negocio_detalhe: "",
    o_que_vende: [""],
    publico: "B2B",
    clientes_alvo: "",
    canais: [],
    palavras_chave_mercado: [""],
    tipos_concorrente: [""],
  };
}

function toDraft(value: BusinessProfile | null, segmento: string | null): Draft {
  if (!value) return emptyDraft(segmento);
  return {
    descricao_curta: value.descricao_curta,
    modelo_negocio: value.modelo_negocio,
    modelo_negocio_detalhe: value.modelo_negocio_detalhe,
    o_que_vende: [...value.o_que_vende],
    publico: value.publico,
    clientes_alvo: value.clientes_alvo,
    canais: [...value.canais],
    palavras_chave_mercado: [...value.palavras_chave_mercado],
    tipos_concorrente: [...value.tipos_concorrente],
  };
}

function collectErrors(issues: { path: (string | number)[] }[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const root = String(issue.path[0] ?? "form");
    if (!errors[root]) errors[root] = FIELD_MESSAGES[root] ?? "Campo inválido";
  }
  return errors;
}

function ListEditor({
  label,
  name,
  items,
  max,
  disabled,
  error,
  onChange,
}: {
  label: string;
  name: ListField;
  items: string[];
  max: number;
  disabled: boolean;
  error?: string;
  onChange: (items: string[]) => void;
}) {
  return (
    <div>
      <span className="rd-label" id={`${name}-label`}>{label}</span>
      <div className="space-y-2" role="group" aria-labelledby={`${name}-label`}>
        {items.map((item, index) => (
          <div key={`${name}-${index}`} className="flex items-center gap-2">
            <input
              type="text"
              className="rd-input font-medium"
              aria-label={`${label} ${index + 1}`}
              value={item}
              disabled={disabled}
              onChange={(e) =>
                onChange(items.map((value, position) => (position === index ? e.target.value : value)))
              }
            />
            <button
              type="button"
              aria-label={`Remover ${label} ${index + 1}`}
              className="shrink-0 rounded-lg border border-[#1d1d1f1f] px-3 py-2 text-xs text-[#6e6e73] transition-colors hover:border-[#b23a34] hover:text-[#b23a34] disabled:opacity-40"
              disabled={disabled}
              onClick={() => onChange(items.filter((_, position) => position !== index))}
            >
              Remover
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        aria-label={`Adicionar ${label}`}
        className="mt-2 rounded-lg border border-[#1d1d1f1f] px-3 py-1.5 text-xs font-medium text-[#4a2c7d] transition-colors hover:border-[#4a2c7d] disabled:opacity-40"
        disabled={disabled || items.length >= max}
        onClick={() => onChange([...items, ""])}
      >
        Adicionar
      </button>
      <p className="mt-1 text-xs text-[#707077]">{items.length} de {max}</p>
      {error && (
        <p role="alert" className="mt-1 text-xs text-[#b23a34]">{error}</p>
      )}
    </div>
  );
}

export function BusinessProfileEditor({
  value,
  segmento,
  disabled,
  onChange,
}: BusinessProfileEditorProps) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(value, segmento));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lastEmitted = useRef<string>(JSON.stringify(value));
  const segmentoRef = useRef<string | null>(segmento);
  const draftRef = useRef<Draft>(draft);
  draftRef.current = draft;

  useEffect(() => {
    const incoming = JSON.stringify(value);
    const previousSegmento = segmentoRef.current;
    const segmentoChanged = previousSegmento !== segmento;
    segmentoRef.current = segmento;

    if (incoming !== lastEmitted.current) {
      lastEmitted.current = incoming;
      setDraft(toDraft(value, segmento));
      setErrors({});
      return;
    }

    // O segmento chega do portal depois do primeiro render em leads legados:
    // aplica o prefill apenas se o rascunho ainda estiver intocado.
    if (
      segmentoChanged &&
      value === null &&
      JSON.stringify(draftRef.current) === JSON.stringify(emptyDraft(previousSegmento))
    ) {
      setDraft(emptyDraft(segmento));
      setErrors({});
    }
  }, [value, segmento]);

  const emit = useCallback(
    (next: Draft) => {
      setDraft(next);
      const parsed = businessProfileSchema.safeParse(next);
      if (parsed.success) {
        lastEmitted.current = JSON.stringify(parsed.data);
        setErrors({});
        onChange(parsed.data, {});
        return;
      }
      const nextErrors = collectErrors(parsed.error.issues);
      setErrors(nextErrors);
      // A página controlada recebe `null` no ramo inválido; marcar o último valor
      // emitido como null evita que o efeito de sincronização apague o rascunho.
      lastEmitted.current = JSON.stringify(null);
      onChange(null, nextErrors);
    },
    [onChange],
  );

  const updateText =
    (field: "descricao_curta" | "modelo_negocio_detalhe" | "clientes_alvo") =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      emit({ ...draft, [field]: event.target.value });

  const updateList = (field: ListField) => (items: string[]) => emit({ ...draft, [field]: items });

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="profile-descricao-curta" className="rd-label">Descrição curta</label>
        <textarea
          id="profile-descricao-curta"
          className={`rd-input min-h-[84px] font-medium ${errors.descricao_curta ? "error" : ""}`}
          value={draft.descricao_curta}
          maxLength={300}
          disabled={disabled}
          onChange={updateText("descricao_curta")}
        />
        {errors.descricao_curta && (
          <p role="alert" className="mt-1 text-xs text-[#b23a34]">{errors.descricao_curta}</p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="profile-modelo-negocio" className="rd-label">Modelo de negócio</label>
          <select
            id="profile-modelo-negocio"
            className="rd-input font-medium"
            value={draft.modelo_negocio}
            disabled={disabled}
            onChange={(e) =>
              emit({ ...draft, modelo_negocio: e.target.value as ModeloNegocio })
            }
          >
            {MODELOS_NEGOCIO.map((modelo) => (
              <option key={modelo} value={modelo}>{MODELO_NEGOCIO_LABEL[modelo]}</option>
            ))}
          </select>
          {errors.modelo_negocio && (
            <p role="alert" className="mt-1 text-xs text-[#b23a34]">{errors.modelo_negocio}</p>
          )}
        </div>

        <div>
          <label htmlFor="profile-modelo-negocio-detalhe" className="rd-label">Detalhe do modelo de negócio</label>
          <input
            id="profile-modelo-negocio-detalhe"
            type="text"
            className="rd-input font-medium"
            value={draft.modelo_negocio_detalhe}
            maxLength={200}
            disabled={disabled}
            onChange={updateText("modelo_negocio_detalhe")}
          />
          {errors.modelo_negocio_detalhe && (
            <p role="alert" className="mt-1 text-xs text-[#b23a34]">{errors.modelo_negocio_detalhe}</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="profile-publico" className="rd-label">Público</label>
          <select
            id="profile-publico"
            className="rd-input font-medium"
            value={draft.publico}
            disabled={disabled}
            onChange={(e) => emit({ ...draft, publico: e.target.value as Publico })}
          >
            {PUBLICOS.map((publico) => (
              <option key={publico} value={publico}>{publico}</option>
            ))}
          </select>
          {errors.publico && (
            <p role="alert" className="mt-1 text-xs text-[#b23a34]">{errors.publico}</p>
          )}
        </div>

        <div>
          <label htmlFor="profile-clientes-alvo" className="rd-label">Clientes-alvo</label>
          <input
            id="profile-clientes-alvo"
            type="text"
            className="rd-input font-medium"
            value={draft.clientes_alvo}
            maxLength={200}
            disabled={disabled}
            onChange={updateText("clientes_alvo")}
          />
          {errors.clientes_alvo && (
            <p role="alert" className="mt-1 text-xs text-[#b23a34]">{errors.clientes_alvo}</p>
          )}
        </div>
      </div>

      <ListEditor
        label="O que vende"
        name="o_que_vende"
        items={draft.o_que_vende}
        max={LIST_LIMITS.o_que_vende}
        disabled={disabled}
        error={errors.o_que_vende}
        onChange={updateList("o_que_vende")}
      />

      <ListEditor
        label="Canais"
        name="canais"
        items={draft.canais}
        max={LIST_LIMITS.canais}
        disabled={disabled}
        error={errors.canais}
        onChange={updateList("canais")}
      />

      <ListEditor
        label="Palavras-chave de mercado"
        name="palavras_chave_mercado"
        items={draft.palavras_chave_mercado}
        max={LIST_LIMITS.palavras_chave_mercado}
        disabled={disabled}
        error={errors.palavras_chave_mercado}
        onChange={updateList("palavras_chave_mercado")}
      />

      <ListEditor
        label="Tipos de concorrente"
        name="tipos_concorrente"
        items={draft.tipos_concorrente}
        max={LIST_LIMITS.tipos_concorrente}
        disabled={disabled}
        error={errors.tipos_concorrente}
        onChange={updateList("tipos_concorrente")}
      />
    </div>
  );
}
