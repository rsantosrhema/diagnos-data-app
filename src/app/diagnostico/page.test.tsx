// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@/lib/api/client", () => ({
  submitScreener: vi.fn().mockResolvedValue({ ok: true }),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
}));

vi.mock("@/lib/analytics/client", () => ({
  track: vi.fn(),
  identifyLead: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children?: React.ReactNode;
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("../components/RhemaLogo", () => ({
  RhemaLogo: () => React.createElement("div", { "data-testid": "rhema-logo" }),
}));

vi.mock("../components/WaveDivider", () => ({
  WaveDivider: () => React.createElement("div", { "data-testid": "wave-divider" }),
}));

vi.mock("@/lib/screener/contract", () => ({
  SCREENER_CONTRACT: {
    meta: { aviso_metodologico: "Aviso metodológico de teste." },
    perguntas_contexto: [],
    perfil_empresa: [
      { id: "perfil_01", pergunta: "Qual o segmento?", opcoes: ["Indústria", "Varejo"] },
      { id: "perfil_02", pergunta: "Quantas pessoas?", opcoes: ["Até 50", "51 a 200"] },
      { id: "perfil_03", pergunta: "Qual o faturamento?", opcoes: ["Até R$ 5 mi", "R$ 5 a 50 mi"] },
    ],
    dimensoes: Array.from({ length: 10 }, (_, i) => ({
      id: `d${String(i + 1).padStart(2, "0")}`,
      nome: `Dimensão ${i + 1}`,
      peso: 10,
      pergunta: `Pergunta dimensão ${i + 1}?`,
      opcoes: [
        { nivel: 1, texto: "Não fazemos: sem prática" },
        { nivel: 2, texto: "Pontual: isolado" },
        { nivel: 3, texto: "Definido: documentado" },
        { nivel: 4, texto: "Gerenciado: medido" },
        { nivel: 5, texto: "Otimizado: automatizado" },
      ],
    })),
    pergunta_comercial: {
      id: "cta_01",
      pergunta: "Quanto custou?",
      opcoes: ["Até R$ 50 mil", "Mais de R$ 50 mil"],
    },
    scoring: {
      faixas: [
        { min: 1.0, max: 1.8, rotulo: "Inicial", descricao: "Desc inicial" },
        { min: 1.8, max: 2.6, rotulo: "Emergente", descricao: "Desc emergente" },
        { min: 2.6, max: 3.4, rotulo: "Estruturado", descricao: "Desc estruturado" },
        { min: 3.4, max: 4.2, rotulo: "Gerenciado", descricao: "Desc gerenciado" },
        { min: 4.2, max: 5.0, rotulo: "Otimizado", descricao: "Desc otimizado" },
      ],
    },
  },
  DIMENSION_IDS: Array.from({ length: 10 }, (_, i) => `d${String(i + 1).padStart(2, "0")}`),
  PERFIL_IDS: ["perfil_01", "perfil_02", "perfil_03"],
  COMMERCIAL_ID: "cta_01",
}));

let DiagnosticoPage: React.ComponentType;

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem(
    "diagnos_lead",
    JSON.stringify({
      leadId: "lead-1",
      name: "João Silva",
      email: "joao@corp.com",
      company: "Corp LTDA",
      role: "CTO",
    }),
  );
  vi.clearAllMocks();
  const mod = await import("./page");
  DiagnosticoPage = mod.default;
});

function clickNext() {
  fireEvent.click(screen.getByText(/próxima/i));
}

function selectSecondOption() {
  const buttons = screen.getAllByRole("button");
  const optionButtons = buttons.filter(
    (b) =>
      !b.textContent?.includes("Anterior") &&
      !b.textContent?.includes("Próxima") &&
      !b.textContent?.includes("Enviar"),
  );
  if (optionButtons.length >= 2) fireEvent.click(optionButtons[1]);
  else if (optionButtons.length >= 1) fireEvent.click(optionButtons[0]);
}

const DESCRIPTION = "Vendemos software de gestão de dados para indústrias.";
const SITE = "empresa.com.br";
const CNPJ = "11222333000181";

function fillBusinessFields(overrides: {
  description?: string;
  site?: string;
  cnpj?: string;
} = {}) {
  fireEvent.change(screen.getByLabelText(/o que sua empresa vende/i), {
    target: { value: overrides.description ?? DESCRIPTION },
  });
  fireEvent.change(screen.getByLabelText(/site da empresa/i), {
    target: { value: overrides.site ?? SITE },
  });
  const cnpjField = screen.queryByLabelText(/cnpj \(opcional\)/i);
  if (cnpjField) {
    fireEvent.change(cnpjField, { target: { value: overrides.cnpj ?? CNPJ } });
  }
}

function selectDropdownOption(labelPattern: string, optionIndex: number) {
  const select = screen.getByLabelText(new RegExp(labelPattern, "i")) as HTMLSelectElement;
  const options = select.querySelectorAll("option");
  const enabledOptions = Array.from(options).filter((o) => !o.disabled);
  if (enabledOptions[optionIndex]) {
    fireEvent.change(select, { target: { value: enabledOptions[optionIndex].value } });
  }
}

async function advanceThroughAllSteps() {
  // info step - greeting + 3 profile dropdowns
  await waitFor(() => {
    expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
  });
  selectDropdownOption("segmento", 0);
  selectDropdownOption("pessoas", 0);
  selectDropdownOption("faturamento", 0);
  fillBusinessFields();
  clickNext();

  // 10 dimension questions
  for (let i = 0; i < 10; i++) {
    await waitFor(() => selectSecondOption());
    clickNext();
  }

  // commercial question
  await waitFor(() => selectSecondOption());
  clickNext();

  // consent step - click checkbox
  await waitFor(() => {
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);
  });
}

