import { describe, it, expect, vi } from "vitest";
import { createMarketInsightsRepository } from "./market-insights-repo";
import type { SupabaseClient } from "@supabase/supabase-js";

function mockSupabase(response: { data?: unknown; error?: unknown }) {
  const builder: Record<string, unknown> = {};
  builder.upsert = vi
    .fn()
    .mockResolvedValue({ data: null, error: response.error ?? null });
  builder.insert = vi
    .fn()
    .mockResolvedValue({ data: null, error: response.error ?? null });
  builder.select = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.maybeSingle = vi.fn().mockResolvedValue(response);
  const updateEq = vi
    .fn()
    .mockResolvedValue({ data: null, error: response.error ?? null });
  builder.update = vi.fn().mockReturnValue({ eq: updateEq });
  const sb = { from: vi.fn().mockReturnValue(builder) } as unknown as SupabaseClient;
  return {
    sb,
    from: sb.from as ReturnType<typeof vi.fn>,
    upsert: builder.upsert as ReturnType<typeof vi.fn>,
    update: builder.update as ReturnType<typeof vi.fn>,
    updateEq,
    queryEq: builder.eq as ReturnType<typeof vi.fn>,
    querySelect: builder.select as ReturnType<typeof vi.fn>,
    select: builder.select as ReturnType<typeof vi.fn>,
  };
}

const row = {
  id: "mi-1",
  lead_id: "lead-1",
  research: { empresa: { nome: "Corp" }, sections: [], sources: [] },
  analysis: { resumo: "x" },
  insights: { bullets: [] },
  sources: ["https://example.com"],
  status: "analisado",
  error: null,
  created_at: "2026-08-29T00:00:00Z",
  updated_at: "2026-08-29T00:00:00Z",
  queued_at: "2026-08-29T00:00:00Z",
  processing_started_at: null,
  completed_at: null,
  attempts: 1,
};

