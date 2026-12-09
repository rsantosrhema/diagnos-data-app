// @vitest-environment jsdom
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("@/lib/api/client", () => ({
  getAdminDashboard: vi.fn(),
  generateReport: vi.fn(),
  cancelReport: vi.fn(),
  downloadReportPdf: vi.fn(),
  loginAdminSession: vi.fn(),
  getAdminSessionInfo: vi.fn(),
  logoutAdminSession: vi.fn(),
}));

import {
  generateReport,
  getAdminDashboard,
  getAdminSessionInfo,
} from "@/lib/api/client";
import type { AdminDashboardResponse } from "@/lib/api/client";

function dashboard(overrides: Partial<AdminDashboardResponse["rows"][number]> = {}): AdminDashboardResponse {
  return {
    kpis: {
      leadsTotal: 1,
      diagnosticosConcluidos: 1,
      relatoriosPendentes: 0,
      relatoriosFalha: 0,
      relatoriosEmProcessamento: 0,
    },
    rows: [
      {
        leadId: "lead-1",
        name: "João Silva",
        company: "Corp LTDA",
        email: "joao@corp.com",
        leadStatus: "concluido",
        hasDiagnostic: true,
        analysisStatus: null,
        analysisUpdatedAt: null,
        analysisQueuedAt: null,
        processingStartedAt: null,
        attempts: 0,
        errorMessage: null,
        ageSeconds: null,
        ...overrides,
      },
    ],
    queue: {
      queueLength: 0,
      oldestAgeSec: null,
      pendente: 0,
      processando: 0,
      analisado: 0,
      falha: 0,
    },
    logs: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAdminSessionInfo).mockResolvedValue({ authenticated: true, email: "gerente@rhema.com" });
});

describe("Painel admin — gerar relatório pela revisão", () => {
  it("o botão Gerar relatório navega para a revisão do perfil sem chamar o reprocess", async () => {
    vi.mocked(getAdminDashboard).mockResolvedValue(dashboard());

    const { default: AdminPage } = await import("./page");
    render(<AdminPage />);

    await screen.findByText("João Silva");
    fireEvent.click(screen.getByRole("button", { name: "Gerar relatório" }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith("/admin/leads/lead-1/perfil"),
    );
    expect(generateReport).not.toHaveBeenCalled();
  });

  it("lead já analisado continua com o botão Gerar relatório levando à revisão", async () => {
    vi.mocked(getAdminDashboard).mockResolvedValue(dashboard({ analysisStatus: "analisado" }));

    const { default: AdminPage } = await import("./page");
    render(<AdminPage />);

    await screen.findByText("João Silva");
    fireEvent.click(screen.getByRole("button", { name: "Gerar relatório" }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith("/admin/leads/lead-1/perfil"),
    );
    expect(generateReport).not.toHaveBeenCalled();
  });

  it("lista no design Rhema: logo Diagnos e nenhuma caixa-alta ou sombra (ADM-01)", async () => {
    vi.mocked(getAdminDashboard).mockResolvedValue(dashboard());

    const { default: AdminPage } = await import("./page");
    const { container } = render(<AdminPage />);

    await screen.findByText("João Silva");
    expect(screen.getByRole("img", { name: "Diagnos by Rhema Data" })).toBeTruthy();
    expect(container.innerHTML).not.toContain("uppercase");
    expect(container.innerHTML).not.toContain("shadow-");
  });
});
