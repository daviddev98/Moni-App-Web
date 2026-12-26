import { z } from "zod";
import type { VoiceCommandParserAdapter } from "@/application/ports/voice-command-parser";
import type { ParsedVoiceCommand, VoiceParseInput } from "@/domain/voice/voice-command";

export class LlmParserNotConfiguredError extends Error {
  readonly code = "LLM_NOT_CONFIGURED" as const;

  constructor(message = "Parser LLM no configurado") {
    super(message);
    this.name = "LlmParserNotConfiguredError";
  }
}

export const llmParsedVoiceCommandSchema = z.object({
  parserSource: z.literal("LLM").default("LLM"),
  originalTranscript: z.string(),
  normalizedText: z.string(),
  isPlannedSuggestion: z.boolean().default(false),
  operationType: z.enum(["GASTO", "INGRESO", "PAGO_TARJETA", "TRANSFERENCIA"]).nullable(),
  amountCents: z.number().int().positive().nullable(),
  currency: z.enum(["HNL", "USD"]),
  currencyInferred: z.boolean().default(false),
  sourceAccountId: z.string().nullable(),
  sourceCardId: z.string().nullable(),
  destinationAccountId: z.string().nullable(),
  destinationCardId: z.string().nullable(),
  categoryId: z.string().nullable(),
  suggestedCategoryId: z.string().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateExplicit: z.boolean().default(false),
  description: z.string(),
  fieldConfidence: z.object({
    operationType: z.number().min(0).max(1),
    amount: z.number().min(0).max(1),
    currency: z.number().min(0).max(1),
    source: z.number().min(0).max(1),
    destination: z.number().min(0).max(1),
    category: z.number().min(0).max(1),
    date: z.number().min(0).max(1),
  }),
  overallConfidence: z.number().min(0).max(1),
  confidenceLevel: z.enum(["ALTA", "MEDIA", "BAJA"]),
  missingFields: z.array(z.string()),
  ambiguities: z
    .array(
      z.object({
        field: z.enum(["operationType", "source", "destination", "currency"]),
        message: z.string(),
        options: z.array(z.object({ value: z.string(), label: z.string() })),
      })
    )
    .default([]),
  warnings: z.array(z.string()).default([]),
});

export type LlmRawFetcher = (input: VoiceParseInput) => Promise<unknown>;

/**
 * Optional stub for an external LLM voice parser.
 * Never required for Moni to work: if no API key or fetcher is configured,
 * it rejects with LlmParserNotConfiguredError and the use case falls back to the
 * deterministic Spanish parser. Any response returned is strictly validated with Zod.
 */
export class LlmVoiceParserAdapter implements VoiceCommandParserAdapter {
  readonly source = "LLM" as const;

  constructor(
    private readonly options: {
      readonly apiKey?: string;
      readonly fetcher?: LlmRawFetcher;
    } = {}
  ) {}

  async parse(input: VoiceParseInput): Promise<ParsedVoiceCommand> {
    if (!this.options.fetcher && !this.options.apiKey) {
      throw new LlmParserNotConfiguredError("Parser LLM no configurado");
    }
    if (!this.options.fetcher) {
      throw new LlmParserNotConfiguredError(
        "Parser LLM no configurado: falta implementar el proveedor remoto."
      );
    }

    const raw = await this.options.fetcher(input);
    const validated = llmParsedVoiceCommandSchema.safeParse(raw);
    if (!validated.success) {
      throw new Error(
        `Respuesta del parser LLM inválida: ${validated.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}`
      );
    }
    return validated.data;
  }
}
