import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import type { LanguageModel } from "ai";
import { extractJson, generateValidatedJson, LlmEmptyOutputError, LlmJsonError, LlmTimeoutError } from "./llm-json";

const llm = {} as LanguageModel;
const schema = z.object({ bullets: z.array(z.string()) }).strict();

function fakeGenerate(...responses: { text: string; finishReason?: string }[]) {
  const fn = vi.fn();
  for (const r of responses) {
    fn.mockResolvedValueOnce({ text: r.text, finishReason: r.finishReason ?? "stop" });
  }
  return fn;
}

describe("extractJson", () => {
  it("lê JSON puro", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it("ignora bloco <think> de modelos de raciocínio", () => {
    expect(extractJson('<think>pensando {não é json}</think>\n{"a":1}')).toEqual({ a: 1 });
  });

  it("lê JSON dentro de cerca markdown", () => {
    expect(extractJson('Segue:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("lê JSON com texto antes e depois", () => {
    expect(extractJson('Claro! {"a":1} Espero ter ajudado.')).toEqual({ a: 1 });
  });

  it("lança LlmJsonError para resposta vazia", () => {
    expect(() => extractJson("   ")).toThrow(LlmJsonError);
  });

  it("lança LlmJsonError para JSON truncado", () => {
    expect(() => extractJson('{"bullets":[{"texto":"cortad')).toThrow(LlmJsonError);
  });
});

describe("generateValidatedJson", () => {
  it("retorna o objeto validado na primeira tentativa", async () => {
    const generate = fakeGenerate({ text: '{"bullets":["x"]}' });

    const result = await generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate });

    expect(result).toEqual({ bullets: ["x"] });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("refaz quando a resposta é cortada por limite de tokens e pede concisão", async () => {
    const generate = fakeGenerate(
      { text: '{"bullets":["cort', finishReason: "length" },
      { text: '{"bullets":["ok"]}' },
    );

    const result = await generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate });

    expect(result).toEqual({ bullets: ["ok"] });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].prompt).toContain("cortada");
  });

  it("não repete quando a saída vem vazia e propaga saída vazia (fallback imediato)", async () => {
    const generate = fakeGenerate({ text: "" });

    await expect(
      generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate }),
    ).rejects.toBeInstanceOf(LlmEmptyOutputError);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("saída só com bloco <think> é saída vazia e não repete", async () => {
    const generate = fakeGenerate({ text: "<think>pensando muito</think>\n  " });

    await expect(
      generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate }),
    ).rejects.toBeInstanceOf(LlmEmptyOutputError);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("finish length com content vazio também é saída vazia e não repete", async () => {
    const generate = fakeGenerate({ text: "", finishReason: "length" });

    const erro = await generateValidatedJson({
      llm,
      prompt: "p",
      schema,
      maxOutputTokens: 100,
      generate,
    }).catch((err: unknown) => err);

    expect(erro).toBeInstanceOf(LlmEmptyOutputError);
    expect((erro as Error).message).toContain("finish=length");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("saída vazia depois de um re-prompt também não repete", async () => {
    const generate = fakeGenerate({ text: '{"bullets":[1]}' }, { text: "" });

    await expect(
      generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate }),
    ).rejects.toBeInstanceOf(LlmEmptyOutputError);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("content parcial com finish length continua repetindo com pedido de concisão", async () => {
    const generate = fakeGenerate(
      { text: '{"bullets":["cort', finishReason: "length" },
      { text: "" },
    );

    await expect(
      generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate }),
    ).rejects.toBeInstanceOf(LlmEmptyOutputError);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].prompt).toContain("cortada");
  });

  it("refaz enviando os campos inválidos quando o schema falha", async () => {
    const generate = fakeGenerate({ text: '{"bullets":[1]}' }, { text: '{"bullets":["1"]}' });

    const result = await generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate });

    expect(result).toEqual({ bullets: ["1"] });
    expect(generate.mock.calls[1][0].prompt).toContain("bullets.0");
  });

  it("aplica normalize antes de validar", async () => {
    const generate = fakeGenerate({ text: '{"bullets":["a","b","c"]}' });

    const result = await generateValidatedJson({
      llm,
      prompt: "p",
      schema,
      maxOutputTokens: 100,
      generate,
      normalize: (raw) => ({ bullets: (raw as { bullets: string[] }).bullets.slice(0, 1) }),
    });

    expect(result).toEqual({ bullets: ["a"] });
  });

  it("lança LlmJsonError com o último motivo após esgotar as tentativas", async () => {
    const generate = fakeGenerate({ text: "nada" }, { text: "nada" }, { text: "nada" });

    await expect(
      generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate }),
    ).rejects.toThrow("Resposta do LLM não contém JSON válido (após 3 tentativas)");
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it("repassa reasoning e abortSignal em todas as tentativas, inclusive no re-prompt", async () => {
    const generate = fakeGenerate({ text: "nada" }, { text: '{"bullets":["ok"]}' });
    const abortSignal = AbortSignal.timeout(5_000);

    await generateValidatedJson({
      llm,
      prompt: "p",
      schema,
      maxOutputTokens: 100,
      generate,
      reasoning: "high",
      abortSignal,
    });

    expect(generate).toHaveBeenCalledTimes(2);
    for (const call of generate.mock.calls) {
      expect(call[0].reasoning).toBe("high");
      expect(call[0].abortSignal).toBe(abortSignal);
    }
  });

  it("omite reasoning e abortSignal quando não configurados", async () => {
    const generate = fakeGenerate({ text: '{"bullets":[]}' });

    await generateValidatedJson({ llm, prompt: "p", schema, maxOutputTokens: 100, generate });

    const options = generate.mock.calls[0][0];
    expect(options).not.toHaveProperty("reasoning");
    expect(options).not.toHaveProperty("abortSignal");
  });
});

