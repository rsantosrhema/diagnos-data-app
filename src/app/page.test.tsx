// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { LANDING_FAQ } from "@/lib/seo/faq";
import { buildLandingJsonLd } from "@/lib/seo/structured-data";
import { getSiteUrl } from "@/lib/seo/site-url";

const { pushMock, jsonLdCalls } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  jsonLdCalls: [] as object[],
}));

vi.mock("@/lib/seo/structured-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/seo/structured-data")>();
  return {
    ...actual,
    serializeJsonLd: (data: object) => {
      jsonLdCalls.push(data);
      return actual.serializeJsonLd(data);
    },
  };
});

vi.mock("@/lib/api/client", () => ({
  submitLead: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

vi.mock("@/lib/api/localidades-client", () => ({
  getSubdivisions: vi.fn(),
  getCities: vi.fn(),
}));

vi.mock("@/lib/analytics/client", () => ({
  track: vi.fn(),
  identifyLead: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

type Subdivision = { codigo: string; nome: string };

const SUBDIVISOES: Record<string, Subdivision[]> = {
  BR: [
    { codigo: "SP", nome: "São Paulo" },
    { codigo: "RJ", nome: "Rio de Janeiro" },
  ],
  AR: [
    { codigo: "B", nome: "Buenos Aires" },
    { codigo: "C", nome: "Cidade Autônoma de Buenos Aires" },
  ],
  CA: [],
};

const CIDADES: Record<string, string[]> = {
  "BR:SP": ["São Paulo", "Campinas", "Santos", "São José do Rio Preto"],
  "BR:RJ": ["Rio de Janeiro", "Niterói", "Campos dos Goytacazes"],
  "AR:B": ["La Plata", "Bahía Blanca"],
};

let HomePage: React.ComponentType;

beforeEach(async () => {
  vi.resetAllMocks();
  sessionStorage.clear();

  const api = await import("@/lib/api/client");
  vi.mocked(api.submitLead).mockResolvedValue({ ok: true, leadId: "lead-123" });

  const localidades = await import("@/lib/api/localidades-client");
  vi.mocked(localidades.getSubdivisions).mockImplementation(async (pais: string) =>
    SUBDIVISOES[pais] ?? [],
  );
  vi.mocked(localidades.getCities).mockImplementation(async (pais: string, estado: string) =>
    CIDADES[`${pais}:${estado}`] ?? [],
  );

  const mod = await import("./page");
  HomePage = mod.default;
});

function renderPage() {
  render(React.createElement(HomePage));
}

function getSelect(label: string): HTMLSelectElement {
  return screen.getByLabelText(label) as HTMLSelectElement;
}

function getPaisInput(): HTMLInputElement {
  return document.getElementById("pais") as HTMLInputElement;
}

function getEstadoInput(): HTMLInputElement {
  return document.getElementById("state") as HTMLInputElement;
}

function getCityInput(): HTMLInputElement {
  return document.getElementById("city") as HTMLInputElement;
}

function chooseCountry(texto: string, nome: string) {
  const pais = getPaisInput();
  fireEvent.focus(pais);
  fireEvent.change(pais, { target: { value: texto } });
  fireEvent.click(screen.getByRole("option", { name: nome }));
}

async function chooseState(codigo: string, nome: string) {
  const estado = getEstadoInput();
  fireEvent.focus(estado);
  fireEvent.change(estado, { target: { value: codigo } });
  fireEvent.click(screen.getByRole("option", { name: `${codigo} — ${nome}` }));
}

function chooseCity(nome: string) {
  const cidade = getCityInput();
  fireEvent.focus(cidade);
  fireEvent.change(cidade, { target: { value: nome } });
  fireEvent.click(screen.getByRole("option", { name: nome }));
}

function fillBaseForm() {
  fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "João Silva" } });
  fireEvent.change(screen.getByLabelText("Empresa"), { target: { value: "Corp LTDA" } });
  const cargo = getSelect("Cargo");
  fireEvent.change(cargo, { target: { value: cargo.options[1].value } });
  fireEvent.change(screen.getByLabelText("Email corporativo"), { target: { value: "joao@corp.com" } });
  fireEvent.change(screen.getByLabelText("Telefone"), { target: { value: "(11) 99999-9999" } });
}

function submitForm() {
  fireEvent.click(screen.getByRole("button", { name: /iniciar diagnóstico/i }));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("HomePage - localização do lead", () => {
  it("renderiza Estado como combobox e Cidade desabilitada antes do estado", async () => {
    renderPage();

    const estado = await screen.findByLabelText("Estado / província");
    expect(estado.tagName).toBe("INPUT");
    expect(estado.getAttribute("role")).toBe("combobox");

    fireEvent.focus(estado);
    expect(screen.getByRole("option", { name: "SP — São Paulo" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "RJ — Rio de Janeiro" })).toBeTruthy();

    const cidade = getCityInput();
    expect(cidade.tagName).toBe("INPUT");
    expect(cidade.disabled).toBe(true);
  });

  it("carrega as cidades ao escolher SP, habilita a Cidade e preserva os acentos", async () => {
    const localidades = await import("@/lib/api/localidades-client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");

    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("BR", "SP"));
    await waitFor(() => expect(getCityInput().disabled).toBe(false));

    fireEvent.focus(getCityInput());
    expect(screen.getByRole("option", { name: "São José do Rio Preto" })).toBeTruthy();
    expect(getCityInput().value).toBe("");
  });

  it("ao trocar o estado limpa a cidade escolhida e busca as cidades do novo estado", async () => {
    const localidades = await import("@/lib/api/localidades-client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");
    expect(getCityInput().value).toBe("Campinas");

    await chooseState("RJ", "Rio de Janeiro");

    expect(getCityInput().value).toBe("");
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("BR", "RJ"));
    fireEvent.focus(getCityInput());
    expect(screen.getByRole("option", { name: "Niterói" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Campinas" })).toBeNull();
  });

  it("mantém o Estado do Brasil com a lista estática quando a fonte de subdivisões falha", async () => {
    const api = await import("@/lib/api/client");
    const localidades = await import("@/lib/api/localidades-client");
    vi.mocked(localidades.getSubdivisions).mockRejectedValue(new Error("fonte fora do ar"));
    renderPage();

    const estado = await screen.findByLabelText("Estado / província");
    fireEvent.focus(estado);
    expect(screen.getByRole("option", { name: "SP — São Paulo" })).toBeTruthy();
    fireEvent.blur(estado);

    fillBaseForm();
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({
          pais: "BR",
          state: "SP",
          stateName: "São Paulo",
          city: "Campinas",
        }),
      ),
    );
  });

  it("vira campo de texto livre obrigatório quando a API de localidades falha", async () => {
    const api = await import("@/lib/api/client");
    const localidades = await import("@/lib/api/localidades-client");
    vi.mocked(localidades.getCities).mockRejectedValue(
      new api.ApiError("Falha na localidade", 502),
    );
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    await chooseState("SP", "São Paulo");

    await waitFor(() => expect(getCityInput().tagName).toBe("INPUT"));
    const cidade = screen.getByLabelText("Cidade") as HTMLInputElement;
    expect(cidade.type).toBe("text");

    fireEvent.change(cidade, { target: { value: "Santos" } });
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({ city: "Santos", state: "SP" }),
      ),
    );
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/diagnostico"));
  });

  it("vira campo de texto livre obrigatório quando a lista de cidades vem vazia", async () => {
    const api = await import("@/lib/api/client");
    const localidades = await import("@/lib/api/localidades-client");
    vi.mocked(localidades.getCities).mockResolvedValue([]);
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");

    await waitFor(() => expect(getCityInput().tagName).toBe("INPUT"));
    const cidade = screen.getByLabelText("Cidade") as HTMLInputElement;
    expect(cidade.type).toBe("text");

    fireEvent.change(cidade, { target: { value: "Santos" } });
    fillBaseForm();
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({ city: "Santos", state: "SP" }),
      ),
    );
  });

  it("valida Estado e Cidade obrigatórios e não chama o servidor", async () => {
    const api = await import("@/lib/api/client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    submitForm();

    expect(await screen.findByText("Informe o estado")).toBeTruthy();
    expect(screen.getByText("Informe a cidade")).toBeTruthy();
    expect(api.submitLead).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("envia cidade, estado e nome do estado no cadastro e navega para o diagnóstico", async () => {
    const api = await import("@/lib/api/client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("São José do Rio Preto");
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "João Silva",
          city: "São José do Rio Preto",
          state: "SP",
          stateName: "São Paulo",
        }),
      ),
    );
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/diagnostico"));
  });

  it("grava cidade, estado e nome do estado no lead da sessão após o envio", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");
    submitForm();

    await waitFor(() => {
      const stored = JSON.parse(sessionStorage.getItem("diagnos_lead") ?? "{}") as {
        leadId?: string;
        city?: string;
        state?: string;
        stateName?: string;
      };
      expect(stored.leadId).toBe("lead-123");
      expect(stored.city).toBe("Campinas");
      expect(stored.state).toBe("SP");
      expect(stored.stateName).toBe("São Paulo");
    });
  });

  it("ignora a resposta atrasada de um estado anterior", async () => {
    const localidades = await import("@/lib/api/localidades-client");
    const spRequest = deferred<string[]>();
    const rjRequest = deferred<string[]>();
    vi.mocked(localidades.getCities).mockReset();
    vi.mocked(localidades.getCities)
      .mockImplementationOnce(() => spRequest.promise)
      .mockImplementationOnce(() => rjRequest.promise);
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("BR", "SP"));

    await chooseState("RJ", "Rio de Janeiro");
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("BR", "RJ"));

    rjRequest.resolve(["Rio de Janeiro", "Niterói"]);
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    fireEvent.focus(getCityInput());
    expect(screen.getByRole("option", { name: "Niterói" })).toBeTruthy();

    spRequest.resolve(["São Paulo", "Campinas"]);
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("option", { name: "Campinas" })).toBeNull();
    expect(screen.queryByRole("option", { name: "São Paulo" })).toBeNull();
  });

  it("rejeição atrasada de um estado anterior não ativa o texto livre nem sobrescreve o atual", async () => {
    const localidades = await import("@/lib/api/localidades-client");
    const spRequest = deferred<string[]>();
    const rjRequest = deferred<string[]>();
    vi.mocked(localidades.getCities).mockReset();
    vi.mocked(localidades.getCities)
      .mockImplementationOnce(() => spRequest.promise)
      .mockImplementationOnce(() => rjRequest.promise);
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("BR", "SP"));

    await chooseState("RJ", "Rio de Janeiro");
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("BR", "RJ"));

    rjRequest.resolve(["Rio de Janeiro", "Niterói"]);
    await waitFor(() => expect(getCityInput().disabled).toBe(false));

    await act(async () => {
      spRequest.reject(new Error("timeout do estado anterior"));
      await Promise.resolve();
    });

    expect(getCityInput().tagName).toBe("INPUT");
    fireEvent.focus(getCityInput());
    expect(screen.getByRole("option", { name: "Niterói" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Campinas" })).toBeNull();
  });
});