describe("DiagnosticoPage", () => {
  it("renderiza o primeiro step com saudação e dropdowns de perfil", async () => {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
      expect(screen.getByText(/corp ltda/i)).toBeTruthy();
    });
    expect(screen.getByLabelText(/segmento/i)).toBeTruthy();
    expect(screen.getByLabelText(/pessoas/i)).toBeTruthy();
    expect(screen.getByLabelText(/faturamento/i)).toBeTruthy();
  });

  it("avança para dimensões após preencher perfil", async () => {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    selectDropdownOption("segmento", 0);
    selectDropdownOption("pessoas", 0);
    selectDropdownOption("faturamento", 0);
    fillBusinessFields();
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });
  });

  it("mostra erro ao tentar avançar sem selecionar perfil", async () => {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/selecione uma opção/i).length).toBeGreaterThan(0);
    });
  });

  it("salva dados no localStorage com envelope TTL", async () => {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    await waitFor(() => {
      const draft = JSON.parse(
        localStorage.getItem("diagnos_screener_draft") || "{}",
      );
      expect(draft.savedAt).toBeTruthy();
      expect(draft.data.name).toBe("João Silva");
    });
  });

  it("navega por todas as steps e chega no consentimento", async () => {
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      const consentElements = screen.getAllByText(/consentimento/i);
      expect(consentElements.length).toBeGreaterThan(0);
    });
  });

  it("envia o formulário com sucesso", async () => {
    const { submitScreener } = await import("@/lib/api/client");
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      const submitBtn = screen.getByText(/enviar diagnóstico/i);
      fireEvent.click(submitBtn);
    });

    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
      expect(submitScreener).toHaveBeenCalledWith(
        expect.objectContaining({
          leadId: "lead-1",
          name: "João Silva",
          email: "joao@corp.com",
          company: { name: "Corp LTDA", size: "Até 50" },
        }),
      );
    });
  });

  it("limpa localStorage e sessionStorage após envio bem-sucedido", async () => {
    localStorage.setItem(
      "diagnos_screener_draft",
      JSON.stringify({ name: "test" }),
    );
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      const submitBtn = screen.getByText(/enviar diagnóstico/i);
      fireEvent.click(submitBtn);
    });

    await waitFor(() => {
      expect(localStorage.getItem("diagnos_screener_draft")).toBeNull();
      expect(sessionStorage.getItem("diagnos_lead")).toBeNull();
    });
  });

  it("mostra progresso atualizado (13 steps no total)", async () => {
    render(React.createElement(DiagnosticoPage));
    expect(screen.getByText(/1 de 13/i)).toBeTruthy();
  });

  it("cabeçalho com marca de voz, 'Etapa 1 de' e barra de 1px, sem rd-eyebrow (WIZ-01)", () => {
    const { container } = render(React.createElement(DiagnosticoPage));
    expect(screen.getByText(/etapa 1 de 13/i)).toBeTruthy();
    expect(screen.getByText(/etapa 1 de 13/i).className).toContain("font-poppins");
    expect(container.querySelector(".voice-mark")).toBeTruthy();
    expect(container.querySelector(".rd-eyebrow")).toBeNull();
    expect(container.querySelector(".border-ink\\/15")).toBeTruthy();
    expect(container.querySelector(".bg-action")).toBeTruthy();
  });

  it("tela de sucesso destaca 'enviado' com a onda da marca (WIZ-01)", async () => {
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });

    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
    });
    const wave = document.querySelector(".wave-text");
    expect(wave?.textContent).toBe("enviado");
  });

  it("marca só a opção escolhida com data-selected (WIZ-02)", async () => {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    selectDropdownOption("segmento", 0);
    selectDropdownOption("pessoas", 0);
    selectDropdownOption("faturamento", 0);
    fillBusinessFields();
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });
    const options = () => Array.from(document.querySelectorAll<HTMLButtonElement>("button.rd-option"));
    expect(options().length).toBe(5);
    expect(options().every((o) => o.getAttribute("data-selected") === "false")).toBe(true);
    fireEvent.click(options()[2]);
    expect(options().map((o) => o.getAttribute("data-selected"))).toEqual(["false", "false", "true", "false", "false"]);
  });

  it("botão anterior desabilitado no primeiro step", () => {
    render(React.createElement(DiagnosticoPage));
    const prevBtn = screen.getByText(/anterior/i);
    expect(prevBtn.hasAttribute("disabled")).toBe(true);
  });
});

