import { describe, it, expect } from "vitest";
import { generateScreenerPdf, ScreenerReport, buildReportChildren } from "./report-generator";
import type { GeneratePdfInput } from "@/lib/service/screen-service";
import { makeArsenal, makeMaxArsenal } from "@/lib/agents/commercial-fixture";
function makeInput(overrides: Partial<GeneratePdfInput> = {}): GeneratePdfInput {
  return {
    respondentName: "João Silva",
    band: { rotulo: "Estruturado", descricao: "Base técnica existe." },
    dimensionScores: [
      {
        name: "Governança e Responsabilidade",
        nivel: 3,
        peso: 12,
        pesoPadrao: 12,
        areaDmbok: "Data Governance",
      },
      {
        name: "Patrocínio Executivo",
        nivel: 2,
        peso: 12,
        pesoPadrao: 12,
        areaDmbok: "Data Governance (Data Strategy)",
      },
      {
        name: "Arquitetura e Integração",
        nivel: 4,
        peso: 12,
        pesoPadrao: 12,
        areaDmbok: "Data Architecture / Data Integration",
      },
      {
        name: "Qualidade de Dados",
        nivel: 3,
        peso: 12,
        pesoPadrao: 12,
        areaDmbok: "Data Quality",
      },
      {
        name: "Metadados e Rastreabilidade",
        nivel: 3,
        peso: 10,
        pesoPadrao: 10,
        areaDmbok: "Metadata Management",
      },
      {
        name: "Dados Mestres e Cadastros",
        nivel: 2,
        peso: 8,
        pesoPadrao: 8,
        areaDmbok: "Reference & Master Data",
      },
      {
        name: "Segurança e Conformidade",
        nivel: 3,
        peso: 10,
        pesoPadrao: 10,
        areaDmbok: "Data Security",
      },
      {
        name: "Consumo e Autonomia Analítica",
        nivel: 3,
        peso: 10,
        pesoPadrao: 10,
        areaDmbok: "Data Warehousing & BI",
      },
      {
        name: "IA, Modelos e Analytics",
        nivel: 2,
        peso: 6,
        pesoPadrao: 6,
        areaDmbok: "Big Data & Data Science",
      },
      {
        name: "Time e Capacidade",
        nivel: 3,
        peso: 8,
        pesoPadrao: 8,
        areaDmbok: "Data Management Organization & Role Expectations",
      },
    ],
    riskDimension: { name: "Patrocínio Executivo", nivel: 2 },
    imbalance: false,
    commercialAnswer: "Até R$ 50 mil",
    ...overrides,
  };
}

function hasText(node: unknown, text: string): boolean {
  if (node === null || node === undefined) return false;
  if (typeof node === "string") return node === text;
  if (Array.isArray(node)) return node.some((child) => hasText(child, text));
  const props = (node as { props?: unknown }).props;
  if (typeof props === "object" && props !== null) {
    const children = (props as { children?: unknown }).children;
    if (children === text) return true;
    if (Array.isArray(children)) return hasText(children, text);
  }
  return false;
}

function countText(node: unknown, text: string): number {
  if (node === null || node === undefined) return 0;
  if (typeof node === "string") return node === text ? 1 : 0;
  if (Array.isArray(node)) {
    return node.reduce((sum, child) => sum + countText(child, text), 0);
  }
  const props = (node as { props?: unknown }).props;
  if (typeof props === "object" && props !== null) {
    const children = (props as { children?: unknown }).children;
    let count = children === text ? 1 : 0;
    if (Array.isArray(children)) count += countText(children, text);
    return count;
  }
  return 0;
}

function collectBackgroundColors(node: unknown): string[] {
  const colors: string[] = [];
  const walk = (n: unknown): void => {
    if (n === null || n === undefined) return;
    if (Array.isArray(n)) {
      n.forEach(walk);
      return;
    }
    if (typeof n !== "object") return;
    const props = (n as { props?: unknown }).props;
    if (typeof props === "object" && props !== null) {
      const style = (props as { style?: unknown }).style;
      if (Array.isArray(style)) {
        for (const s of style) {
          if (s && typeof s === "object" && typeof (s as { backgroundColor?: unknown }).backgroundColor === "string") {
            colors.push((s as { backgroundColor: string }).backgroundColor);
          }
        }
      }
      const children = (props as { children?: unknown }).children;
      if (Array.isArray(children)) walk(children);
    }
  };
  walk(node);
  return colors;
}

