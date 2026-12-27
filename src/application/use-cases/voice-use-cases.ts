import type { PlannedMovement } from "@/domain/finance/projection";
import type { Transaction } from "@/domain/finance/transaction";
import type { CalendarDate } from "@/domain/shared/dates";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import type { Currency } from "@/domain/shared/money";
import { errList, ok, type Result } from "@/domain/shared/result";
import type { VoiceOperationType } from "@/domain/voice/operation-detector";
import type { ParsedVoiceCommand } from "@/domain/voice/voice-command";
import { appendAuditEvent } from "@/infrastructure/audit/audit-chain";
import { LlmParserNotConfiguredError } from "@/infrastructure/voice/llm-voice-parser-adapter";
import type { MoniAppDeps } from "../ports/repositories";
import { crearMovimientoProyectado } from "./planned-use-cases";
import {
  registrarGasto,
  registrarIngreso,
  registrarPagoTarjeta,
  registrarTransferencia,
} from "./transaction-use-cases";

export interface InterpretVoiceResult {
  readonly draft: ParsedVoiceCommand;
  readonly fallbackNotice: string | null;
}

export async function interpretarDictado(
  deps: MoniAppDeps,
  transcript: string,
  options: { readonly preferLlm?: boolean } = {}
): Promise<InterpretVoiceResult> {
  const [accounts, cards, categories, settings] = await Promise.all([
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.categories.list(),
    deps.settings.getSettings(),
  ]);

  const input = {
    transcript,
    today: deps.clock.today(),
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      aliases: a.aliases,
    })),
    cards: cards.map((c) => ({
      id: c.id,
      name: c.name,
      bank: c.bank,
      aliases: c.aliases,
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      keywords: c.keywords,
    })),
    defaultCurrency: settings.defaultCurrency,
    fuzzyThreshold: settings.voiceFuzzyThreshold,
    confidenceThresholds: {
      high: settings.voiceHighConfidence,
      medium: settings.voiceMediumConfidence,
    },
  };

  if (options.preferLlm && deps.llmVoiceParser) {
    try {
      const llmDraft = await deps.llmVoiceParser.parse(input);
      return { draft: llmDraft, fallbackNotice: null };
    } catch (error) {
      const msg =
        error instanceof LlmParserNotConfiguredError
          ? `${error.message}; se usó el parser determinístico local.`
          : "Parser LLM no disponible; se usó el parser determinístico local.";
      const fallback = await deps.voiceParser.parse(input);
      return { draft: fallback, fallbackNotice: msg };
    }
  }

  const draft = await deps.voiceParser.parse(input);
  return { draft, fallbackNotice: null };
}

export interface ConfirmVoiceInput {
  readonly saveAsPlanned: boolean;
  readonly operationType: VoiceOperationType | null;
  readonly amountCents: number | null;
  readonly currency: Currency;
  readonly sourceAccountId?: string | null;
  readonly sourceCardId?: string | null;
  readonly destinationAccountId?: string | null;
  readonly destinationCardId?: string | null;
  readonly categoryId?: string | null;
  readonly date: CalendarDate;
  readonly description: string;
  readonly originalTranscript: string;
  readonly parserUsed: "DETERMINISTIC" | "LLM";
  readonly confidence?: number | null;
  readonly appliedExchangeRateScaled?: number | null;
  readonly receiptImage?: string | null;
  readonly includeInAvailable?: boolean;
  readonly recurrence?: "NINGUNA" | "MENSUAL" | "QUINCENAL";
}

export type ConfirmedVoiceOutput =
  | { readonly kind: "TRANSACTION"; readonly transaction: Transaction }
  | { readonly kind: "PLANNED"; readonly planned: PlannedMovement };

