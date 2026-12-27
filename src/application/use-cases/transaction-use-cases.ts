import {
  validateTransactionInput,
  voidTransaction,
  type AdjustmentDirection,
  type Transaction,
  type TransactionOrigin,
} from "@/domain/finance/transaction";
import {
  buildCardPaymentTransaction,
  buildTransferTransaction,
} from "@/domain/finance/transfer-rules";
import type { CalendarDate } from "@/domain/shared/dates";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import { convertMoney, getEffectiveExchangeRate } from "@/domain/shared/exchange-rate";
import type { Currency } from "@/domain/shared/money";
import { errList, ok, type Result } from "@/domain/shared/result";
import { appendAuditEvent } from "@/infrastructure/audit/audit-chain";
import { exportTransactionsToCsv } from "@/infrastructure/export/csv-exporter";
import type { MoniAppDeps, TransactionFilter } from "../ports/repositories";

export interface RegistrarGastoInput {
  readonly date: CalendarDate;
  readonly amountCents: number;
  readonly currency: Currency;
  readonly sourceAccountId?: string | null;
  readonly sourceCardId?: string | null;
  readonly categoryId: string | null;
  readonly description: string;
  readonly appliedExchangeRateScaled?: number | null;
  readonly receiptImage?: string | null;
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
}

export async function registrarGasto(
  deps: MoniAppDeps,
  input: RegistrarGastoInput
): Promise<Result<Transaction, DomainError[]>> {
  const errors: DomainError[] = [];
  let sourceDebitedCents: number | null = null;
  let sourceCurrency: Currency | null = null;
  let appliedRate = input.appliedExchangeRateScaled ?? null;

  if (input.sourceAccountId) {
    const acc = await deps.accounts.findById(input.sourceAccountId);
    if (!acc) {
      errors.push(
        createDomainError("NOT_FOUND", "Cuenta origen no encontrada.", "sourceAccountId")
      );
    } else if (acc.archived) {
      errors.push(
        createDomainError("ACCOUNT_ARCHIVED", "La cuenta origen está archivada.", "sourceAccountId")
      );
    } else if (acc.currency !== input.currency) {
      if (appliedRate === null) {
        const rates = await deps.exchangeRates.list();
        const rateRes = getEffectiveExchangeRate(rates, input.date);
        if (rateRes.ok) appliedRate = rateRes.value.rateScaled;
      }
      if (appliedRate === null) {
        errors.push(
          createDomainError(
            "EXCHANGE_RATE_REQUIRED",
            `Gasto en ${input.currency} desde cuenta en ${acc.currency} requiere tasa de cambio.`,
            "appliedExchangeRateScaled"
          )
        );
      } else if (input.amountCents > 0) {
        const conv = convertMoney(
          { amountCents: input.amountCents, currency: input.currency },
          acc.currency,
          appliedRate
        );
        if (!conv.ok) errors.push(...conv.error);
        else {
          sourceDebitedCents = conv.value.amountCents;
          sourceCurrency = acc.currency;
        }
      }
    }
  }

  if (input.sourceCardId) {
    const card = await deps.cards.findById(input.sourceCardId);
    if (!card) {
      errors.push(createDomainError("NOT_FOUND", "Tarjeta origen no encontrada.", "sourceCardId"));
    } else if (card.archived) {
      errors.push(
        createDomainError("INVALID_CREDIT_CARD", "La tarjeta origen está archivada.", "sourceCardId")
      );
    }
  }

  const txValidated = validateTransactionInput({
    id: deps.ids.nextId("tx"),
    date: input.date,
    type: "GASTO",
    amountCents: input.amountCents,
    currency: input.currency,
    sourceAccountId: input.sourceAccountId,
    sourceCardId: input.sourceCardId,
    sourceDebitedCents,
    sourceCurrency,
    appliedExchangeRateScaled: appliedRate,
    categoryId: input.categoryId,
    description: input.description,
    receiptImage: input.receiptImage ?? null,
    origin: input.origin ?? "MANUAL",
    originalTranscript: input.originalTranscript,
    parserUsed: input.parserUsed,
    confidence: input.confidence,
  });

  if (!txValidated.ok) {
    errors.push(...txValidated.error);
  }
  if (errors.length > 0 || !txValidated.ok) {
    return errList(errors);
  }

  const saved = await deps.transactions.save(txValidated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: saved.origin === "VOZ" ? "TRANSACTION_VOICE_CREATED" : "TRANSACTION_CREATED",
    entityType: "Transaction",
    entityId: saved.id,
    payload: {
      type: saved.type,
      date: saved.date,
      amountCents: saved.amountCents,
      currency: saved.currency,
      description: saved.description,
      origin: saved.origin,
      originalTranscript: saved.originalTranscript,
    },
  });
  return ok(saved);
}

