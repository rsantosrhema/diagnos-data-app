// @vitest-environment jsdom
import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/client", () => ({
  getAdminDashboard: vi.fn(),
  generateReport: vi.fn(),
  cancelReport: vi.fn(),
}));

import { getAdminDashboard } from "@/lib/api/client";
import type { AdminDashboardResponse } from "@/lib/api/client";

const DASHBOARD: AdminDashboardResponse = {
  kpis: {
    leadsTotal: 2,
    diagnosticosConcluidos: 1,
    relatoriosPendentes: 0,
    relatoriosFalha: 1,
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
      analysisStatus: "falha",
      analysisUpdatedAt: "2026-12-09T10:00:00.000Z",
      analysisQueuedAt: "2026-12-09T09:50:00.000Z",
      processingStartedAt: "2026-12-09T09:51:00.000Z",
      attempts: 2,
      errorMessage: "Falha na pesquisa de mercado",
      ageSeconds: 120,
    },
    {
      leadId: "lead-2",
      name: "Maria Souza",
      company: "Outra SA",
      email: "maria@outra.com",
      leadStatus: "concluido",
      hasDiagnostic: true,
      analysisStatus: "analisado",
      analysisUpdatedAt: "2026-12-09T09:00:00.000Z",
      analysisQueuedAt: null,
      processingStartedAt: null,
      attempts: 1,
      errorMessage: null,
      ageSeconds: null,
    },
  ],
  queue: {
    queueLength: 1,
    oldestAgeSec: 120,
    pendente: 0,
    processando: 0,
    analisado: 1,
    falha: 1,
  },
  logs: [
    {
      leadId: "lead-1",
      leadName: "João Silva",
      step: "failed",
      message: "Falha na pesquisa de mercado",
      durationMs: 95000,
      createdAt: "2026-12-09T10:00:00.000Z",
    },
  ],
};

describe("Fila de relatórios", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAdminDashboard).mockResolvedValue(DASHBOARD);
  });

  it("renderiza com fetch mockado e mostra a logo Diagnos (ADM-01)", async () => {
    const { default: AdminFilaPage } = await import("./page");
    const { container } = render(<AdminFilaPage />);

    await screen.findByRole("heading", { level: 1, name: "Fila de relatórios" });
    expect(getAdminDashboard).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img", { name: "Diagnos by Rhema Data" })).toBeTruthy();
    expect(screen.getAllByText("João Silva").length).toBeGreaterThan(0);
    expect(container.innerHTML).not.toContain("uppercase");
    expect(container.innerHTML).not.toContain("shadow-");
  });

  it("o voltar ao painel mostra só a seta no celular e mantém o nome acessível (NAV-04)", async () => {
    const { default: AdminFilaPage } = await import("./page");
    render(<AdminFilaPage />);
    await screen.findByRole("heading", { level: 1, name: "Fila de relatórios" });
    const back = screen.getByRole("link", { name: "Voltar ao painel" });
    expect(back.getAttribute("href")).toBe("/admin");
    expect(back.querySelector("span")?.className).toBe("hidden sm:inline");
  });
});