describe("HomePage - país do lead", () => {
  it("mostra País com Brasil selecionado, Estado e Cidade como comboboxes", async () => {
    renderPage();

    expect(getPaisInput().value).toBe("Brasil");
    expect(await screen.findByLabelText("Estado / província")).toBeTruthy();
    expect(getCityInput().tagName).toBe("INPUT");
  });

  it("escolher Canadá sem subdivisões esconde o Estado e transforma a Cidade em texto livre vazio", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");

    chooseCountry("cana", "Canadá");

    expect(getPaisInput().value).toBe("Canadá");
    await waitFor(() => expect(screen.queryByLabelText("Estado / província")).toBeNull());
    const cidade = screen.getByLabelText("Cidade") as HTMLInputElement;
    expect(cidade.tagName).toBe("INPUT");
    expect(cidade.value).toBe("");
    expect(cidade.getAttribute("placeholder")).toBe("Cidade da empresa");
  });

  it("falha ao carregar os estados mantém o campo, avisa e permite tentar de novo", async () => {
    const localidades = await import("@/lib/api/localidades-client");
    let falhar = true;
    vi.mocked(localidades.getSubdivisions).mockImplementation(async (pais: string) => {
      if (pais === "AR" && falhar) throw new Error("Serviço de localidades indisponível");
      return SUBDIVISOES[pais] ?? [];
    });

    renderPage();
    await screen.findByLabelText("Estado / província");

    chooseCountry("arge", "Argentina");

    expect(await screen.findByText(/Não foi possível carregar os estados/)).toBeTruthy();
    expect(screen.getByLabelText("Estado / província")).toBeTruthy();
    expect((screen.getByLabelText("Cidade") as HTMLInputElement).tagName).toBe("INPUT");

    falhar = false;
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

    await waitFor(() =>
      expect(screen.queryByText(/Não foi possível carregar os estados/)).toBeNull(),
    );
    fireEvent.focus(getEstadoInput());
    expect(await screen.findByRole("option", { name: "B — Buenos Aires" })).toBeTruthy();
  });

  it("envia estadoIndisponivel quando o estado não carregou e conclui o cadastro", async () => {
    const localidades = await import("@/lib/api/localidades-client");
    vi.mocked(localidades.getSubdivisions).mockImplementation(async (pais: string) => {
      if (pais === "AR") throw new Error("Serviço de localidades indisponível");
      return SUBDIVISOES[pais] ?? [];
    });
    const api = await import("@/lib/api/client");

    renderPage();
    await screen.findByLabelText("Estado / província");
    chooseCountry("arge", "Argentina");
    await screen.findByText(/Não foi possível carregar os estados/);

    fillBaseForm();
    fireEvent.change(screen.getByLabelText("Cidade"), {
      target: { value: "La Plata" },
    });
    submitForm();

    await waitFor(() => expect(api.submitLead).toHaveBeenCalled());
    expect(api.submitLead).toHaveBeenCalledWith(
      expect.objectContaining({
        estadoIndisponivel: true,
        state: undefined,
        city: "La Plata",
      }),
    );
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/diagnostico"));
  });

  it("não renderiza atribuição de localidades no rodapé da landing", async () => {
    renderPage();

    expect(screen.queryByRole("link", { name: /créditos/i })).toBeNull();
    expect(screen.queryByText(/ODbL/)).toBeNull();
  });

  it("voltar para Brasil mostra o Estado de novo com a Cidade vazia", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");
    chooseCountry("cana", "Canadá");
    await waitFor(() => expect(screen.queryByLabelText("Estado / província")).toBeNull());
    fireEvent.change(screen.getByLabelText("Cidade"), { target: { value: "Toronto" } });

    chooseCountry("bras", "Brasil");

    expect(getPaisInput().value).toBe("Brasil");
    await screen.findByLabelText("Estado / província");
    expect(getEstadoInput().value).toBe("");
    expect(getCityInput().value).toBe("");
  });

  it("recolher o mesmo país mantém Estado e Cidade preenchidos", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");

    chooseCountry("bras", "Brasil");

    expect(getPaisInput().value).toBe("Brasil");
    expect(getEstadoInput().value).toBe("SP — São Paulo");
    expect(getCityInput().value).toBe("Campinas");
  });

  it("enviar Canadá sem cidade mostra erro e não chama o servidor", async () => {
    const api = await import("@/lib/api/client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    chooseCountry("cana", "Canadá");
    await waitFor(() => expect(screen.queryByLabelText("Estado / província")).toBeNull());
    submitForm();

    expect(await screen.findByText("Informe a cidade")).toBeTruthy();
    expect(api.submitLead).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("enviar Canadá com Toronto manda pais CA sem estado e grava na sessão", async () => {
    const api = await import("@/lib/api/client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    chooseCountry("cana", "Canadá");
    await waitFor(() => expect(screen.queryByLabelText("Estado / província")).toBeNull());
    fireEvent.change(screen.getByLabelText("Cidade"), { target: { value: "Toronto" } });
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({ pais: "CA", city: "Toronto" }),
      ),
    );
    const payload = vi.mocked(api.submitLead).mock.calls[0][0];
    expect(payload.state).toBeUndefined();

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/diagnostico"));
    const stored = JSON.parse(sessionStorage.getItem("diagnos_lead") ?? "{}") as {
      pais?: string;
    };
    expect(stored.pais).toBe("CA");
  });

  it("enviar Brasil completo manda pais BR com o estado", async () => {
    const api = await import("@/lib/api/client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({ pais: "BR", state: "SP", city: "Campinas" }),
      ),
    );
  });
});