export interface RegistrarIngresoInput {
  readonly date: CalendarDate;
  readonly amountCents: number;
  readonly currency: Currency;
  readonly destinationAccountId?: string | null;
  readonly destinationCardId?: string | null;
  readonly categoryId: string | null;
  readonly description: string;
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
}

export async function registrarIngreso(
  deps: MoniAppDeps,
  input: RegistrarIngresoInput
): Promise<Result<Transaction, DomainError[]>> {
  const errors: DomainError[] = [];

  if (input.destinationAccountId) {
    const acc = await deps.accounts.findById(input.destinationAccountId);
    if (!acc) {
      errors.push(
        createDomainError("NOT_FOUND", "Cuenta destino no encontrada.", "destinationAccountId")
      );
    } else if (acc.archived) {
      errors.push(
        createDomainError(
          "ACCOUNT_ARCHIVED",
          "La cuenta destino está archivada.",
          "destinationAccountId"
        )
      );
    }
  }

  const txValidated = validateTransactionInput({
    id: deps.ids.nextId("tx"),
    date: input.date,
    type: "INGRESO",
    amountCents: input.amountCents,
    currency: input.currency,
    destinationAccountId: input.destinationAccountId,
    destinationCardId: input.destinationCardId,
    categoryId: input.categoryId,
    description: input.description,
    origin: input.origin ?? "MANUAL",
    originalTranscript: input.originalTranscript,
    parserUsed: input.parserUsed,
    confidence: input.confidence,
  });

  if (!txValidated.ok) errors.push(...txValidated.error);
  if (errors.length > 0 || !txValidated.ok) return errList(errors);

  const saved = await deps.transactions.save(txValidated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: saved.origin === "VOZ" ? "TRANSACTION_VOICE_CREATED" : "TRANSACTION_CREATED",
    entityType: "Transaction",
    entityId: saved.id,
    payload: {
      type: saved.type,
      date: saved.date,
      amountCents: saved.amountCents,
      currency: saved.currency,
      description: saved.description,
      origin: saved.origin,
      originalTranscript: saved.originalTranscript,
    },
  });
  return ok(saved);
}

export interface RegistrarTransferenciaInput {
  readonly date: CalendarDate;
  readonly amountCents: number;
  readonly sourceAccountId: string;
  readonly destinationAccountId: string;
  readonly description?: string;
  readonly appliedExchangeRateScaled?: number | null;
  readonly receiptImage?: string | null;
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
}

export async function registrarTransferencia(
  deps: MoniAppDeps,
  input: RegistrarTransferenciaInput
): Promise<Result<Transaction, DomainError[]>> {
  const [src, dst, rates] = await Promise.all([
    deps.accounts.findById(input.sourceAccountId),
    deps.accounts.findById(input.destinationAccountId),
    deps.exchangeRates.list(),
  ]);

  const missing: DomainError[] = [];
  if (!src) missing.push(createDomainError("NOT_FOUND", "Cuenta origen no encontrada.", "sourceAccountId"));
  if (!dst) missing.push(createDomainError("NOT_FOUND", "Cuenta destino no encontrada.", "destinationAccountId"));
  if (missing.length > 0 || !src || !dst) return errList(missing);

  const txRes = buildTransferTransaction({
    id: deps.ids.nextId("tx"),
    date: input.date,
    amountCents: input.amountCents,
    sourceAccount: src,
    destinationAccount: dst,
    description: input.description,
    appliedExchangeRateScaled: input.appliedExchangeRateScaled,
    exchangeRates: rates,
    origin: input.origin ?? "MANUAL",
    originalTranscript: input.originalTranscript,
    parserUsed: input.parserUsed,
    confidence: input.confidence,
  });
  if (!txRes.ok) return txRes;

  const saved = await deps.transactions.save(txRes.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: saved.origin === "VOZ" ? "TRANSACTION_VOICE_CREATED" : "TRANSACTION_CREATED",
    entityType: "Transaction",
    entityId: saved.id,
    payload: {
      type: saved.type,
      date: saved.date,
      amountCents: saved.amountCents,
      currency: saved.currency,
      sourceAccountId: saved.sourceAccountId,
      destinationAccountId: saved.destinationAccountId,
      appliedExchangeRateScaled: saved.appliedExchangeRateScaled,
      originalTranscript: saved.originalTranscript,
    },
  });
  return ok(saved);
}

