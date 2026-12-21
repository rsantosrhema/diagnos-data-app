// @vitest-environment jsdom
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

const pushMock = vi.hoisted(() => vi.fn());
const searchParamsMock = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock("@/lib/api/client", () => ({
  getManagerPortal: vi.fn(),
  createShareLink: vi.fn(),
  revokeShareLink: vi.fn(),
  generateReport: vi.fn(),
  downloadReportPdf: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ leadId: "lead-1" }),
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => searchParamsMock.current,
}));

vi.mock("../../../components/RhemaLogo", () => ({
  RhemaLogo: () => React.createElement("div", { "data-testid": "rhema-logo" }),
}));

vi.mock("../../../components/WaveDivider", () => ({
  WaveDivider: () => React.createElement("div", { "data-testid": "wave-divider" }),
}));

import {
  getManagerPortal,
  createShareLink,
  revokeShareLink,
  generateReport,
  downloadReportPdf,
  ApiError,
} from "@/lib/api/client";

const STAGE = {
  rotulo: "Estruturado",
  cor: "#4A2C7D",
  range: { min: 2.6, max: 3.4 },
  descricaoExecutiva: "Base técnica existe. O gargalo costuma ser governança e processo.",
  caracteristicas: ["Data warehouse em operação."],
  sinaisRisco: ["Governança não pauta decisões."],
  comoSubir: ["Formalize políticas de dados."],
};

const DIMS = Array.from({ length: 10 }, (_, i) => ({
  id: `d${String(i + 1).padStart(2, "0")}`,
  name: `Dimensão ${i + 1}`,
  nivel: (i % 5) + 1,
  peso: 10,
  score: ((i % 5) + 1) * 10,
  pergunta: `Pergunta dimensão ${i + 1}?`,
  resposta: "Pontual: isolado",
}));

function portalFixture(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    lead: { id: "lead-1", name: "João Silva", company: "Corp LTDA" },
    email: "joao@corp.com",
    score: { valor: 3.1, faixa: "Estruturado", descricao: "Desc estruturado" },
    dimensions: DIMS,
    risk: { id: "d03", name: "Dimensão 3", nivel: 1 },
    imbalance: false,
    stage: STAGE,
    analysisStatus: "analisado",
    analysis: {
      resumo: "Resumo da análise.",
      dores: [
        {
          dimensao_id: "d01",
          dimensao: "Dimensão 1",
          dor: "Governança sem dono executivo.",
          evidencia_mercado: true,
          confianca: 0.9,
        },
      ],
      contexto_concorrentes: [
        {
          nome: "Concorrente A",
          contexto: "Atua no mesmo segmento.",
          url: "https://a.com",
          diferencial: "Antecipação de demanda.",
        },
      ],
    },
    insights: {
      bullets: [
        {
          texto: "Governança sem dono executivo atrasa decisões.",
          prioridade: "alta",
          titulo: "Governança sem dono",
          dimensao_ids: ["d01", "d03"],
          proximo_passo: "Nomear executivo.",
        },
      ],
    },
    sources: [{ url: "https://exa.com/relatorio", titulo: "Relatório setorial" }],
    commercialAnswer: "Até R$ 50 mil",
    share: { active: false, url: null, expiresAt: null },
    analytics: { leadId: "lead-1", dashboardUrl: null },
    ...overrides,
  };
}

function mockPortal(data: unknown) {
  (getManagerPortal as ReturnType<typeof vi.fn>).mockResolvedValue(data);
}

