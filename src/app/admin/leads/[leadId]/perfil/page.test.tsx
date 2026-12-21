// @vitest-environment jsdom
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useParams: () => ({ leadId: "lead-1" }),
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("@/lib/api/business-profile-client", () => ({
  getBusinessProfile: vi.fn(),
  generateBusinessProfile: vi.fn(),
  saveBusinessProfile: vi.fn(),
  updateBusinessProfileInputs: vi.fn(),
  confirmBusinessProfile: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
  getManagerPortal: vi.fn(),
}));

import {
  confirmBusinessProfile,
  generateBusinessProfile,
  getBusinessProfile,
  saveBusinessProfile,
  updateBusinessProfileInputs,
} from "@/lib/api/business-profile-client";
import { ApiError, getManagerPortal } from "@/lib/api/client";
import type { BusinessProfile } from "@/lib/business-profile/schema";
import type { BusinessProfileDTO } from "@/lib/dto/business-profile";

const PERFIL: BusinessProfile = {
  descricao_curta: "Distribuidora de alimentos secos para o varejo do interior",
  modelo_negocio: "distribuicao_atacado",
  modelo_negocio_detalhe: "Distribuição de alimentos",
  o_que_vende: ["Alimentos secos"],
  publico: "B2B",
  clientes_alvo: "Supermercados e atacarejos",
  canais: ["Vendas diretas"],
  palavras_chave_mercado: ["distribuicao de alimentos"],
  tipos_concorrente: ["Distribuidoras regionais"],
};