describe("DiagnosticoPage — campos do negócio", () => {
  function fillProfile() {
    selectDropdownOption("segmento", 0);
    selectDropdownOption("pessoas", 0);
    selectDropdownOption("faturamento", 0);
  }

  async function renderReady() {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
  }

  it("mostra frase, site e CNPJ opcional para lead BR (CNPJ-01)", async () => {
    await renderReady();
    expect(
      screen.getByLabelText(/em uma frase: o que sua empresa vende e para quem\?/i),
    ).toBeTruthy();
    expect(screen.getByLabelText(/site da empresa/i)).toBeTruthy();
    expect(screen.getByLabelText(/cnpj \(opcional\)/i)).toBeTruthy();
  });

  it("limita a frase a 1500 caracteres no textarea (FORM-03)", async () => {
    await renderReady();
    const textarea = screen.getByLabelText(
      /em uma frase: o que sua empresa vende e para quem\?/i,
    );
    expect(textarea.getAttribute("maxlength")).toBe("1500");
  });

  it("mostra o contador de caracteres da frase", async () => {
    await renderReady();
    expect(screen.getByText("0/1500")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/o que sua empresa vende/i), {
      target: { value: "abc" },
    });
    expect(screen.getByText("3/1500")).toBeTruthy();
  });

  it("bloqueia o avanço com frase de 29 caracteres (FORM-02)", async () => {
    await renderReady();
    fillProfile();
    fillBusinessFields({ description: "a".repeat(29) });
    clickNext();
    await waitFor(() => {
      expect(screen.getByText(/descreva em pelo menos 30 caracteres/i)).toBeTruthy();
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
  });

  it("conta a frase sem < e > na validação do cliente", async () => {
    await renderReady();
    fillProfile();
    fillBusinessFields({ description: "<".repeat(30) });
    clickNext();
    await waitFor(() => {
      expect(screen.getByText(/descreva em pelo menos 30 caracteres/i)).toBeTruthy();
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
  });

  it("aceita frase de 30 caracteres", async () => {
    await renderReady();
    fillProfile();
    fillBusinessFields({ description: "a".repeat(30) });
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });
  });

  it("bloqueia o avanço com site inválido (FORM-04)", async () => {
    await renderReady();
    fillProfile();
    fillBusinessFields({ site: "localhost" });
    clickNext();
    await waitFor(() => {
      expect(
        screen.getByText(/informe um site válido \(ex\.: www\.suaempresa\.com\.br\)/i),
      ).toBeTruthy();
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
  });

  it("bloqueia o avanço com CNPJ inválido quando preenchido (CNPJ-03)", async () => {
    await renderReady();
    fillProfile();
    fillBusinessFields();
    fireEvent.change(screen.getByLabelText(/cnpj \(opcional\)/i), {
      target: { value: "11222333000182" },
    });
    clickNext();
    await waitFor(() => {
      expect(screen.getByText(/informe um cnpj válido/i)).toBeTruthy();
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
  });

  it("permite avançar com CNPJ vazio para lead BR (CNPJ-02)", async () => {
    await renderReady();
    fillProfile();
    fillBusinessFields({ cnpj: "" });
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/informe um cnpj válido/i)).toBeNull();
    });
  });

  it("aplica a máscara 00.000.000/0000-00 e aceita letras (FORM-07)", async () => {
    await renderReady();
    const cnpjField = screen.getByLabelText(/cnpj \(opcional\)/i) as HTMLInputElement;

    fireEvent.change(cnpjField, { target: { value: "11222333000181" } });
    expect(cnpjField.value).toBe("11.222.333/0001-81");

    fireEvent.change(cnpjField, { target: { value: "12abc34501de35" } });
    expect(cnpjField.value).toBe("12.ABC.345/01DE-35");
  });

  it("lead fora do BR: esconde o CNPJ e não envia cnpj (FORM-06)", async () => {
    const { submitScreener } = await import("@/lib/api/client");
    sessionStorage.setItem(
      "diagnos_lead",
      JSON.stringify({
        leadId: "lead-1",
        name: "João Silva",
        email: "joao@corp.com",
        company: "Corp LTDA",
        role: "CTO",
        pais: "AR",
      }),
    );

    await renderReady();
    expect(screen.queryByLabelText(/cnpj \(opcional\)/i)).toBeNull();

    await advanceThroughAllSteps();

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });

    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
      const calls = (submitScreener as unknown as { mock: { calls: unknown[][] } })
        .mock.calls;
      const input = calls[0][0] as Record<string, unknown>;
      expect(input.businessDescription).toBe(DESCRIPTION);
      expect(input.companySite).toBe("https://empresa.com.br");
      expect("cnpj" in input).toBe(false);
    });
  });

  it("envia frase, site e CNPJ no submit para lead BR (FORM-08)", async () => {
    const { submitScreener } = await import("@/lib/api/client");
    await renderReady();
    await advanceThroughAllSteps();

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });

    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
      const calls = (submitScreener as unknown as { mock: { calls: unknown[][] } })
        .mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toMatchObject({
        businessDescription: DESCRIPTION,
        companySite: "https://empresa.com.br",
        cnpj: CNPJ,
      });
    });
  });

  it("omite a chave cnpj no submit quando o lead BR deixa o campo vazio (CNPJ-05)", async () => {
    const { submitScreener } = await import("@/lib/api/client");
    await renderReady();
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    selectDropdownOption("segmento", 0);
    selectDropdownOption("pessoas", 0);
    selectDropdownOption("faturamento", 0);
    fillBusinessFields({ cnpj: "" });
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });
    for (let i = 0; i < 10; i += 1) {
      await waitFor(() => selectSecondOption());
      clickNext();
    }
    await waitFor(() => selectSecondOption());
    clickNext();
    await waitFor(() => {
      fireEvent.click(screen.getByRole("checkbox"));
    });
    fireEvent.click(screen.getByText(/enviar diagnóstico/i));

    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
      const calls = (submitScreener as unknown as { mock: { calls: unknown[][] } })
        .mock.calls;
      expect(calls).toHaveLength(1);
      const input = calls[0][0] as Record<string, unknown>;
      expect(input.businessDescription).toBe(DESCRIPTION);
      expect(input.companySite).toBe("https://empresa.com.br");
      expect("cnpj" in input).toBe(false);
    });
  });

  it("restaura frase, site e CNPJ do rascunho (FORM-08)", async () => {
    const first = render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    fillBusinessFields({
      description: "Distribuímos insumos agrícolas para cooperativas do Paraná.",
      site: "https://www.insumos.com.br",
      cnpj: "11222333000181",
    });
    await waitFor(() => {
      const draft = JSON.parse(localStorage.getItem("diagnos_screener_draft") || "{}");
      expect(draft.data.businessDescription).toBe(
        "Distribuímos insumos agrícolas para cooperativas do Paraná.",
      );
    });
    first.unmount();

    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(
        (screen.getByLabelText(/o que sua empresa vende/i) as HTMLTextAreaElement).value,
      ).toBe("Distribuímos insumos agrícolas para cooperativas do Paraná.");
      expect((screen.getByLabelText(/site da empresa/i) as HTMLInputElement).value).toBe(
        "https://www.insumos.com.br",
      );
      expect((screen.getByLabelText(/cnpj \(opcional\)/i) as HTMLInputElement).value).toBe(
        "11.222.333/0001-81",
      );
    });
  });

  it("rascunho antigo sem os campos novos: campos vazios e obrigatórios", async () => {
    localStorage.setItem(
      "diagnos_screener_draft",
      JSON.stringify({
        savedAt: Date.now(),
        data: { leadId: "lead-1", name: "João Silva", email: "joao@corp.com" },
      }),
    );

    await renderReady();
    expect(
      (screen.getByLabelText(/o que sua empresa vende/i) as HTMLTextAreaElement).value,
    ).toBe("");
    expect((screen.getByLabelText(/site da empresa/i) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/cnpj \(opcional\)/i) as HTMLInputElement).value).toBe("");

    fillProfile();
    clickNext();
    await waitFor(() => {
      expect(screen.getByText(/descreva em pelo menos 30 caracteres/i)).toBeTruthy();
      expect(screen.getByText(/informe um site válido/i)).toBeTruthy();
      expect(screen.queryByText(/informe um cnpj válido/i)).toBeNull();
    });
  });
});