beforeEach(() => {
  vi.clearAllMocks();
  searchParamsMock.current = new URLSearchParams();
  (getManagerPortal as ReturnType<typeof vi.fn>).mockReset();
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

describe("Página portal do gerente", () => {
  it("renderiza as 6 seções com análise completa", async () => {
    mockPortal(portalFixture());
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Estruturado");
    expect(screen.getByText("João Silva")).toBeTruthy();
    expect(screen.getByText(/Base técnica existe/)).toBeTruthy();
    expect(screen.getByText(/Nível por dimensão/)).toBeTruthy();
    expect(screen.getByText("Pergunta dimensão 1?")).toBeTruthy();
    expect(screen.getByText("Concorrente A")).toBeTruthy();
    expect(screen.getByText("Governança sem dono")).toBeTruthy();
    // PORT-07: fontes recolhidas por padrão no modo gerente
    fireEvent.click(screen.getByRole("button", { name: "Mostrar fontes (1)" }));
    expect(screen.getByText("Relatório setorial")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copiar link cliente" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /revogar/i })).toBeNull();
  });

  it("Exportar PDF baixa o relatório do lead", async () => {
    mockPortal(portalFixture());
    vi.mocked(downloadReportPdf).mockResolvedValue({
      blob: new Blob(["pdf"]),
      filename: "relatorio.pdf",
    });
    window.URL.createObjectURL = vi.fn(() => "blob:x");
    window.URL.revokeObjectURL = vi.fn();
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: /exportar pdf/i }));
    await waitFor(() => expect(downloadReportPdf).toHaveBeenCalledWith("lead-1"));
    await screen.findByText("Download do relatório iniciado");
  });

  it("análise pendente mostra placeholder sem esconder diagnóstico", async () => {
    mockPortal(portalFixture({ analysisStatus: "pendente", analysis: undefined, insights: undefined }));
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Análise de mercado em processamento...");
    expect(screen.getByText("Estruturado")).toBeTruthy();
    expect(
      within(screen.getByTestId("analysis-placeholder")).queryByRole("button"),
    ).toBeNull();
  });

  it("falha mostra placeholder com botão Gerar relatório que leva à revisão do perfil", async () => {
    mockPortal(portalFixture({ analysisStatus: "falha", analysis: undefined, insights: undefined }));
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Não foi possível concluir a análise");
    fireEvent.click(
      within(screen.getByTestId("analysis-placeholder")).getByRole("button", {
        name: "Gerar relatório",
      }),
    );
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/admin/leads/lead-1/perfil");
    });
  });

  it("Gerar relatório no detalhe navega para a revisão do perfil sem chamar o reprocess", async () => {
    mockPortal(portalFixture());
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: "Gerar relatório" }));
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/admin/leads/lead-1/perfil");
    });
    expect(generateReport).not.toHaveBeenCalled();
  });

  it("mostra o toast de relatório enfileirado ao chegar da revisão", async () => {
    searchParamsMock.current = new URLSearchParams("enfileirado=1");
    mockPortal(portalFixture());
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Relatório enfileirado — atualizando automaticamente");
    expect(screen.getByText("João Silva")).toBeTruthy();
  });

  it("401 mostra estado oferecendo voltar ao /admin sem dados do lead", async () => {
    (getManagerPortal as ReturnType<typeof vi.fn>).mockRejectedValue(
      new ApiError("Não autorizado", 401),
    );
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Acesso não autorizado");
    const backLinks = screen.getAllByRole("link", { name: "Voltar ao painel" });
    expect(backLinks.length).toBeGreaterThan(0);
    expect(backLinks.every((link) => link.getAttribute("href") === "/admin")).toBe(true);
    expect(screen.queryByText("Estruturado")).toBeNull();
    expect(screen.queryByText("João Silva")).toBeNull();
  });

  it("404 mostra Diagnóstico não encontrado", async () => {
    (getManagerPortal as ReturnType<typeof vi.fn>).mockRejectedValue(
      new ApiError("Diagnóstico não encontrado", 404),
    );
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Diagnóstico não encontrado");
  });

  it("insight card com dimensao_ids limpa via Limpar filtro", async () => {
    mockPortal(portalFixture());
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Governança sem dono");
    expect(screen.queryByRole("button", { name: "Limpar filtro" })).toBeNull();
    fireEvent.click(screen.getByText("Governança sem dono"));
    expect(screen.getByRole("button", { name: "Limpar filtro" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtro" }));
    expect(screen.queryByRole("button", { name: "Limpar filtro" })).toBeNull();
  });

  it("copiar link gera, copia URL absoluta e exibe toast com validade", async () => {
    mockPortal(portalFixture({ share: { active: false, url: null, expiresAt: null } }));
    (createShareLink as ReturnType<typeof vi.fn>).mockResolvedValue({
      url: "/r/novotok",
      expiresAt: "2027-01-06T10:00:00.000Z",
    });
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: "Copiar link cliente" }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith("http://localhost:3000/r/novotok");
    });
    await waitFor(() => {
      expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    });
  });

  it("link ativo permite revogar via revokeShareLink", async () => {
    mockPortal(portalFixture({ share: { active: true, url: "/r/tok", expiresAt: "2027-01-06T10:00:00.000Z" } }));
    (revokeShareLink as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true });
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: /revogar/i }));
    await waitFor(() => {
      expect(revokeShareLink).toHaveBeenCalledWith("lead-1");
    });
  });

  it("link ativo sem URL ainda oferece revogar", async () => {
    mockPortal(portalFixture({ share: { active: true, url: null, expiresAt: "2027-01-06T10:00:00.000Z" } }));
    (revokeShareLink as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true });
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);
    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: /revogar/i }));
    await waitFor(() => {
      expect(revokeShareLink).toHaveBeenCalledWith("lead-1");
    });
  });

  it("mostra a logo Diagnos na barra do portal do gerente (PORT-02)", async () => {
    mockPortal(portalFixture());
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Estruturado");
    expect(screen.getByRole("img", { name: "Diagnos by Rhema Data" })).toBeTruthy();
  });

  it("mostra leadId, botão Copiar ID e link Abrir no Umami com dashboardUrl configurada", async () => {
    mockPortal(
      portalFixture({
        analytics: {
          leadId: "lead-abc-123",
          dashboardUrl: "https://analytics.rhemadata.com/dashboard",
        },
      }),
    );
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Estruturado");
    expect(screen.getByText("lead-abc-123")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copiar ID" })).toBeTruthy();
    const link = screen.getByRole("link", { name: "Abrir no Umami" });
    expect(link.getAttribute("href")).toBe("https://analytics.rhemadata.com/dashboard");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("sem dashboardUrl oculta o link mas mantém leadId e botão Copiar ID", async () => {
    mockPortal(
      portalFixture({
        analytics: { leadId: "lead-sem-link", dashboardUrl: null },
      }),
    );
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Estruturado");
    expect(screen.getByText("lead-sem-link")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copiar ID" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Abrir no Umami" })).toBeNull();
  });

  it("Copiar ID copia o leadId para a área de transferência", async () => {
    mockPortal(
      portalFixture({
        analytics: { leadId: "lead-copy-1", dashboardUrl: null },
      }),
    );
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: "Copiar ID" }));

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith("lead-copy-1");
    });
    await screen.findByText("ID do lead copiado");
  });

  it("DTO sem analytics ainda renderiza a ficha e Copiar ID usa o leadId da rota", async () => {
    const withoutAnalytics: Record<string, unknown> = { ...portalFixture() };
    delete withoutAnalytics.analytics;
    mockPortal({
      ...withoutAnalytics,
      lead: { id: "lead-outro", name: "João Silva", company: "Corp LTDA" },
    });
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Estruturado");
    expect(screen.getByText("João Silva")).toBeTruthy();
    expect(screen.getByText("lead-1")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Abrir no Umami" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copiar ID" }));

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith("lead-1");
    });
    await screen.findByText("ID do lead copiado");
  });

  it("falha ao copiar o ID mostra toast de erro sem lançar", async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("negado")) },
    });
    mockPortal(portalFixture());
    const { default: PortalPage } = await import("./page");
    render(<PortalPage />);

    await screen.findByText("Estruturado");
    fireEvent.click(screen.getByRole("button", { name: "Copiar ID" }));

    await screen.findByText("Não foi possível copiar o ID");
    expect(screen.getByText("João Silva")).toBeTruthy();
  });
});