function collectTexts(node: unknown): string[] {
  if (node === null || node === undefined) return [];
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(collectTexts);
  const props = (node as { props?: unknown }).props;
  if (typeof props !== "object" || props === null) return [];
  const children = (props as { children?: unknown }).children;
  if (children === null || children === undefined) return [];
  return collectTexts(children);
}

function countMetaDots(node: unknown): number {
  if (node === null || node === undefined) return 0;
  if (Array.isArray(node)) {
    return node.reduce((sum, child) => sum + countMetaDots(child), 0);
  }
  if (typeof node !== "object") return 0;
  const props = (node as { props?: unknown }).props;
  if (typeof props !== "object" || props === null) return 0;
  const style = (props as { style?: unknown }).style;
  const isDot =
    typeof style === "object" &&
    style !== null &&
    (style as { backgroundColor?: unknown }).backgroundColor === "#B8B2C2";
  const children = (props as { children?: unknown }).children;
  return (isDot ? 1 : 0) + countMetaDots(children);
}

function hasLocationText(node: unknown): boolean {
  return collectTexts(node).some((text) => /\/[A-Z]{2}$/.test(text));
}

function countPdfPages(pdf: Buffer): number {
  const content = pdf.toString("latin1");
  return (content.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

describe("generateScreenerPdf", () => {
  it("gera PDF com buffer não-vazio", async () => {
    const result = await generateScreenerPdf(makeInput());
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("retorna filename sanitizado", async () => {
    const result = await generateScreenerPdf(
      makeInput({ respondentName: "João da Silva Jr." }),
    );
    expect(result.filename).toBe("diagnostico-jo-o-da-silva-jr.pdf");
  });

  it("filename não contém caracteres especiais", async () => {
    const result = await generateScreenerPdf(
      makeInput({ respondentName: "María José @Corp#1" }),
    );
    expect(result.filename).toMatch(/^diagnostico-[a-z0-9-]+\.pdf$/);
  });

  it("gera PDF com desequilíbrio", async () => {
    const result = await generateScreenerPdf(makeInput({ imbalance: true }));
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("ordena por prioridade antes de limitar a 4 bullets", () => {
    const input = makeInput({
      insights: {
        bullets: [
          { texto: "B1", prioridade: "baixa" },
          { texto: "B2", prioridade: "baixa" },
          { texto: "M1", prioridade: "media" },
          { texto: "A1", prioridade: "alta" },
          { texto: "A2", prioridade: "alta" },
        ],
      },
    });
    const children = buildReportChildren(input);
    expect(countText(children, "A1")).toBe(1);
    expect(countText(children, "A2")).toBe(1);
    expect(countText(children, "M1")).toBe(1);
    expect(countText(children, "B1")).toBe(1);
    expect(countText(children, "B2")).toBe(0);
  });

  it("gera PDF com bullets priorizados (alta/media/baixa) sem fonte", async () => {
    const input = makeInput({
      insights: {
        bullets: [
          { texto: "Falta governança de dados", prioridade: "alta" },
          { texto: "Fortalecer qualidade", prioridade: "media" },
          { texto: "Amadurecer analytics", prioridade: "baixa" },
        ],
      },
    });
    const children = buildReportChildren(input);
    expect(hasText(children, "Insights priorizados")).toBe(true);
    expect(countText(children, "ALTA")).toBe(1);
    expect(countText(children, "Falta governança de dados")).toBe(1);
    expect(countText(children, "MÉDIA")).toBe(1);
    expect(countText(children, "Fortalecer qualidade")).toBe(1);
    expect(countText(children, "BAIXA")).toBe(1);
    expect(countText(children, "Amadurecer analytics")).toBe(1);
    const colors = collectBackgroundColors(children);
    expect(colors).toContain("#B23A34");
    expect(colors).toContain("#A9741A");
    expect(colors).toContain("#2F6FA8");
    const result = await generateScreenerPdf(input);
    expect(result.pdf.length).toBeGreaterThan(0);
    expect(result.pdf.toString("latin1")).not.toMatch(/https?:\/\/\S+/);
  });

  it("prioridade inválida usa cor padrão de baixa (azul) (não quebra o PDF)", async () => {
    const input = makeInput({
      insights: { bullets: [{ texto: "Tópico", prioridade: "urgente" as never }] },
    });
    const children = buildReportChildren(input);
    expect(hasText(children, "Insights priorizados")).toBe(true);
    const colors = collectBackgroundColors(children).filter((c) => c === "#2F6FA8");
    expect(colors).toEqual(["#2F6FA8"]);
    expect(collectBackgroundColors(children)).not.toContain("#B23A34");
    expect(collectBackgroundColors(children)).not.toContain("#A9741A");
    const result = await generateScreenerPdf(input);
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("analysis presente: renderiza seção Análise com resumo e dores (PDF-01)", async () => {
    const input = makeInput({
      analysis: {
        resumo: "Empresa enfrenta dores típicas do segmento.",
        dores: [
          {
            dimensao_id: "d01",
            dimensao: "Governança e Responsabilidade",
            dor: "Falta de dono dos dados",
            evidencia_mercado: true,
            confianca: 0.8,
          },
        ],
        contexto_concorrentes: [],
      },
    });
    const children = buildReportChildren(input);
    expect(hasText(children, "Análise de mercado")).toBe(true);
    expect(hasText(children, "Empresa enfrenta dores típicas do segmento.")).toBe(true);
    expect(hasText(children, "Falta de dono dos dados")).toBe(true);
    const result = await generateScreenerPdf(input);
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("analysis ausente: omite a seção Análise (PDF-01 edge)", async () => {
    const children = buildReportChildren(makeInput({ analysis: undefined }));
    expect(hasText(children, "Análise de mercado")).toBe(false);
  });

  it("contexto_concorrentes não-vazio: renderiza seção Concorrentes (PDF-03)", async () => {
    const input = makeInput({
      analysis: {
        resumo: "r",
        dores: [],
        contexto_concorrentes: [
          { nome: "Concorrente X", contexto: "Investe em governança" },
        ],
      },
    });
    const children = buildReportChildren(input);
    expect(hasText(children, "Concorrentes")).toBe(true);
    expect(hasText(children, "Concorrente X")).toBe(true);
    expect(hasText(children, "Investe em governança")).toBe(true);
  });

  it("contexto_concorrentes vazio: omite a seção Concorrentes (PDF-03 edge)", async () => {
    const children = buildReportChildren(
      makeInput({ analysis: { resumo: "r", dores: [], contexto_concorrentes: [] } }),
    );
    expect(hasText(children, "Concorrentes")).toBe(false);
  });

  it("sem insights: omite a seção de bullets (PDF básico de fallback)", async () => {
    const children = buildReportChildren(makeInput({ insights: undefined }));
    expect(hasText(children, "Insights priorizados")).toBe(false);
    const result = await generateScreenerPdf(makeInput({ insights: undefined }));
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("com insights vazios: omite a seção de bullets", async () => {
    const children = buildReportChildren(makeInput({ insights: { bullets: [] } }));
    expect(hasText(children, "Insights priorizados")).toBe(false);
    const result = await generateScreenerPdf(makeInput({ insights: { bullets: [] } }));
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("renderiza seção Radar de Maturidade com dimensionScores (RADAR-01)", async () => {
    const children = buildReportChildren(makeInput());
    expect(hasText(children, "Radar de maturidade")).toBe(true);
    const result = await generateScreenerPdf(makeInput());
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("card do estágio renderiza o índice DMBOK2 (MET-20)", () => {
    const children = buildReportChildren(makeInput());
    expect(
      hasText(children, "Índice de Maturidade Rhema · base DAMA-DMBOK2"),
    ).toBe(true);
  });

  it("leitura do radar renderiza a escala DMBOK2 e não a escala antiga (MET-21)", () => {
    const children = buildReportChildren(makeInput());
    expect(
      hasText(
        children,
        "Escala de níveis (DAMA-DMBOK2): 1 Inicial · 2 Repetível · 3 Definido · 4 Gerenciado · 5 Otimizado",
      ),
    ).toBe(true);
    expect(hasText(children, "1 Inicial · 2 Emergente")).toBe(false);
  });

  it("nota metodológica renderiza a referência do contrato (MET-24)", () => {
    const children = buildReportChildren(makeInput());
    expect(hasText(children, "NOTA METODOLÓGICA")).toBe(true);
    expect(
      hasText(
        children,
        "Índice proprietário da Rhema Data, estruturado sobre as áreas de conhecimento do DAMA-DMBOK2 e sua abordagem de avaliação de maturidade (cap. 15), com pesos ajustados ao segmento e ao porte da empresa. Instrumento de triagem por autoavaliação; não é certificação.",
      ),
    ).toBe(true);
  });

  it("texto renderizado não cita CMMI, DCAM nem DMM (MET-25)", () => {
    const children = buildReportChildren(
      makeInput({
        analysis: {
          resumo: "r",
          dores: [],
          contexto_concorrentes: [{ nome: "Concorrente X", contexto: "c" }],
        },
        insights: { bullets: [{ texto: "Insight", prioridade: "alta" }] },
      }),
    );
    const renderedText = collectTexts(children).join("\n");
    expect(renderedText).not.toContain("CMMI");
    expect(renderedText).not.toContain("DCAM");
    expect(renderedText).not.toContain("DMM");
  });

  it("tabela de dimensões tem os cabeçalhos de peso no setor e peso padrão, sem SCORE (MET-22)", () => {
    const children = buildReportChildren(makeInput());
    const texts = collectTexts(children);
    const headerIndex = texts.indexOf("DIMENSÃO");
    expect(headerIndex).toBeGreaterThanOrEqual(0);
    expect(texts.slice(headerIndex, headerIndex + 4)).toEqual([
      "DIMENSÃO",
      "NÍVEL",
      "PESO NO SETOR",
      "PESO PADRÃO",
    ]);
    expect(texts).not.toContain("SCORE");
  });

  it("linha da dimensão mostra área DMBOK2 e pesos em porcentagem (MET-23)", () => {
    const children = buildReportChildren(
      makeInput({
        dimensionScores: [
          {
            name: "Segurança e Conformidade",
            nivel: 3,
            peso: 13,
            pesoPadrao: 10,
            areaDmbok: "Data Security",
          },
        ],
      }),
    );
    const texts = collectTexts(children);
    const rowIndex = texts.indexOf("Segurança e Conformidade");
    expect(rowIndex).toBeGreaterThanOrEqual(0);
    expect(texts.slice(rowIndex, rowIndex + 5)).toEqual([
      "Segurança e Conformidade",
      "Data Security",
      "3",
      "13%",
      "10%",
    ]);
  });

  it("omite a seção Radar quando dimensionScores vazio (RADAR-01 edge)", () => {
    const children = buildReportChildren(makeInput({ dimensionScores: [] }));
    expect(hasText(children, "Radar de maturidade")).toBe(false);
  });

  it("location presente: exibe Cidade/UF uma única vez na capa (LOC-16)", () => {
    const children = buildReportChildren(
      makeInput({ location: { city: "São Paulo", state: "SP" } }),
    );
    expect(hasText(children, "São Paulo/SP")).toBe(true);
    expect(countText(children, "São Paulo/SP")).toBe(1);
    expect(countMetaDots(children)).toBe(4);
  });

  it("location com cidade composta e acentuada é renderizada verbatim (LOC-16)", () => {
    const children = buildReportChildren(
      makeInput({ location: { city: "São José do Rio Preto", state: "SP" } }),
    );
    expect(countText(children, "São José do Rio Preto/SP")).toBe(1);
  });

  it("location presente: mantém os demais itens do cabeçalho (LOC-16 regression)", () => {
    const children = buildReportChildren(
      makeInput({ location: { city: "São Paulo", state: "SP" } }),
    );
    expect(countText(children, "João Silva")).toBe(1);
    expect(countText(children, "Rhema Data")).toBe(1);
    expect(countText(children, "10 dimensões")).toBe(1);
    expect(countText(children, "Autoavaliação")).toBe(1);
  });

  it("sem location: não exibe Cidade/UF nem placeholder (LOC-17)", () => {
    const children = buildReportChildren(makeInput());
    expect(hasLocationText(children)).toBe(false);
    expect(collectTexts(children)).not.toContain("undefined/undefined");
    expect(countMetaDots(children)).toBe(3);
  });

  it("location com campos vazios é omitida da capa (LOC-17)", () => {
    const cases: { city: string; state: string }[] = [
      { city: "", state: "SP" },
      { city: "São Paulo", state: "" },
      { city: "   ", state: "   " },
    ];
    for (const location of cases) {
      const children = buildReportChildren(makeInput({ location }));
      expect(hasLocationText(children)).toBe(false);
      expect(countMetaDots(children)).toBe(3);
    }
  });

  it("location estrangeira: exibe Cidade, País na capa (PAIS-30)", () => {
    const children = buildReportChildren(
      makeInput({ location: { city: "Toronto", state: null, pais: "CA" } }),
    );
    expect(hasText(children, "Toronto, Canadá")).toBe(true);
    expect(countText(children, "Toronto, Canadá")).toBe(1);
    expect(countMetaDots(children)).toBe(4);
  });

  it("gera PDF com location estrangeira (PAIS-30)", async () => {
    const result = await generateScreenerPdf(
      makeInput({ location: { city: "Toronto", state: null, pais: "CA" } }),
    );
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("gera PDF com location presente (LOC-16)", async () => {
    const result = await generateScreenerPdf(
      makeInput({ location: { city: "São Paulo", state: "SP" } }),
    );
    expect(result.pdf.length).toBeGreaterThan(0);
  });

  it("sem arsenal mantém 2 páginas, ou 3 com analysis e insights (ARS-28)", () => {
    expect(buildReportChildren(makeInput())).toHaveLength(2);
    expect(
      buildReportChildren(
        makeInput({
          analysis: { resumo: "r", dores: [], contexto_concorrentes: [] },
          insights: { bullets: [{ texto: "I", prioridade: "alta" }] },
        }),
      ),
    ).toHaveLength(3);
  });

  it("com arsenal acrescenta 3 páginas depois das do diagnóstico (ARS-27)", () => {
    const base = buildReportChildren(makeInput());
    const withArsenal = buildReportChildren(makeInput({ arsenal: makeArsenal() }));

    expect(withArsenal).toHaveLength(5);
    expect(withArsenal.slice(0, base.length).map((child) => child.key)).toEqual(
      base.map((child) => child.key),
    );
    expect(withArsenal.slice(0, base.length).map(collectTexts)).toEqual(
      base.map(collectTexts),
    );
    expect(withArsenal.slice(-3).map((child) => child.key)).toEqual([
      "arsenal-1",
      "arsenal-2",
      "arsenal-3",
    ]);
  });

  it("com arsenal e analysis + insights mantém as páginas do diagnóstico e chega a 6 (ARS-27, ARS-28)", () => {
    const base = buildReportChildren(
      makeInput({
        analysis: { resumo: "r", dores: [], contexto_concorrentes: [] },
        insights: { bullets: [{ texto: "I", prioridade: "alta" }] },
      }),
    );
    const withArsenal = buildReportChildren(
      makeInput({
        analysis: { resumo: "r", dores: [], contexto_concorrentes: [] },
        insights: { bullets: [{ texto: "I", prioridade: "alta" }] },
        arsenal: makeArsenal(),
      }),
    );

    expect(base).toHaveLength(3);
    expect(withArsenal).toHaveLength(6);
    expect(withArsenal.slice(0, 3).map((child) => child.key)).toEqual(
      base.map((child) => child.key),
    );
    expect(withArsenal.slice(-3).map((child) => child.key)).toEqual([
      "arsenal-1",
      "arsenal-2",
      "arsenal-3",
    ]);
  });

  it("gera PDF com arsenal: buffer %PDF e contagem de páginas calibrada (ARS-37)", async () => {
    const withoutArsenal = await generateScreenerPdf(makeInput());
    const basePages = countPdfPages(withoutArsenal.pdf);
    expect(basePages).toBe(3);

    const withArsenal = await generateScreenerPdf(makeInput({ arsenal: makeArsenal() }));
    expect(withArsenal.pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
    expect(countPdfPages(withArsenal.pdf)).toBe(basePages + 3);
  });

  it("gera PDF com arsenal e analysis + insights com as páginas do diagnóstico + 3 (ARS-37)", async () => {
    const input = makeInput({
      analysis: { resumo: "r", dores: [], contexto_concorrentes: [] },
      insights: { bullets: [{ texto: "I", prioridade: "alta" }] },
    });
    const withoutArsenal = await generateScreenerPdf(input);
    expect(countPdfPages(withoutArsenal.pdf)).toBe(3);

    const withArsenal = await generateScreenerPdf({ ...input, arsenal: makeArsenal() });
    expect(withArsenal.pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
    expect(countPdfPages(withArsenal.pdf)).toBe(6);
  });

  it("teto do schema (5 pontos, 6 objeções, 10 perguntas) cabe em exatamente 3 páginas de Arsenal (ARS-27, ARS-37)", async () => {
    const input = makeInput({
      analysis: {
        resumo:
          "Indústria de médio porte investe em plataforma de dados, mas mantém decisões de priorização informais e depende de poucas pessoas para conciliar números entre áreas.",
        dores: [
          {
            dimensao_id: "d04",
            dimensao: "Qualidade de Dados",
            dor: "Cadastros e indicadores divergem entre sistemas e a conciliação é manual.",
            evidencia_mercado: true,
            confianca: 0.8,
          },
        ],
        contexto_concorrentes: [
          {
            nome: "Concorrente A",
            contexto: "Estruturou governança de dados e comitê de priorização.",
          },
        ],
      },
      insights: {
        bullets: [
          {
            texto: "Definir dono formal por domínio de dados.",
            prioridade: "alta",
            titulo: "Governança com dono",
          },
        ],
      },
    });
    const withoutArsenal = await generateScreenerPdf(input);
    const basePages = countPdfPages(withoutArsenal.pdf);
    const withMaxArsenal = await generateScreenerPdf({
      ...input,
      arsenal: makeMaxArsenal(),
    });

    expect(withMaxArsenal.pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
    expect(countPdfPages(withMaxArsenal.pdf)).toBe(basePages + 3);
  });

  const CONTEXTO_GERADO =
    "Operação regional com dados centralizados, governança definida e indicadores revisados em comitê mensal. ";

  function competitor(nome: string, contexto: string) {
    return { nome, contexto };
  }

  function repetido(tamanho: number): string {
    return CONTEXTO_GERADO.repeat(4).slice(0, tamanho);
  }

  it("referencias_mercado: renderiza bloco com título e os nomes (CONC-14)", () => {
    const children = buildReportChildren(
      makeInput({
        analysis: {
          resumo: "r",
          dores: [],
          contexto_concorrentes: [competitor("Concorrente X", "Mesmo modelo de negócio.")],
          referencias_mercado: [
            competitor("Referência A", "Líder de outro porte."),
            competitor("Referência B", "Modelo adjacente."),
          ],
        },
      }),
    );

    expect(hasText(children, "Referências de mercado")).toBe(true);
    const rendered = collectTexts(children).join("\n");
    expect(rendered).toContain("Referência A");
    expect(rendered).toContain("Referência B");
    expect(rendered).toContain("Concorrente X");
  });

  it("sem referencias_mercado: omite o bloco Referências de mercado (CONC-17)", () => {
    const semCampo = buildReportChildren(
      makeInput({
        analysis: {
          resumo: "r",
          dores: [],
          contexto_concorrentes: [competitor("Concorrente X", "Mesmo modelo de negócio.")],
        },
      }),
    );
    const listaVazia = buildReportChildren(
      makeInput({
        analysis: {
          resumo: "r",
          dores: [],
          contexto_concorrentes: [competitor("Concorrente X", "Mesmo modelo de negócio.")],
          referencias_mercado: [],
        },
      }),
    );

    expect(hasText(semCampo, "Referências de mercado")).toBe(false);
    expect(hasText(listaVazia, "Referências de mercado")).toBe(false);
    expect(hasText(semCampo, "Concorrentes")).toBe(true);
  });

  it("teto do schema (4 diretos + 4 referências, 300 caracteres) mantém a contagem de páginas (CONC-15)", async () => {
    const diretos = Array.from({ length: 4 }, (_, index) =>
      competitor(`Concorrente ${index + 1}`, repetido(300)),
    );
    const referencias = Array.from({ length: 4 }, (_, index) =>
      competitor(`Referência ${index + 1}`, repetido(300)),
    );

    const semReferencias = await generateScreenerPdf(
      makeInput({
        analysis: { resumo: "r", dores: [], contexto_concorrentes: diretos },
      }),
    );
    const comReferencias = await generateScreenerPdf(
      makeInput({
        analysis: {
          resumo: "r",
          dores: [],
          contexto_concorrentes: diretos,
          referencias_mercado: referencias,
        },
      }),
    );

    const basePages = countPdfPages(semReferencias.pdf);
    expect(basePages).toBe(3);
    expect(countPdfPages(comReferencias.pdf)).toBe(basePages);
  });

  it("6 objeções com texto típico não estouram a página de contornos (ARS-27)", async () => {
    const objections = [
      {
        grupo: "ja-temos" as const,
        objecao_provavel:
          "Já temos time de dados e ferramenta de BI; o que falta é execução, não método.",
        contorno:
          "Peça o critério por trás dessa conclusão. Devolva o que o próprio diagnóstico aponta: erros só aparecem quando alguém reclama e uma ou duas pessoas fazem tudo. Proponha um recorte pequeno em um único domínio de cadastro crítico, com dono e regra de qualidade definidos antes de ampliar indicadores.",
        apoio:
          "Time e ferramenta existem, mas qualidade e capacidade seguem em nível baixo no diagnóstico.",
      },
      {
        grupo: "preco" as const,
        objecao_provavel: "Um projeto desse porte não cabe no orçamento deste ano.",
        contorno:
          "Separe o custo de adiar do custo do projeto: pergunte quanto esforço as áreas já gastam conciliando manualmente os indicadores e o que deixa de ser decidido quando os números divergem. Depois proponha um primeiro recorte ligado à dor que a diretoria já reconhece, não a iniciativa inteira.",
        apoio:
          "O diagnóstico registra conciliação manual e decisões informais de priorização como rotina atual.",
      },
      {
        grupo: "timing" as const,
        objecao_provavel:
          "Só vamos tratar qualidade de dados depois de concluir os projetos que já estão na fila.",
        contorno:
          "Pergunte o que muda nesses projetos se os cadastros continuarem divergentes e qual evidência faria o tema entrar na pauta antes. Use o desequilíbrio entre a dimensão mais madura e a menos madura como ponto de partida da conversa, sem prometer resultado de outra iniciativa.",
        apoio:
          "Projetos analíticos construídos sobre cadastro não sincronizado tendem a reproduzir a divergência.",
      },
      {
        grupo: "risco-dados" as const,
        objecao_provavel:
          "Mexer em cadastros e dados de clientes aumenta o risco de exposição e de descumprimento da LGPD.",
        contorno:
          "Reconheça o risco e não prometa o que não está sob seu controle. Traga segurança e jurídico para a conversa, mapeando base legal, classificação e controle de acesso antes de qualquer tratamento. O diagnóstico mostra justamente que hoje esse mapeamento não existe e o acesso é informal.",
        apoio:
          "Segurança e Conformidade está em nível 1: sem mapeamento, assume-se que tudo está nos sistemas.",
      },
      {
        grupo: "decisao" as const,
        objecao_provavel:
          "Essa decisão não é minha; precisa passar por outras áreas e pelo conselho.",
        contorno:
          "Pergunte quem precisa estar na mesa e qual evidência cada área pede para aprovar. Proponha levar o próprio resultado do diagnóstico como material comum, para que a discussão seja sobre a mesma linha de base e não sobre percepções diferentes entre as áreas envolvidas.",
        apoio:
          "Patrocínio Executivo e Business Case está em nível baixo, com aprovação reativa caso a caso.",
      },
      {
        grupo: "confianca" as const,
        objecao_provavel:
          "Como sei que essa abordagem funciona no nosso contexto industrial e no nosso volume de dados?",
        contorno:
          "Não traga case inventado. Pergunte quais critérios tornariam o piloto verificável para vocês e proponha um recorte mensurável, com linha de base definida pelo próprio cliente a partir dos indicadores que hoje divergem entre as áreas.",
        apoio:
          "O diagnóstico fornece a linha de base: níveis por dimensão e as dores já reconhecidas pela própria empresa.",
      },
    ];
    const withoutArsenal = await generateScreenerPdf(makeInput());
    const basePages = countPdfPages(withoutArsenal.pdf);
    const withArsenal = await generateScreenerPdf(
      makeInput({ arsenal: makeArsenal({ objecoes: objections }) }),
    );

    expect(objections).toHaveLength(6);
    expect(countPdfPages(withArsenal.pdf)).toBe(basePages + 3);
  });
});
