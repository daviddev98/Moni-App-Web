import { describe, expect, it } from "vitest";
import { interpretarDictado } from "@/application/use-cases/voice-use-cases";
import { createInMemoryMoniDeps } from "@/infrastructure/db/in-memory-repositories";
import { DeterministicSpanishVoiceParser } from "./deterministic-spanish-voice-parser";
import {
  LlmParserNotConfiguredError,
  LlmVoiceParserAdapter,
} from "./llm-voice-parser-adapter";

describe("voice-parser-adapters", () => {
  it("DeterministicSpanishVoiceParser cumple la interfaz VoiceCommandParserAdapter", async () => {
    const parser = new DeterministicSpanishVoiceParser();
    expect(parser.source).toBe("DETERMINISTIC");
    const draft = await parser.parse({
      transcript: "Gasté 500 lempiras en gasolina con BAC1",
      today: "2026-12-26",
      accounts: [],
      cards: [{ id: "c1", name: "BAC1", aliases: ["bac1"] }],
      categories: [{ id: "cat1", name: "Combustible", kind: "GASTO", keywords: ["gasolina"] }],
      defaultCurrency: "HNL",
    });
    expect(draft.parserSource).toBe("DETERMINISTIC");
    expect(draft.amountCents).toBe(50000);
    expect(draft.sourceCardId).toBe("c1");
  });

  it("LlmVoiceParserAdapter sin configurar lanza 'Parser LLM no configurado' y el caso de uso cae al determinístico", async () => {
    const llm = new LlmVoiceParserAdapter();
    expect(llm.source).toBe("LLM");
    await expect(
      llm.parse({
        transcript: "Gasté 100 lempiras",
        today: "2026-12-26",
        accounts: [],
        cards: [],
        categories: [],
        defaultCurrency: "HNL",
      })
    ).rejects.toThrow(LlmParserNotConfiguredError);

    const deps = createInMemoryMoniDeps({ llmVoiceParser: llm });
    const res = await interpretarDictado(deps, "Gasté 250 lempiras", { preferLlm: true });
    expect(res.draft.parserSource).toBe("DETERMINISTIC");
    expect(res.draft.amountCents).toBe(25000);
    expect(res.fallbackNotice).toContain("Parser LLM no configurado");
  });

  it("LlmVoiceParserAdapter valida la salida simulada con Zod", async () => {
    const validLlm = new LlmVoiceParserAdapter({
      fetcher: async () => ({
        parserSource: "LLM",
        originalTranscript: "Gasté 100 en café",
        normalizedText: "gaste 100 en cafe",
        isPlannedSuggestion: false,
        operationType: "GASTO",
        amountCents: 10000,
        currency: "HNL",
        currencyInferred: true,
        sourceAccountId: "acc-1",
        sourceCardId: null,
        destinationAccountId: null,
        destinationCardId: null,
        categoryId: "cat-1",
        suggestedCategoryId: null,
        date: "2026-12-26",
        dateExplicit: false,
        description: "Café",
        fieldConfidence: {
          operationType: 0.95,
          amount: 0.99,
          currency: 0.7,
          source: 0.9,
          destination: 0,
          category: 0.92,
          date: 0.85,
        },
        overallConfidence: 0.93,
        confidenceLevel: "ALTA",
        missingFields: [],
        ambiguities: [],
        warnings: [],
      }),
    });

    const parsed = await validLlm.parse({
      transcript: "Gasté 100 en café",
      today: "2026-12-26",
      accounts: [],
      cards: [],
      categories: [],
      defaultCurrency: "HNL",
    });
    expect(parsed.parserSource).toBe("LLM");
    expect(parsed.amountCents).toBe(10000);

    const invalidLlm = new LlmVoiceParserAdapter({
      fetcher: async () => ({
        parserSource: "LLM",
        amountCents: -50, // inválido!
      }),
    });
    await expect(
      invalidLlm.parse({
        transcript: "bad",
        today: "2026-12-26",
        accounts: [],
        cards: [],
        categories: [],
        defaultCurrency: "HNL",
      })
    ).rejects.toThrow("Respuesta del parser LLM inválida");
  });
});