describe("DiagnosticoPage — eventos de analytics", () => {
  async function renderReady() {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
  }

  function fillValidInfo() {
    selectDropdownOption("segmento", 0);
    selectDropdownOption("pessoas", 0);
    selectDropdownOption("faturamento", 0);
    fillBusinessFields();
  }

  it("emite wizard_step_viewed a cada etapa exibida, de info a consent", async () => {
    const analytics = await import("@/lib/analytics/client");
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    const viewed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_step_viewed");
    expect(viewed).toEqual([
      ["wizard_step_viewed", { step: "info", index: 0 }],
      ["wizard_step_viewed", { step: "d01", index: 1 }],
      ["wizard_step_viewed", { step: "d02", index: 2 }],
      ["wizard_step_viewed", { step: "d03", index: 3 }],
      ["wizard_step_viewed", { step: "d04", index: 4 }],
      ["wizard_step_viewed", { step: "d05", index: 5 }],
      ["wizard_step_viewed", { step: "d06", index: 6 }],
      ["wizard_step_viewed", { step: "d07", index: 7 }],
      ["wizard_step_viewed", { step: "d08", index: 8 }],
      ["wizard_step_viewed", { step: "d09", index: 9 }],
      ["wizard_step_viewed", { step: "d10", index: 10 }],
      ["wizard_step_viewed", { step: "commercial", index: 11 }],
      ["wizard_step_viewed", { step: "consent", index: 12 }],
    ]);
  });

  it("emite wizard_step_viewed uma única vez para info no mount em StrictMode", async () => {
    const analytics = await import("@/lib/analytics/client");
    render(
      <React.StrictMode>
        <DiagnosticoPage />
      </React.StrictMode>,
    );
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });

    const viewed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_step_viewed");
    expect(viewed).toEqual([["wizard_step_viewed", { step: "info", index: 0 }]]);
  });

  it("emite wizard_step_viewed uma única vez para a dimensão ao avançar em StrictMode", async () => {
    const analytics = await import("@/lib/analytics/client");
    render(
      <React.StrictMode>
        <DiagnosticoPage />
      </React.StrictMode>,
    );
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });
    fillValidInfo();
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });

    const viewed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_step_viewed");
    expect(viewed).toEqual([
      ["wizard_step_viewed", { step: "info", index: 0 }],
      ["wizard_step_viewed", { step: "d01", index: 1 }],
    ]);
  });

  it("emite wizard_step_completed ao avançar com duração inteira em ms", async () => {
    const analytics = await import("@/lib/analytics/client");
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(1000);
    try {
      render(React.createElement(DiagnosticoPage));
      await waitFor(() => {
        expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
      });
      fillValidInfo();
      nowSpy.mockReturnValue(1249.6);
      clickNext();
      await waitFor(() => {
        expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
      });
      selectSecondOption();
      nowSpy.mockReturnValue(1500);
      clickNext();
      await waitFor(() => {
        expect(screen.getAllByText(/dimensão 2/i).length).toBeGreaterThan(0);
      });

      const completed = vi
        .mocked(analytics.track)
        .mock.calls.filter(([name]) => name === "wizard_step_completed");
      expect(completed).toEqual([
        ["wizard_step_completed", { step: "info", index: 0, durationMs: 250 }],
        ["wizard_step_completed", { step: "d01", index: 1, durationMs: 250 }],
      ]);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("nunca emite durationMs negativo em wizard_step_completed", async () => {
    const analytics = await import("@/lib/analytics/client");
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(2000);
    try {
      render(React.createElement(DiagnosticoPage));
      await waitFor(() => {
        expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
      });
      fillValidInfo();
      nowSpy.mockReturnValue(1500);
      clickNext();
      await waitFor(() => {
        expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
      });

      const completed = vi
        .mocked(analytics.track)
        .mock.calls.filter(([name]) => name === "wizard_step_completed");
      expect(completed).toEqual([
        ["wizard_step_completed", { step: "info", index: 0, durationMs: 0 }],
      ]);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("não emite wizard_step_completed quando a validação falha", async () => {
    const analytics = await import("@/lib/analytics/client");
    await renderReady();
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/selecione uma opção/i).length).toBeGreaterThan(0);
    });

    fillValidInfo();
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });
    clickNext();
    await waitFor(() => {
      expect(screen.getByText(/selecione uma opção/i)).toBeTruthy();
    });

    const completed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_step_completed");
    expect(completed).toHaveLength(1);
    const data = completed[0][1] as { step: string; index: number; durationMs: number };
    expect(data.step).toBe("info");
    expect(data.index).toBe(0);
    expect(Number.isInteger(data.durationMs)).toBe(true);
    expect(data.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("voltar não emite wizard_step_completed e registra a etapa anterior", async () => {
    const analytics = await import("@/lib/analytics/client");
    await renderReady();
    fillValidInfo();
    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByText(/anterior/i));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });

    const calls = vi.mocked(analytics.track).mock.calls;
    expect(calls.filter(([name]) => name === "wizard_step_completed")).toHaveLength(1);
    const viewed = calls.filter(([name]) => name === "wizard_step_viewed");
    expect(viewed[viewed.length - 1]).toEqual([
      "wizard_step_viewed",
      { step: "info", index: 0 },
    ]);
  });

  it("emite wizard_draft_resumed uma vez por carga com o índice do passo restaurado", async () => {
    localStorage.setItem(
      "diagnos_screener_draft",
      JSON.stringify({
        savedAt: Date.now(),
        data: {
          leadId: "lead-1",
          name: "João Silva",
          email: "joao@corp.com",
          company: "Corp LTDA",
          businessDescription: DESCRIPTION,
          companySite: SITE,
          cnpj: CNPJ,
          consent: false,
          profile: {
            perfil_01: "Indústria",
            perfil_02: "Até 50",
            perfil_03: "Até R$ 5 mi",
          },
          answers: { d01: 2 },
          commercialAnswer: "",
        },
      }),
    );
    const analytics = await import("@/lib/analytics/client");
    await renderReady();

    const resumedBefore = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_draft_resumed");
    expect(resumedBefore).toEqual([["wizard_draft_resumed", { index: 0 }]]);

    clickNext();
    await waitFor(() => {
      expect(screen.getAllByText(/dimensão 1/i).length).toBeGreaterThan(0);
    });
    const resumedAfter = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_draft_resumed");
    expect(resumedAfter).toEqual([["wizard_draft_resumed", { index: 0 }]]);
  });

  it("não emite wizard_draft_resumed sem rascunho no localStorage", async () => {
    const analytics = await import("@/lib/analytics/client");
    await renderReady();

    const resumed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_draft_resumed");
    expect(resumed).toEqual([]);
  });

  it("não emite wizard_draft_resumed com rascunho vazio no localStorage", async () => {
    localStorage.setItem(
      "diagnos_screener_draft",
      JSON.stringify({ savedAt: Date.now(), data: {} }),
    );
    const analytics = await import("@/lib/analytics/client");
    await renderReady();

    const resumed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_draft_resumed");
    expect(resumed).toEqual([]);
  });

  it("não emite wizard_draft_resumed com rascunho legado vazio no localStorage", async () => {
    localStorage.setItem("diagnos_screener_draft", JSON.stringify({}));
    const analytics = await import("@/lib/analytics/client");
    await renderReady();

    const resumed = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_draft_resumed");
    expect(resumed).toEqual([]);
  });

  it("emite wizard_submit_error com status quando o envio falha com ApiError", async () => {
    const analytics = await import("@/lib/analytics/client");
    const { submitScreener, ApiError } = await import("@/lib/api/client");
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();
    vi.mocked(submitScreener).mockRejectedValueOnce(new ApiError("Falha ao salvar", 500));

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });
    await waitFor(() => {
      expect(screen.getByText("Falha ao salvar")).toBeTruthy();
    });

    const errors = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_submit_error");
    expect(errors).toEqual([["wizard_submit_error", { status: 500 }]]);
  });

  it("não emite wizard_submit_error para erro que não é ApiError", async () => {
    const analytics = await import("@/lib/analytics/client");
    const { submitScreener } = await import("@/lib/api/client");
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();
    vi.mocked(submitScreener).mockRejectedValueOnce(new Error("Falha inesperada"));

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });
    await waitFor(() => {
      expect(screen.getByText("Erro ao enviar diagnóstico")).toBeTruthy();
    });

    const errors = vi
      .mocked(analytics.track)
      .mock.calls.filter(([name]) => name === "wizard_submit_error");
    expect(errors).toEqual([]);
  });

  it("não envia respostas, perfil, frase, nome nem e-mail ao track", async () => {
    const analytics = await import("@/lib/analytics/client");
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });
    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
    });

    const calls = vi.mocked(analytics.track).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(calls);
    expect(serialized).not.toContain("João Silva");
    expect(serialized).not.toContain("joao@corp.com");
    expect(serialized).not.toContain("Corp LTDA");
    expect(serialized).not.toContain(DESCRIPTION);
    expect(serialized).not.toContain("Indústria");
    expect(serialized).not.toContain("Até 50");
    expect(serialized).not.toContain("Até R$ 5 mi");
  });
});