describe("HomePage - leads de fora do Brasil (LOC-03..10, LOC-28)", () => {
  it("escolhe país, estado e cidade da lista e envia state, stateName e cidade canônica", async () => {
    const api = await import("@/lib/api/client");
    const localidades = await import("@/lib/api/localidades-client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    chooseCountry("arge", "Argentina");
    await waitFor(() => expect(localidades.getSubdivisions).toHaveBeenCalledWith("AR"));
    await screen.findByLabelText("Estado / província");
    await chooseState("B", "Buenos Aires");
    await waitFor(() => expect(localidades.getCities).toHaveBeenCalledWith("AR", "B"));
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("La Plata");
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({
          pais: "AR",
          state: "B",
          stateName: "Buenos Aires",
          city: "La Plata",
        }),
      ),
    );

    const stored = JSON.parse(sessionStorage.getItem("diagnos_lead") ?? "{}") as {
      state?: string;
      stateName?: string;
    };
    expect(stored.state).toBe("B");
    expect(stored.stateName).toBe("Buenos Aires");
  });

  it("trocar o país limpa o estado e a cidade", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");

    chooseCountry("arge", "Argentina");

    expect(getEstadoInput().value).toBe("");
    expect(getCityInput().value).toBe("");
  });

  it("oferece cidade em texto livre com cityManual fora do Brasil", async () => {
    const api = await import("@/lib/api/client");
    renderPage();

    await screen.findByLabelText("Estado / província");
    fillBaseForm();
    chooseCountry("arge", "Argentina");
    await screen.findByLabelText("Estado / província");
    await chooseState("B", "Buenos Aires");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));

    fireEvent.click(screen.getByText("Minha cidade não está na lista"));

    const cidade = screen.getByLabelText("Cidade") as HTMLInputElement;
    expect(cidade.tagName).toBe("INPUT");
    fireEvent.change(cidade, { target: { value: "Atlantis" } });
    submitForm();

    await waitFor(() =>
      expect(api.submitLead).toHaveBeenCalledWith(
        expect.objectContaining({
          pais: "AR",
          state: "B",
          city: "Atlantis",
          cityManual: true,
        }),
      ),
    );
  });

  it("não mostra o link de cidade manual para o Brasil", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));

    expect(screen.queryByText("Minha cidade não está na lista")).toBeNull();
  });

  it("mantém País e Estado no mesmo grid md:grid-cols-2 e a Cidade fora dele", async () => {
    renderPage();

    await screen.findByLabelText("Estado / província");

    const grid = screen.getByTestId("localizacao-pais-estado");
    expect(grid.className).toContain("md:grid-cols-2");
    expect(within(grid).getByLabelText("País")).toBeTruthy();
    expect(within(grid).getByLabelText("Estado / província")).toBeTruthy();
    expect(grid.contains(screen.getByLabelText("Cidade"))).toBe(false);
  });
});