describe("MarketInsightsRepository", () => {
  describe("upsert", () => {
    it("faz upsert na tabela market_insights com onConflict lead_id", async () => {
      const { sb, from, upsert } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.upsert({
        leadId: "lead-1",
        research: row.research,
        analysis: row.analysis,
        insights: row.insights,
        sources: row.sources,
        status: "analisado",
      });

      expect(from).toHaveBeenCalledWith("market_insights");
      expect(upsert).toHaveBeenCalledWith(
        {
          lead_id: "lead-1",
          research: row.research,
          analysis: row.analysis,
          insights: row.insights,
          arsenal: null,
          sources: row.sources,
          status: "analisado",
        },
        { onConflict: "lead_id" },
      );
    });

    it("grava o arsenal recebido na linha do upsert", async () => {
      const { sb, upsert } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);
      const arsenal = { pontos_chave: [], servico_recomendado: {}, objecoes: [], perguntas: [] };

      await repo.upsert({
        leadId: "lead-1",
        research: row.research,
        analysis: row.analysis,
        insights: row.insights,
        arsenal,
        sources: row.sources,
        status: "analisado",
      });

      expect(upsert).toHaveBeenCalledWith(
        {
          lead_id: "lead-1",
          research: row.research,
          analysis: row.analysis,
          insights: row.insights,
          arsenal,
          sources: row.sources,
          status: "analisado",
        },
        { onConflict: "lead_id" },
      );
    });

    it("grava research_review quando researchReview é definido", async () => {
      const { sb, upsert } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      const review = { status: "aprovado", score: 80 };

      await repo.upsert({
        leadId: "lead-1",
        research: {},
        analysis: {},
        insights: [],
        sources: [],
        status: "analisado",
        researchReview: review,
      });

      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({ research_review: review }),
        { onConflict: "lead_id" },
      );
    });

    it("não envia research_review quando researchReview é ausente", async () => {
      const { sb, upsert } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.upsert({
        leadId: "lead-1",
        research: {},
        analysis: {},
        insights: [],
        sources: [],
        status: "analisado",
      });

      expect(upsert.mock.calls[0][0]).not.toHaveProperty("research_review");
    });

    it("propaga erro do upsert", async () => {
      const { sb } = mockSupabase({ error: new Error("upsert failed") });
      const repo = createMarketInsightsRepository(sb);

      await expect(
        repo.upsert({
          leadId: "lead-1",
          research: {},
          analysis: {},
          insights: [],
          sources: [],
          status: "analisado",
        }),
      ).rejects.toThrow("upsert failed");
    });
  });

  describe("findByLeadId", () => {
    it("busca pela lead_id e retorna a linha", async () => {
      const { sb, from, queryEq, select } = mockSupabase({ data: row, error: null });
      const repo = createMarketInsightsRepository(sb);

      const result = await repo.findByLeadId("lead-1");

      expect(from).toHaveBeenCalledWith("market_insights");
      expect(queryEq).toHaveBeenCalledWith("lead_id", "lead-1");
      expect(select).toHaveBeenCalledWith(expect.stringContaining("research_review"));
      expect(result).toEqual(row);
    });

    it("seleciona o arsenal e devolve o valor da linha", async () => {
      const arsenal = { pontos_chave: [{ titulo: "x" }] };
      const rowWithArsenal = { ...row, arsenal };
      const { sb, querySelect } = mockSupabase({ data: rowWithArsenal, error: null });
      const repo = createMarketInsightsRepository(sb);

      const result = await repo.findByLeadId("lead-1");

      const columns = String(querySelect.mock.calls[0][0])
        .split(",")
        .map((column) => column.trim());
      expect(columns).toContain("arsenal");
      expect(result?.arsenal).toEqual(arsenal);
    });

    it("retorna null quando não existe linha", async () => {
      const { sb } = mockSupabase({ data: null, error: null });
      const repo = createMarketInsightsRepository(sb);

      const result = await repo.findByLeadId("lead-x");

      expect(result).toBeNull();
    });

    it("propaga erro do select", async () => {
      const { sb } = mockSupabase({ error: new Error("select failed") });
      const repo = createMarketInsightsRepository(sb);

      await expect(repo.findByLeadId("lead-1")).rejects.toThrow("select failed");
    });
  });

  describe("markStatus", () => {
    it("atualiza status e erro na linha do lead", async () => {
      const { sb, from, upsert } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.markStatus("lead-1", "falha", "boom");

      expect(from).toHaveBeenCalledWith("market_insights");
      expect(upsert).toHaveBeenCalledWith(
        {
          lead_id: "lead-1",
          status: "falha",
          error: "boom",
          updated_at: expect.any(String),
        },
        { onConflict: "lead_id" },
      );
    });

    it("atualiza apenas o status quando não há erro", async () => {
      const { sb, upsert } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.markStatus("lead-1", "processando");

      expect(upsert).toHaveBeenCalledWith(
        {
          lead_id: "lead-1",
          status: "processando",
          updated_at: expect.any(String),
        },
        { onConflict: "lead_id" },
      );
    });

    it("propaga erro do upsert", async () => {
      const { sb } = mockSupabase({ error: new Error("update failed") });
      const repo = createMarketInsightsRepository(sb);

      await expect(repo.markStatus("lead-1", "falha")).rejects.toThrow("update failed");
    });
  });

  describe("logEvent", () => {
    it("insere evento em analysis_job_logs com mensagem e duração", async () => {
      const { sb, from } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.logEvent("lead-1", "researcher", "ok", 1500);

      expect(from).toHaveBeenCalledWith("analysis_job_logs");
      const insert = (from as ReturnType<typeof vi.fn>).mock.calls[0][0];
      const builder = sb.from("analysis_job_logs");
      const inserted = (builder.insert as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(inserted).toEqual({
        lead_id: "lead-1",
        step: "researcher",
        message: "ok",
        duration_ms: 1500,
      });
      expect(insert).toBe("analysis_job_logs");
    });

    it("aceita o step arsenal_failed com mensagem e duração", async () => {
      const { sb } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.logEvent("lead-1", "arsenal_failed", "x", 5);

      const builder = sb.from("analysis_job_logs");
      const inserted = (builder.insert as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(inserted).toEqual({
        lead_id: "lead-1",
        step: "arsenal_failed",
        message: "x",
        duration_ms: 5,
      });
    });

    it("aceita os steps judge e research_retry", async () => {
      const { sb } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.logEvent("lead-1", "judge", "tentativa 1: aprovado, score 80/100", 1200);
      await repo.logEvent("lead-1", "research_retry", "refazendo pesquisa (tentativa 2)");

      const builder = sb.from("analysis_job_logs");
      const inserts = (builder.insert as ReturnType<typeof vi.fn>).mock.calls.map(
        (call) => call[0] as { step: string },
      );
      expect(inserts.map((i) => i.step)).toEqual(["judge", "research_retry"]);
    });

    it("aceita os steps do perfil do negócio", async () => {
      const { sb } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.logEvent("lead-1", "perfil", "identidade confirmada (0.85); cnpj ok; site ok", 10);
      await repo.logEvent("lead-1", "perfil_falha", "Não foi possível gerar o perfil");
      await repo.logEvent("lead-1", "perfil_confirmado", "perfil confirmado pelo gerente");

      const builder = sb.from("analysis_job_logs");
      const inserts = (builder.insert as ReturnType<typeof vi.fn>).mock.calls.map(
        (call) => call[0] as { step: string },
      );
      expect(inserts.map((i) => i.step)).toEqual([
        "perfil",
        "perfil_falha",
        "perfil_confirmado",
      ]);
      expect(inserts[0]).toEqual({
        lead_id: "lead-1",
        step: "perfil",
        message: "identidade confirmada (0.85); cnpj ok; site ok",
        duration_ms: 10,
      });
    });

    it("insere sem mensagem/duração quando ausentes", async () => {
      const { sb } = mockSupabase({ error: null });
      const repo = createMarketInsightsRepository(sb);

      await repo.logEvent("lead-1", "started");

      const builder = sb.from("analysis_job_logs");
      const inserted = (builder.insert as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(inserted).toEqual({ lead_id: "lead-1", step: "started" });
    });

    it("propaga erro do insert", async () => {
      const { sb } = mockSupabase({ error: new Error("insert failed") });
      const repo = createMarketInsightsRepository(sb);

      await expect(repo.logEvent("lead-1", "failed")).rejects.toThrow("insert failed");
    });
  });
});