describe("timeout da tentativa primária (N1)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function hangUntilAbort(rejectName = "AbortError") {
    return vi.fn(
      (opts: { abortSignal?: AbortSignal }) =>
        new Promise<never>((_, reject) => {
          opts.abortSignal?.addEventListener("abort", () =>
            reject(Object.assign(new Error("aborted"), { name: rejectName })),
          );
        }),
    );
  }

  it("aborta no teto com o abortSignal e lança LlmTimeoutError sem repetir", async () => {
    vi.useFakeTimers();
    const generate = hangUntilAbort();

    const resultado = generateValidatedJson({
      llm,
      prompt: "p",
      schema,
      maxOutputTokens: 100,
      generate: generate as never,
      timeoutMs: 1_000,
    }).catch((err: unknown) => err);

    await vi.advanceTimersByTimeAsync(999);
    expect(generate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    const erro = await resultado;
    expect(erro).toBeInstanceOf(LlmTimeoutError);
    expect((erro as Error).message).toContain("1000 ms");
    expect((erro as Error).cause).toBeInstanceOf(Error);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0][0].abortSignal?.aborted).toBe(true);
  });

  it("limpa o timer quando a resposta chega antes do teto", async () => {
    vi.useFakeTimers();
    const generate = fakeGenerate({ text: '{"bullets":[]}' });

    await generateValidatedJson({
      llm,
      prompt: "p",
      schema,
      maxOutputTokens: 100,
      generate,
      timeoutMs: 1_000,
    });

    expect(vi.getTimerCount()).toBe(0);
  });

  it("abort externo não vira timeout: o erro original sobe", async () => {
    vi.useFakeTimers();
    const generate = hangUntilAbort();
    const controller = new AbortController();

    const resultado = generateValidatedJson({
      llm,
      prompt: "p",
      schema,
      maxOutputTokens: 100,
      generate: generate as never,
      timeoutMs: 5_000,
      abortSignal: controller.signal,
    }).catch((err: unknown) => err);

    controller.abort();
    const erro = await resultado;

    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(LlmTimeoutError);
    expect(generate).toHaveBeenCalledTimes(1);
  });
});