describe("HomePage - hero Diagnos", () => {
  it("o título pergunta quanto os dados já falam, com a onda em dados já falam (HERO-01)", () => {
    renderPage();
    const title = screen.getByRole("heading", { level: 1 });
    expect(title.textContent).toBe("Quanto os seus dados já falam?");
    const wave = title.querySelector(".wave-text");
    expect(wave?.textContent).toBe("dados já falam");
  });

  it("exibe o rótulo Diagnóstico de maturidade de dados antes do H1 (CONT-01)", () => {
    renderPage();
    const title = screen.getByRole("heading", { level: 1 });
    const label = screen.getByText("Diagnóstico de maturidade de dados");
    expect(label.tagName).toBe("P");
    expect(label.className).not.toContain("sr-only");
    expect(label.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("abre o parágrafo do hero com a definição do Diagnos (CONT-02)", () => {
    renderPage();
    const definition = screen.getByText(/^O Diagnos é um diagnóstico gratuito de maturidade de dados/);
    expect(definition.tagName).toBe("P");
    expect(definition.textContent).toMatch(
      /^O Diagnos é um diagnóstico gratuito de maturidade de dados[.,]/,
    );
  });

  it("a barra tem o link O relatório para a seção #relatorio (PREV-09)", () => {
    renderPage();
    const link = screen.getByRole("link", { name: "O relatório" });
    expect(link.getAttribute("href")).toBe("#relatorio");
    expect(document.getElementById("relatorio")).not.toBeNull();
  });

  it("não usa rótulo em caixa-alta (DS-06)", () => {
    renderPage();
    expect(document.querySelector(".rd-eyebrow")).toBeNull();
  });
});

describe("HomePage - ordem e menu", () => {
  it("Como funciona vem antes de O que você recebe (HOW-01)", () => {
    renderPage();
    const hero = screen.getByRole("heading", { level: 1 });
    const how = document.getElementById("como-funciona")!;
    const report = document.getElementById("relatorio")!;
    expect(hero.compareDocumentPosition(how) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(how.compareDocumentPosition(report) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("Como funciona mantém o formato original: título, filete, sem custo e três passos (HOW-02, HOW-03)", () => {
    renderPage();
    const how = document.getElementById("como-funciona")!;
    expect(within(how).getByRole("heading", { level: 2 }).textContent).toBe("Como funciona");
    expect(within(how).getByText("Sem custo para começar")).toBeTruthy();
    const steps = within(how).getAllByRole("listitem");
    expect(steps.map((li) => li.querySelector("p")?.textContent)).toEqual(["01", "02", "03"]);
    expect(steps.map((li) => li.querySelector("h3")?.textContent)).toEqual([
      "Cadastre-se",
      "Responda o questionário",
      "Receba o relatório",
    ]);
    for (const li of steps) {
      const number = li.querySelector("p")!;
      expect(number.className).toContain("text-[72px]");
      expect(number.className).toContain("var(--step-number)");
      expect(number.className).not.toContain("var(--voice-tip)");
    }
    expect(steps[0].className).not.toContain("md:border-l");
    expect(steps[1].className).toContain("md:border-l");
    expect(steps[2].className).toContain("md:border-l");
    expect(how.querySelector("span.h-px")).not.toBeNull();
  });

  it("inclui JSON-LD com Organization, WebSite e Service na origem pública (CONT-16, CONT-17)", () => {
    jsonLdCalls.length = 0;
    renderPage();
    const script = document.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    const expected = buildLandingJsonLd(getSiteUrl());
    const data = JSON.parse(script!.textContent ?? "") as {
      "@graph": { "@type": string }[];
    };
    expect(data).toEqual(expected);
    expect(data["@graph"].map((node) => node["@type"])).toEqual([
      "Organization",
      "WebSite",
      "Service",
    ]);
    expect(jsonLdCalls.at(-1)).toEqual(expected);
    expect(script!.textContent).not.toContain("<");
  });

  it("serve H2, seis H3 e todas as respostas já no HTML do servidor (CONT-03)", () => {
    const html = renderToStaticMarkup(React.createElement(HomePage));
    const heading = html.indexOf("Perguntas frequentes");
    expect(heading).toBeGreaterThan(-1);
    const start = html.lastIndexOf("<section", heading);
    expect(start).toBeGreaterThan(-1);
    const section = html.slice(start, html.indexOf("</section>", start));

    expect(section).toContain("<h2");
    expect(section.match(/<h3\b/g)).toHaveLength(6);
    for (const item of LANDING_FAQ) {
      expect(section).toContain(item.question);
      for (const part of item.answer) {
        const expected = typeof part === "string" ? part.trim() : part.label;
        expect(section).toContain(expected);
      }
    }
    expect(section).toContain('href="/metodologia"');
    expect(section).toContain('href="/privacidade"');
  });

  it("mostra Perguntas frequentes com as seis perguntas na ordem e os dois links (CONT-03, CONT-05)", () => {
    renderPage();
    const heading = screen.getByRole("heading", { level: 2, name: "Perguntas frequentes" });
    const section = heading.closest("section")!;
    expect(section).not.toBeNull();

    const questions = within(section).getAllByRole("heading", { level: 3 });
    expect(questions.map((question) => question.textContent)).toEqual(
      LANDING_FAQ.map((item) => item.question),
    );

    for (const item of LANDING_FAQ) {
      const article = within(section)
        .getByRole("heading", { level: 3, name: item.question })
        .closest("article")!;
      for (const part of item.answer) {
        const expected = typeof part === "string" ? part.trim() : part.label;
        expect(article.textContent).toContain(expected);
      }
    }

    const metodologia = within(section).getByRole("link", { name: "Veja a metodologia" });
    expect(metodologia.getAttribute("href")).toBe("/metodologia");
    const privacidade = within(section).getByRole("link", { name: "Política de privacidade" });
    expect(privacidade.getAttribute("href")).toBe("/privacidade");
  });

  it("o botão Fazer diagnóstico do menu leva o foco ao primeiro campo (NAV-02)", () => {
    renderPage();
    const cta = screen.getByRole("button", { name: "Fazer diagnóstico" });
    expect(cta.className).toContain("rounded-full");
    expect(cta.querySelector(".voice-mark")).not.toBeNull();
    fireEvent.click(cta);
    expect(document.activeElement).toBe(screen.getByLabelText("Nome completo"));
  });
});

describe("HomePage - menu e onda", () => {
  it("passa Como funciona, O relatório e Painel gerencial ao menu, inclusive no hambúrguer (NAV-03)", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const panel = screen.getByRole("navigation", { name: "Menu" });
    expect(Array.from(panel.querySelectorAll("a")).map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Como funciona", "#como-funciona"],
      ["O relatório", "#relatorio"],
      ["Painel gerencial", "/admin"],
    ]);
  });

  it("a onda do hero recebe as 10 dimensões do contrato (HERO-04)", async () => {
    const { installCanvasEnv, resetCanvasEnv } = await import("@/components/motion/canvas-test-env");
    const { SCREENER_CONTRACT } = await import("@/lib/screener/contract");
    const { shortDimensionLabel } = await import("@/components/motion/MaturityWave");
    const env = installCanvasEnv({ reduce: true, width: 1400, height: 300 });
    Object.defineProperty(window, "innerWidth", { value: 1600, configurable: true });
    try {
      renderPage();
      const drawn = env.ctx!.fillText.mock.calls.map((call) => String(call[0]));
      for (const dim of SCREENER_CONTRACT.dimensoes) {
        expect(drawn).toContain(shortDimensionLabel(dim.nome));
      }
    } finally {
      resetCanvasEnv();
    }
  });
});

describe("HomePage - eventos de analytics", () => {
  async function renderReady() {
    renderPage();
    await screen.findByLabelText("Estado / província");
  }

  async function fillAndSubmit() {
    fillBaseForm();
    await chooseState("SP", "São Paulo");
    await waitFor(() => expect(getCityInput().disabled).toBe(false));
    chooseCity("Campinas");
    submitForm();
  }

  it("clique no CTA principal emite landing_cta_click uma vez por clique", async () => {
    await renderReady();
    const analytics = await import("@/lib/analytics/client");
    const cta = screen.getByRole("button", { name: "Fazer diagnóstico" });

    fireEvent.click(cta);
    fireEvent.click(cta);

    const clicks = vi.mocked(analytics.track).mock.calls.filter(([name]) => name === "landing_cta_click");
    expect(clicks).toEqual([["landing_cta_click"], ["landing_cta_click"]]);
  });

  it("foco no formulário emite lead_form_started uma única vez por carga", async () => {
    await renderReady();
    const analytics = await import("@/lib/analytics/client");
    expect(analytics.track).not.toHaveBeenCalled();

    fireEvent.focus(screen.getByLabelText("Nome completo"));
    fireEvent.focus(screen.getByLabelText("Email corporativo"));
    fireEvent.focus(screen.getByLabelText("Empresa"));

    const started = vi.mocked(analytics.track).mock.calls.filter(([name]) => name === "lead_form_started");
    expect(started).toEqual([["lead_form_started"]]);
  });

  it.each([400, 409])("emite lead_form_error com status %i sem dados do formulário", async (status) => {
    await renderReady();
    const api = await import("@/lib/api/client");
    vi.mocked(api.submitLead).mockRejectedValueOnce(new api.ApiError("Falha no cadastro", status));
    const analytics = await import("@/lib/analytics/client");

    await fillAndSubmit();

    await waitFor(() => expect(screen.getByText("Falha no cadastro")).toBeTruthy());
    const errors = vi.mocked(analytics.track).mock.calls.filter(([name]) => name === "lead_form_error");
    expect(errors).toEqual([["lead_form_error", { status }]]);
    const serialized = JSON.stringify(vi.mocked(analytics.track).mock.calls);
    expect(serialized).not.toContain("João Silva");
    expect(serialized).not.toContain("joao@corp.com");
    expect(serialized).not.toContain("Corp LTDA");
    expect(serialized).not.toContain("Falha no cadastro");
  });

  it("não emite lead_form_error para outros erros", async () => {
    await renderReady();
    const api = await import("@/lib/api/client");
    const analytics = await import("@/lib/analytics/client");

    vi.mocked(api.submitLead).mockRejectedValueOnce(new api.ApiError("Indisponível", 500));
    await fillAndSubmit();
    await waitFor(() => expect(screen.getByText("Indisponível")).toBeTruthy());

    vi.mocked(api.submitLead).mockRejectedValueOnce(new Error("Falha de rede"));
    submitForm();
    await waitFor(() => expect(screen.getByText("Falha de rede")).toBeTruthy());

    const errors = vi.mocked(analytics.track).mock.calls.filter(([name]) => name === "lead_form_error");
    expect(errors).toEqual([]);
  });

  it("chama identifyLead com o leadId depois de gravar a sessão e antes de redirecionar", async () => {
    await renderReady();
    const analytics = await import("@/lib/analytics/client");
    let storedAtIdentify: string | null = null;
    let pushCalledAtIdentify = true;
    vi.mocked(analytics.identifyLead).mockImplementationOnce(() => {
      storedAtIdentify = sessionStorage.getItem("diagnos_lead");
      pushCalledAtIdentify = pushMock.mock.calls.length > 0;
    });

    await fillAndSubmit();

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/diagnostico"));
    expect(analytics.identifyLead).toHaveBeenCalledTimes(1);
    expect(analytics.identifyLead).toHaveBeenCalledWith("lead-123");
    expect(JSON.parse(storedAtIdentify ?? "{}")).toMatchObject({ leadId: "lead-123" });
    expect(pushCalledAtIdentify).toBe(false);
    expect(vi.mocked(analytics.identifyLead).mock.invocationCallOrder[0]).toBeLessThan(
      pushMock.mock.invocationCallOrder[0],
    );
  });

  it.each([undefined, ""])("não chama identifyLead sem leadId (%s)", async (leadId) => {
    await renderReady();
    const api = await import("@/lib/api/client");
    const analytics = await import("@/lib/analytics/client");
    vi.mocked(api.submitLead).mockResolvedValueOnce({ ok: true, leadId });

    await fillAndSubmit();

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/diagnostico"));
    expect(analytics.identifyLead).not.toHaveBeenCalled();
  });
});