describe("DiagnosticoPage — consentimento e privacidade", () => {
  const CONSENT_SENTENCE =
    "Medimos sua navegação sem cookies, identificada apenas por um código aleatório do cadastro. Saiba mais em /privacidade.";
  const CONSENT_TEXT =
    "Aviso metodológico de teste.\n\nMedimos sua navegação sem cookies, identificada apenas por um código aleatório do cadastro. Saiba mais em /privacidade.";

  it("não mostra a frase de medição nem o link de privacidade fora do consentimento", async () => {
    render(React.createElement(DiagnosticoPage));
    await waitFor(() => {
      expect(screen.getByText(/olá, joão silva/i)).toBeTruthy();
    });

    expect(screen.queryByText(CONSENT_SENTENCE)).toBeNull();
    expect(screen.queryByRole("link", { name: "Política de privacidade" })).toBeNull();
  });

  it("mostra a frase de medição e o link Política de privacidade na etapa de consentimento", async () => {
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      expect(screen.getByText(CONSENT_SENTENCE)).toBeTruthy();
    });
    const sentence = screen.getByText(CONSENT_SENTENCE);
    expect(sentence.closest("p")?.className).toContain("text-ink/70");
    const link = screen.getByRole("link", { name: "Política de privacidade" });
    expect(link.getAttribute("href")).toBe("/privacidade");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.className).toContain("text-accent");
  });

  it("envia consentText com o aviso metodológico seguido da frase de medição", async () => {
    const { submitScreener } = await import("@/lib/api/client");
    render(React.createElement(DiagnosticoPage));
    await advanceThroughAllSteps();

    await waitFor(() => {
      fireEvent.click(screen.getByText(/enviar diagnóstico/i));
    });
    await waitFor(() => {
      expect(screen.getByText(/diagnóstico enviado/i)).toBeTruthy();
    });

    expect(submitScreener).toHaveBeenCalledWith(
      expect.objectContaining({
        consent: true,
        consentText: CONSENT_TEXT,
      }),
    );
  });
});