export async function confirmarMovimientoDesdeVoz(
  deps: MoniAppDeps,
  input: ConfirmVoiceInput
): Promise<Result<ConfirmedVoiceOutput, DomainError[]>> {
  const preErrors: DomainError[] = [];
  if (!input.operationType) {
    preErrors.push(
      createDomainError(
        "VOICE_DRAFT_INCOMPLETE",
        "Debes seleccionar el tipo de movimiento antes de confirmar.",
        "operationType"
      )
    );
  }
  if (input.amountCents === null || !Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    preErrors.push(
      createDomainError(
        "VOICE_DRAFT_INCOMPLETE",
        "Debes indicar un monto mayor que cero antes de confirmar.",
        "amountCents"
      )
    );
  }
  if (preErrors.length > 0 || !input.operationType || input.amountCents === null) {
    return errList(preErrors);
  }

  if (input.saveAsPlanned) {
    const pmRes = await crearMovimientoProyectado(deps, {
      expectedDate: input.date,
      type: input.operationType,
      amountCents: input.amountCents,
      currency: input.currency,
      sourceAccountId: input.sourceAccountId ?? null,
      sourceCardId: input.sourceCardId ?? null,
      destinationAccountId: input.destinationAccountId ?? null,
      destinationCardId: input.destinationCardId ?? null,
      categoryId: input.categoryId ?? null,
      description: input.description,
      includeInAvailable: input.includeInAvailable ?? false,
      recurrence: input.recurrence ?? "NINGUNA",
    });
    if (!pmRes.ok) return pmRes;

    // Also log the voice transcript for auditability
    await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
      type: "TRANSACTION_VOICE_CREATED",
      entityType: "PlannedMovement",
      entityId: pmRes.value.id,
      payload: {
        savedAsPlanned: true,
        originalTranscript: input.originalTranscript,
        parserUsed: input.parserUsed,
        confidence: input.confidence ?? null,
      },
    });
    return ok({ kind: "PLANNED", planned: pmRes.value });
  }

  switch (input.operationType) {
    case "GASTO": {
      const res = await registrarGasto(deps, {
        date: input.date,
        amountCents: input.amountCents,
        currency: input.currency,
        sourceAccountId: input.sourceAccountId ?? null,
        sourceCardId: input.sourceCardId ?? null,
        categoryId: input.categoryId ?? null,
        description: input.description,
        appliedExchangeRateScaled: input.appliedExchangeRateScaled,
        receiptImage: input.receiptImage ?? null,
        origin: "VOZ",
        originalTranscript: input.originalTranscript,
        parserUsed: input.parserUsed,
        confidence: input.confidence ?? null,
      });
      return res.ok ? ok({ kind: "TRANSACTION", transaction: res.value }) : res;
    }

    case "INGRESO": {
      const res = await registrarIngreso(deps, {
        date: input.date,
        amountCents: input.amountCents,
        currency: input.currency,
        destinationAccountId: input.destinationAccountId ?? null,
        destinationCardId: input.destinationCardId ?? null,
        categoryId: input.categoryId ?? null,
        description: input.description,
        origin: "VOZ",
        originalTranscript: input.originalTranscript,
        parserUsed: input.parserUsed,
        confidence: input.confidence ?? null,
      });
      return res.ok ? ok({ kind: "TRANSACTION", transaction: res.value }) : res;
    }

    case "PAGO_TARJETA": {
      const missing: DomainError[] = [];
      if (!input.sourceAccountId) {
        missing.push(
          createDomainError("MISSING_SOURCE", "Selecciona la cuenta origen.", "sourceAccountId")
        );
      }
      if (!input.destinationCardId) {
        missing.push(
          createDomainError(
            "MISSING_DESTINATION",
            "Selecciona la tarjeta destino.",
            "destinationCardId"
          )
        );
      }
      if (missing.length > 0 || !input.sourceAccountId || !input.destinationCardId) {
        return errList(missing);
      }

      const res = await registrarPagoTarjeta(deps, {
        date: input.date,
        debtAmountCents: input.amountCents,
        debtCurrency: input.currency,
        sourceAccountId: input.sourceAccountId,
        destinationCardId: input.destinationCardId,
        description: input.description,
        appliedExchangeRateScaled: input.appliedExchangeRateScaled,
        origin: "VOZ",
        originalTranscript: input.originalTranscript,
        parserUsed: input.parserUsed,
        confidence: input.confidence ?? null,
      });
      return res.ok ? ok({ kind: "TRANSACTION", transaction: res.value }) : res;
    }

    case "TRANSFERENCIA": {
      const missing: DomainError[] = [];
      if (!input.sourceAccountId) {
        missing.push(
          createDomainError("MISSING_SOURCE", "Selecciona la cuenta origen.", "sourceAccountId")
        );
      }
      if (!input.destinationAccountId) {
        missing.push(
          createDomainError(
            "MISSING_DESTINATION",
            "Selecciona la cuenta destino.",
            "destinationAccountId"
          )
        );
      }
      if (missing.length > 0 || !input.sourceAccountId || !input.destinationAccountId) {
        return errList(missing);
      }

      const res = await registrarTransferencia(deps, {
        date: input.date,
        amountCents: input.amountCents,
        sourceAccountId: input.sourceAccountId,
        destinationAccountId: input.destinationAccountId,
        description: input.description,
        appliedExchangeRateScaled: input.appliedExchangeRateScaled,
        origin: "VOZ",
        originalTranscript: input.originalTranscript,
        parserUsed: input.parserUsed,
        confidence: input.confidence ?? null,
      });
      return res.ok ? ok({ kind: "TRANSACTION", transaction: res.value }) : res;
    }
  }
}