function dto(overrides: Partial<BusinessProfileDTO> = {}): BusinessProfileDTO {
  return {
    leadId: "lead-1",
    status: "gerado",
    origem: "llm",
    perfil: PERFIL,
    perfilGerado: PERFIL,
    editado: false,
    identidade: {
      status: "confirmada",
      confianca: 0.88,
      justificativa: "Site e CNPJ coerentes com a frase do lead.",
      fontes_coerentes: ["site", "cnpj"],
      alertas: ["UF do CNPJ (RJ) difere da UF informada (SP)"],
    },
    fontes: {
      cnpj: {
        status: "ok",
        dados: {
          razao_social: "Distribuidora Exemplo LTDA",
          nome_fantasia: null,
          cnae_principal: { codigo: "4637107", descricao: "Comércio atacadista de alimentos" },
          cnaes_secundarios: [],
          municipio: "Campinas",
          uf: "SP",
          situacao_cadastral: "ATIVA",
          porte: "DEMAIS",
          data_inicio_atividade: "2010-01-01",
        },
      },
      site: { status: "ok", url: "https://empresa.com.br", titulo: "Empresa", caracteres: 4200 },
      frase: { status: "ok" },
    },
    entradas: {
      descricao: "Vendemos alimentos secos para supermercados do interior",
      site: "https://empresa.com.br",
      cnpj: "11222333000181",
    },
    semPerfil: false,
    modelo: "distribuicao_atacado",
    erro: null,
    geradoEm: "2026-12-08T10:00:00.000Z",
    editadoEm: null,
    editadoPorEmail: null,
    confirmadoEm: null,
    confirmadoPorEmail: null,
    entradasEditadasEm: null,
    entradasEditadasPorEmail: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  pushMock.mockReset();
  vi.mocked(getManagerPortal).mockResolvedValue({
    lead: { id: "lead-1", name: "João Silva", company: "Corp LTDA", pais: "BR" },
  } as never);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Página de revisão do perfil", () => {
  it("sem perfil dispara generate uma única vez e mostra o estado de geração", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: null });
    let resolveGenerate: (value: { profile: BusinessProfileDTO }) => void = () => {};
    vi.mocked(generateBusinessProfile).mockReturnValue(
      new Promise((resolve) => {
        resolveGenerate = resolve;
      }),
    );

    const { default: ReviewPage } = await import("./page");
    const { rerender } = render(<ReviewPage />);

    await screen.findByText("Gerando o perfil do negócio…");
    expect(generateBusinessProfile).toHaveBeenCalledTimes(1);
    expect(generateBusinessProfile).toHaveBeenCalledWith("lead-1", false);

    rerender(<ReviewPage />);
    await waitFor(() => expect(generateBusinessProfile).toHaveBeenCalledTimes(1));

    resolveGenerate({ profile: dto() });
  });

  it("com perfil existente não chama generate e mostra identidade, fontes e CNPJ formatado", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    expect(generateBusinessProfile).not.toHaveBeenCalled();
    expect(screen.getByText("Confiança: 88%")).toBeTruthy();
    expect(screen.getByText(/Site e CNPJ coerentes/)).toBeTruthy();
    expect(screen.getByText("UF do CNPJ (RJ) difere da UF informada (SP)")).toBeTruthy();
    expect(screen.getByText("11.222.333/0001-81")).toBeTruthy();
    expect(screen.getByText(/Distribuidora Exemplo LTDA/)).toBeTruthy();
    expect(screen.getByText(/Comércio atacadista de alimentos/)).toBeTruthy();
    expect(screen.getByText("Site lido")).toBeTruthy();
    expect(screen.getByText("Busca web")).toBeTruthy();
    expect(screen.getByText("Não realizada")).toBeTruthy();
  });

  it("mostra a fonte Busca web com status, resultados e caracteres (CNPJ-22)", async () => {
    const base = dto();
    vi.mocked(getBusinessProfile).mockResolvedValue({
      profile: {
        ...base,
        fontes: {
          ...base.fontes!,
          cnpj: { status: "ausente" },
          web: { status: "ok", resultados: 2, caracteres: 2400 },
        },
      },
    });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Busca web usada");
    expect(screen.getByText("Busca web")).toBeTruthy();
    expect(screen.getByText("2 resultados · 2400 caracteres lidos")).toBeTruthy();
  });

  it("mostra Busca web não se aplica quando o CNPJ foi consultado (CNPJ-22)", async () => {
    const base = dto();
    vi.mocked(getBusinessProfile).mockResolvedValue({
      profile: {
        ...base,
        fontes: {
          ...base.fontes!,
          web: { status: "nao_aplicavel", resultados: 0, caracteres: 0 },
        },
      },
    });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Não se aplica (CNPJ consultado)");
    expect(screen.getByText("Busca web")).toBeTruthy();
  });

  it("Regerar perfil avisa que as edições serão descartadas e chama generate com regenerate", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(generateBusinessProfile).mockResolvedValue({ profile: dto() });
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.click(screen.getByRole("button", { name: "Regerar perfil" }));

    await waitFor(() =>
      expect(generateBusinessProfile).toHaveBeenCalledWith("lead-1", true),
    );
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining("As edições serão descartadas"));
  });

  it("Confirmar e gerar envia o perfil da tela e navega para o lead", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(confirmBusinessProfile).mockResolvedValue({ ok: true, queued: true });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar e gerar" }));

    await waitFor(() =>
      expect(confirmBusinessProfile).toHaveBeenCalledWith({ leadId: "lead-1", perfil: PERFIL }),
    );
    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith("/admin/leads/lead-1?enfileirado=1"),
    );
  });

  it("409 ao confirmar mostra a mensagem do servidor e permanece na página", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(confirmBusinessProfile).mockRejectedValue(
      new ApiError("Relatório já está na fila ou em processamento", 409),
    );

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar e gerar" }));

    await screen.findByText("Relatório já está na fila ou em processamento");
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("perfil legado mostra o aviso e permite gerar sem perfil", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({
      profile: dto({
        origem: "legado",
        status: "falha",
        perfil: null,
        perfilGerado: null,
        identidade: null,
        fontes: null,
        entradas: { descricao: null, site: null, cnpj: null },
      }),
    });
    vi.mocked(confirmBusinessProfile).mockResolvedValue({ ok: true, queued: true });
    vi.mocked(getManagerPortal).mockResolvedValue({
      lead: { id: "lead-1", name: "João Silva", company: "Corp LTDA", pais: "BR" },
      segmento: "Varejo",
    } as never);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Este lead não informou frase, site nem CNPJ");
    await waitFor(() =>
      expect((screen.getByLabelText("Modelo de negócio") as HTMLSelectElement).value).toBe(
        "varejo_fisico",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Gerar sem perfil" }));

    await waitFor(() =>
      expect(confirmBusinessProfile).toHaveBeenCalledWith({ leadId: "lead-1", semPerfil: true }),
    );
  });

  it("409 ao gerar agenda um GET 5 s depois (não em 4999 ms)", async () => {
    vi.useFakeTimers();
    vi.mocked(getBusinessProfile)
      .mockResolvedValueOnce({ profile: null })
      .mockResolvedValueOnce({ profile: dto() });
    vi.mocked(generateBusinessProfile).mockRejectedValueOnce(
      new ApiError("Perfil já está sendo gerado", 409),
    );

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await act(async () => {});
    expect(generateBusinessProfile).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(4999);
    });
    expect(getBusinessProfile).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    await act(async () => {});
    expect(getBusinessProfile).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Confirmada")).toBeTruthy();
  });

  it("diagnóstico não encontrado mostra a mensagem e não tenta gerar", async () => {
    vi.mocked(getBusinessProfile).mockRejectedValue(new ApiError("Lead sem diagnóstico", 404));

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Diagnóstico não encontrado");
    expect(generateBusinessProfile).not.toHaveBeenCalled();
  });

  it("falha ao gerar oferece tentar de novo ou preencher o perfil à mão", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: null });
    vi.mocked(generateBusinessProfile).mockRejectedValue(new ApiError("Erro interno", 500));

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Não foi possível gerar o perfil do negócio");
    fireEvent.click(screen.getByRole("button", { name: "Preencher perfil manualmente" }));

    expect(screen.getByLabelText("Descrição curta")).toBeTruthy();
    expect(generateBusinessProfile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(generateBusinessProfile).toHaveBeenCalledTimes(2));
  });

  it("falha ao regerar mantém o perfil em tela e oferece tentar de novo", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(generateBusinessProfile).mockRejectedValue(new ApiError("Erro interno", 500));
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.click(screen.getByRole("button", { name: "Regerar perfil" }));

    await waitFor(() => expect(generateBusinessProfile).toHaveBeenCalledWith("lead-1", true));
    await screen.findByText("Erro interno");

    expect(screen.getByText("Confirmada")).toBeTruthy();
    expect((screen.getByLabelText("Descrição curta") as HTMLTextAreaElement).value).toBe(
      PERFIL.descricao_curta,
    );

    fireEvent.click(screen.getByRole("button", { name: "Tentar gerar novamente" }));
    await waitFor(() => expect(generateBusinessProfile).toHaveBeenCalledTimes(2));
  });

  it("salvar edição envia o perfil e confirma o toast", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(saveBusinessProfile).mockResolvedValue({ profile: dto() });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.click(screen.getByRole("button", { name: "Salvar edição" }));

    await waitFor(() => expect(saveBusinessProfile).toHaveBeenCalledWith("lead-1", PERFIL));
    await screen.findByText("Perfil salvo");
  });

  it("mostra site e CNPJ atuais formatados para lead BR", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    expect((screen.getByLabelText("Site") as HTMLInputElement).value).toBe(
      "https://empresa.com.br",
    );
    expect((screen.getByLabelText("CNPJ") as HTMLInputElement).value).toBe("11.222.333/0001-81");
  });

  it("lead fora do Brasil não mostra o campo CNPJ", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(getManagerPortal).mockResolvedValue({
      lead: { id: "lead-1", name: "Ana", company: "Acme SA", pais: "AR" },
    } as never);

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    await waitFor(() => expect(screen.queryByLabelText("CNPJ")).toBeNull());
    expect(screen.getByLabelText("Site")).toBeTruthy();
  });

  it("CNPJ inválido mostra erro no campo e não chama a rota", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.change(screen.getByLabelText("CNPJ"), {
      target: { value: "11.222.333/0001-82" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar site e CNPJ" }));

    await screen.findByText("Informe um CNPJ válido");
    expect(updateBusinessProfileInputs).not.toHaveBeenCalled();
  });

  it("salva site e CNPJ normalizados, mostra o toast e oferece regerar", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(updateBusinessProfileInputs).mockResolvedValue({ profile: dto() });
    vi.mocked(generateBusinessProfile).mockResolvedValue({ profile: dto() });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");
    fireEvent.change(screen.getByLabelText("Site"), { target: { value: "empresa.com.br" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar site e CNPJ" }));

    await waitFor(() =>
      expect(updateBusinessProfileInputs).toHaveBeenCalledWith("lead-1", {
        companySite: "https://empresa.com.br",
        cnpj: "11222333000181",
      }),
    );
    await screen.findByText("Site e CNPJ atualizados");

    fireEvent.click(screen.getByRole("button", { name: "Regerar perfil com os novos dados" }));
    await waitFor(() => expect(generateBusinessProfile).toHaveBeenCalledWith("lead-1", true));
  });

  it("salvar site e CNPJ não descarta edições do perfil ainda não salvas", async () => {
    vi.mocked(getBusinessProfile).mockResolvedValue({ profile: dto() });
    vi.mocked(updateBusinessProfileInputs).mockResolvedValue({ profile: dto() });

    const { default: ReviewPage } = await import("./page");
    render(<ReviewPage />);

    await screen.findByText("Confirmada");

    const descricaoEditada = "Descrição editada mas ainda não salva pelo gerente";
    fireEvent.change(screen.getByLabelText("Descrição curta"), {
      target: { value: descricaoEditada },
    });
    fireEvent.change(screen.getByLabelText("Site"), { target: { value: "novo-site.com.br" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar site e CNPJ" }));

    await waitFor(() =>
      expect(updateBusinessProfileInputs).toHaveBeenCalledWith("lead-1", {
        companySite: "https://novo-site.com.br",
        cnpj: "11222333000181",
      }),
    );
    expect((screen.getByLabelText("Descrição curta") as HTMLTextAreaElement).value).toBe(
      descricaoEditada,
    );
    expect((screen.getByLabelText("Clientes-alvo") as HTMLInputElement).value).toBe(
      PERFIL.clientes_alvo,
    );
  });
});