export interface RegistrarPagoTarjetaInput {
  readonly date: CalendarDate;
  readonly debtAmountCents: number;
  readonly debtCurrency: Currency;
  readonly sourceAccountId: string;
  readonly destinationCardId: string;
  readonly description?: string;
  readonly appliedExchangeRateScaled?: number | null;
  readonly sourceDebitedCentsOverride?: number | null;
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
}

export async function registrarPagoTarjeta(
  deps: MoniAppDeps,
  input: RegistrarPagoTarjetaInput
): Promise<Result<Transaction, DomainError[]>> {
  const [src, card, rates] = await Promise.all([
    deps.accounts.findById(input.sourceAccountId),
    deps.cards.findById(input.destinationCardId),
    deps.exchangeRates.list(),
  ]);

  const missing: DomainError[] = [];
  if (!src) missing.push(createDomainError("NOT_FOUND", "Cuenta origen no encontrada.", "sourceAccountId"));
  if (!card) missing.push(createDomainError("NOT_FOUND", "Tarjeta destino no encontrada.", "destinationCardId"));
  if (missing.length > 0 || !src || !card) return errList(missing);

  const txRes = buildCardPaymentTransaction({
    id: deps.ids.nextId("tx"),
    date: input.date,
    debtAmountCents: input.debtAmountCents,
    debtCurrency: input.debtCurrency,
    sourceAccount: src,
    destinationCard: card,
    description: input.description,
    appliedExchangeRateScaled: input.appliedExchangeRateScaled,
    sourceDebitedCentsOverride: input.sourceDebitedCentsOverride,
    exchangeRates: rates,
    origin: input.origin ?? "MANUAL",
    originalTranscript: input.originalTranscript,
    parserUsed: input.parserUsed,
    confidence: input.confidence,
  });
  if (!txRes.ok) return txRes;

  const saved = await deps.transactions.save(txRes.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: saved.origin === "VOZ" ? "TRANSACTION_VOICE_CREATED" : "TRANSACTION_CREATED",
    entityType: "Transaction",
    entityId: saved.id,
    payload: {
      type: saved.type,
      date: saved.date,
      debtAmountCents: saved.amountCents,
      debtCurrency: saved.currency,
      sourceAccountId: saved.sourceAccountId,
      destinationCardId: saved.destinationCardId,
      sourceDebitedCents: saved.sourceDebitedCents,
      appliedExchangeRateScaled: saved.appliedExchangeRateScaled,
      originalTranscript: saved.originalTranscript,
    },
  });
  return ok(saved);
}

export interface RegistrarAjusteInput {
  readonly date: CalendarDate;
  readonly amountCents: number;
  readonly currency: Currency;
  readonly accountId?: string | null;
  readonly cardId?: string | null;
  readonly adjustmentDirection: AdjustmentDirection;
  readonly countAdjustmentInReports?: boolean;
  readonly description: string;
}

export async function registrarAjuste(
  deps: MoniAppDeps,
  input: RegistrarAjusteInput
): Promise<Result<Transaction, DomainError[]>> {
  const validated = validateTransactionInput({
    id: deps.ids.nextId("tx"),
    date: input.date,
    type: "AJUSTE",
    amountCents: input.amountCents,
    currency: input.currency,
    sourceAccountId: input.accountId ?? null,
    sourceCardId: input.cardId ?? null,
    adjustmentDirection: input.adjustmentDirection,
    countAdjustmentInReports: input.countAdjustmentInReports ?? false,
    description: input.description,
    origin: "MANUAL",
  });
  if (!validated.ok) return validated;

  const saved = await deps.transactions.save(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "TRANSACTION_CREATED",
    entityType: "Transaction",
    entityId: saved.id,
    payload: {
      type: saved.type,
      date: saved.date,
      amountCents: saved.amountCents,
      currency: saved.currency,
      adjustmentDirection: saved.adjustmentDirection,
      description: saved.description,
    },
  });
  return ok(saved);
}

export async function anularMovimiento(
  deps: MoniAppDeps,
  transactionId: string,
  reason: string
): Promise<Result<Transaction, DomainError[]>> {
  const existing = await deps.transactions.findById(transactionId);
  if (!existing) {
    return errList([
      createDomainError("NOT_FOUND", `Movimiento "${transactionId}" no encontrado.`, "transactionId"),
    ]);
  }
  const voided = voidTransaction(existing, reason);
  if (!voided.ok) return voided;

  const updated = await deps.transactions.update(voided.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "TRANSACTION_VOIDED",
    entityType: "Transaction",
    entityId: updated.id,
    payload: {
      reason: updated.voidReason,
      amountCents: updated.amountCents,
      currency: updated.currency,
      description: updated.description,
    },
  });
  return ok(updated);
}

export async function corregirMovimiento(
  deps: MoniAppDeps,
  transactionId: string,
  patch: {
    readonly type?: Transaction["type"];
    readonly date?: CalendarDate;
    readonly amountCents?: number;
    readonly currency?: Currency;
    readonly sourceAccountId?: string | null;
    readonly sourceCardId?: string | null;
    readonly destinationAccountId?: string | null;
    readonly destinationCardId?: string | null;
    readonly categoryId?: string | null;
    readonly adjustmentDirection?: AdjustmentDirection | null;
    readonly description?: string;
    readonly receiptImage?: string | null;
    readonly reason: string;
  }
): Promise<Result<Transaction, DomainError[]>> {
  const existing = await deps.transactions.findById(transactionId);
  if (!existing) {
    return errList([
      createDomainError("NOT_FOUND", `Movimiento "${transactionId}" no encontrado.`, "transactionId"),
    ]);
  }
  if (existing.status === "ANULADO") {
    return errList([
      createDomainError("ALREADY_VOIDED", "No se puede corregir un movimiento anulado."),
    ]);
  }
  const trimmedReason = patch.reason.trim() || "Corrección manual";

  const nextType = patch.type ?? existing.type;
  const nextCurrency = patch.currency ?? existing.currency;
  const nextSrcAcc =
    patch.sourceAccountId !== undefined ? patch.sourceAccountId : existing.sourceAccountId;
  const nextSrcCard =
    patch.sourceCardId !== undefined ? patch.sourceCardId : existing.sourceCardId;
  const nextDstAcc =
    patch.destinationAccountId !== undefined
      ? patch.destinationAccountId
      : existing.destinationAccountId;
  const nextDstCard =
    patch.destinationCardId !== undefined ? patch.destinationCardId : existing.destinationCardId;
  const nextCat =
    nextType === "GASTO" || nextType === "INGRESO"
      ? patch.categoryId !== undefined
        ? patch.categoryId
        : existing.categoryId
      : null;

  const revalidated = validateTransactionInput({
    id: existing.id,
    date: patch.date ?? existing.date,
    type: nextType,
    amountCents: patch.amountCents ?? existing.amountCents,
    currency: nextCurrency,
    sourceAccountId: nextSrcAcc,
    sourceCardId: nextSrcCard,
    destinationAccountId: nextDstAcc,
    destinationCardId: nextDstCard,
    destinationAmountCents: existing.destinationAmountCents,
    destinationCurrency: existing.destinationCurrency,
    sourceDebitedCents: existing.sourceDebitedCents,
    sourceCurrency: existing.sourceCurrency,
    appliedExchangeRateScaled: existing.appliedExchangeRateScaled,
    categoryId: nextCat,
    description: patch.description ?? existing.description,
    receiptImage:
      patch.receiptImage !== undefined ? patch.receiptImage : existing.receiptImage ?? null,
    origin: existing.origin,
    originalTranscript: existing.originalTranscript,
    parserUsed: existing.parserUsed,
    confidence: existing.confidence,
    plannedMovementId: existing.plannedMovementId,
    adjustmentDirection:
      nextType === "AJUSTE"
        ? (patch.adjustmentDirection ?? existing.adjustmentDirection ?? "DECREASE")
        : null,
    countAdjustmentInReports: existing.countAdjustmentInReports,
  });
  if (!revalidated.ok) return revalidated;

  const updated = await deps.transactions.update(revalidated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "TRANSACTION_CORRECTED",
    entityType: "Transaction",
    entityId: updated.id,
    payload: {
      reason: trimmedReason,
      before: {
        type: existing.type,
        date: existing.date,
        amountCents: existing.amountCents,
        currency: existing.currency,
        categoryId: existing.categoryId,
        description: existing.description,
      },
      after: {
        type: updated.type,
        date: updated.date,
        amountCents: updated.amountCents,
        currency: updated.currency,
        categoryId: updated.categoryId,
        description: updated.description,
      },
    },
  });
  return ok(updated);
}

export async function listarMovimientos(
  deps: MoniAppDeps,
  filter?: TransactionFilter
): Promise<Transaction[]> {
  return deps.transactions.list(filter);
}

export async function exportarMovimientosCsv(
  deps: MoniAppDeps,
  filter?: TransactionFilter
): Promise<string> {
  const [transactions, accounts, cards, categories] = await Promise.all([
    deps.transactions.list(filter),
    deps.accounts.list({ includeArchived: true }),
    deps.cards.list({ includeArchived: true }),
    deps.categories.list(),
  ]);
  return exportTransactionsToCsv(transactions, { accounts, cards, categories });
}
