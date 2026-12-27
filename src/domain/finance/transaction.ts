import { isValidCalendarDate, type CalendarDate } from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { isCurrency, type Currency } from "../shared/money";
import { errList, ok, type Result } from "../shared/result";

export type TransactionType =
  | "GASTO"
  | "INGRESO"
  | "TRANSFERENCIA"
  | "PAGO_TARJETA"
  | "AJUSTE"
  | "RETIRO_EFECTIVO";

export const TRANSACTION_TYPES: readonly TransactionType[] = [
  "GASTO",
  "INGRESO",
  "TRANSFERENCIA",
  "PAGO_TARJETA",
  "AJUSTE",
  "RETIRO_EFECTIVO",
] as const;

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  GASTO: "Gasto",
  INGRESO: "Ingreso",
  TRANSFERENCIA: "Transferencia",
  PAGO_TARJETA: "Pago de tarjeta",
  AJUSTE: "Ajuste",
  RETIRO_EFECTIVO: "Retiro de efectivo",
};

export type TransactionOrigin = "MANUAL" | "VOZ" | "PROYECTADO_CONFIRMADO";
export type TransactionStatus = "ACTIVO" | "ANULADO";
export type AdjustmentDirection = "INCREASE" | "DECREASE";

export interface Transaction {
  readonly id: string;
  readonly date: CalendarDate;
  readonly type: TransactionType;
  readonly amountCents: number; // Always > 0 in original currency
  readonly currency: Currency;
  readonly sourceAccountId: string | null;
  readonly sourceCardId: string | null;
  readonly destinationAccountId: string | null;
  readonly destinationCardId: string | null;
  /**
   * When a transfer or card payment involves currency conversion (e.g., paying USD card debt
   * from an HNL account), amountCents/currency represent the primary transaction amount
   * (for PAGO_TARJETA: debt amount paid in card currency; for TRANSFERENCIA: amount leaving source),
   * and counterAmountCents/counterCurrency/appliedExchangeRateScaled record the other side.
   * Specifically:
   * - For PAGO_TARJETA: amountCents/currency = debt paid on card;
   *   if source account has different currency, sourceDebitedCents & sourceCurrency & appliedExchangeRateScaled record debit!
   * - For TRANSFERENCIA: amountCents/currency = amount debited from source;
   *   if destination account has different currency, destinationAmountCents & destinationCurrency & appliedExchangeRateScaled record credit!
   */
  readonly destinationAmountCents: number | null;
  readonly destinationCurrency: Currency | null;
  readonly sourceDebitedCents: number | null;
  readonly sourceCurrency: Currency | null;
  readonly appliedExchangeRateScaled: number | null;
  readonly categoryId: string | null;
  readonly description: string;
  readonly origin: TransactionOrigin;
  readonly originalTranscript: string | null;
  readonly parserUsed: string | null;
  readonly confidence: number | null;
  readonly status: TransactionStatus;
  readonly voidReason: string | null;
  readonly plannedMovementId: string | null;
  readonly adjustmentDirection: AdjustmentDirection | null;
  readonly countAdjustmentInReports: boolean;
  readonly receiptImage?: string | null;
}

export interface CreateTransactionInput {
  readonly id: string;
  readonly date: CalendarDate;
  readonly type: TransactionType;
  readonly amountCents: number;
  readonly currency: Currency;
  readonly sourceAccountId?: string | null;
  readonly sourceCardId?: string | null;
  readonly destinationAccountId?: string | null;
  readonly destinationCardId?: string | null;
  readonly destinationAmountCents?: number | null;
  readonly destinationCurrency?: Currency | null;
  readonly sourceDebitedCents?: number | null;
  readonly sourceCurrency?: Currency | null;
  readonly appliedExchangeRateScaled?: number | null;
  readonly categoryId?: string | null;
  readonly description: string;
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
  readonly plannedMovementId?: string | null;
  readonly adjustmentDirection?: AdjustmentDirection | null;
  readonly countAdjustmentInReports?: boolean;
  readonly receiptImage?: string | null;
}

export function validateTransactionInput(
  input: CreateTransactionInput
): Result<Transaction, DomainError[]> {
  const errors: DomainError[] = [];

  if (!isValidCalendarDate(input.date)) {
    errors.push(
      createDomainError("INVALID_DATE", `Fecha de movimiento inválida: "${input.date}".`, "date")
    );
  }

  if (!TRANSACTION_TYPES.includes(input.type)) {
    errors.push(
      createDomainError(
        "INVALID_TRANSACTION",
        `Tipo de movimiento inválido: ${String(input.type)}`,
        "type"
      )
    );
  }

  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    errors.push(
      createDomainError(
        "NEGATIVE_OR_ZERO_AMOUNT",
        "El monto del movimiento debe ser un entero mayor que cero.",
        "amountCents"
      )
    );
  }

  if (!isCurrency(input.currency)) {
    errors.push(
      createDomainError("INVALID_MONEY", `Moneda inválida: ${String(input.currency)}`, "currency")
    );
  }

  const description = input.description.trim();
  if (!description) {
    errors.push(
      createDomainError(
        "INVALID_TRANSACTION",
        "La descripción del movimiento es obligatoria.",
        "description"
      )
    );
  }

  const srcAcc = input.sourceAccountId ?? null;
  const srcCard = input.sourceCardId ?? null;
  const dstAcc = input.destinationAccountId ?? null;
  const dstCard = input.destinationCardId ?? null;
  const categoryId = input.categoryId ?? null;

  switch (input.type) {
    case "GASTO": {
      if (!srcAcc && !srcCard) {
        errors.push(
          createDomainError(
            "MISSING_SOURCE",
            "Un gasto debe indicar la cuenta líquida o tarjeta con la que se pagó.",
            "sourceAccountId"
          )
        );
      }
      if (srcAcc && srcCard) {
        errors.push(
          createDomainError(
            "INVALID_TRANSACTION",
            "Un gasto no puede tener cuenta origen y tarjeta origen a la vez.",
            "sourceCardId"
          )
        );
      }
      if (!categoryId) {
        errors.push(
          createDomainError(
            "MISSING_CATEGORY",
            "Un gasto debe tener una categoría asignada.",
            "categoryId"
          )
        );
      }
      break;
    }

    case "INGRESO": {
      if (!dstAcc && !dstCard) {
        errors.push(
          createDomainError(
            "MISSING_DESTINATION",
            "Un ingreso debe indicar la cuenta destino (o tarjeta abonada).",
            "destinationAccountId"
          )
        );
      }
      if (dstAcc && dstCard) {
        errors.push(
          createDomainError(
            "INVALID_TRANSACTION",
            "Un ingreso no puede tener cuenta destino y tarjeta destino a la vez.",
            "destinationCardId"
          )
        );
      }
      if (!categoryId) {
        errors.push(
          createDomainError(
            "MISSING_CATEGORY",
            "Un ingreso debe tener una categoría asignada.",
            "categoryId"
          )
        );
      }
      break;
    }

    case "TRANSFERENCIA": {
      if (!srcAcc) {
        errors.push(
          createDomainError(
            "MISSING_SOURCE",
            "Una transferencia requiere una cuenta origen.",
            "sourceAccountId"
          )
        );
      }
      if (!dstAcc) {
        errors.push(
          createDomainError(
            "MISSING_DESTINATION",
            "Una transferencia requiere una cuenta destino.",
            "destinationAccountId"
          )
        );
      }
      if (srcAcc && dstAcc && srcAcc === dstAcc) {
        errors.push(
          createDomainError(
            "SAME_SOURCE_AND_DESTINATION",
            "La cuenta origen y la cuenta destino no pueden ser la misma.",
            "destinationAccountId"
          )
        );
      }
      break;
    }

    case "PAGO_TARJETA": {
      if (!srcAcc) {
        errors.push(
          createDomainError(
            "MISSING_SOURCE",
            "Un pago de tarjeta requiere la cuenta líquida origen.",
            "sourceAccountId"
          )
        );
      }
      if (!dstCard) {
        errors.push(
          createDomainError(
            "MISSING_DESTINATION",
            "Un pago de tarjeta requiere la tarjeta destino.",
            "destinationCardId"
          )
        );
      }
      break;
    }

    case "RETIRO_EFECTIVO": {
      if (!srcAcc && !srcCard) {
        errors.push(
          createDomainError(
            "MISSING_SOURCE",
            "Un retiro de efectivo requiere una cuenta o tarjeta origen.",
            "sourceAccountId"
          )
        );
      }
      if (!dstAcc) {
        errors.push(
          createDomainError(
            "MISSING_DESTINATION",
            "Un retiro de efectivo requiere la cuenta de efectivo destino.",
            "destinationAccountId"
          )
        );
      }
      if (srcAcc && dstAcc && srcAcc === dstAcc) {
        errors.push(
          createDomainError(
            "SAME_SOURCE_AND_DESTINATION",
            "La cuenta origen y la cuenta de efectivo destino no pueden ser la misma.",
            "destinationAccountId"
          )
        );
      }
      break;
    }

    case "AJUSTE": {
      const targetCount = [srcAcc, srcCard, dstAcc, dstCard].filter(Boolean).length;
      if (targetCount !== 1) {
        errors.push(
          createDomainError(
            "INVALID_TRANSACTION",
            "Un ajuste debe apuntar exactamente a una cuenta o tarjeta.",
            "sourceAccountId"
          )
        );
      }
      if (!input.adjustmentDirection) {
        errors.push(
          createDomainError(
            "INVALID_TRANSACTION",
            "Un ajuste debe indicar dirección (INCREASE o DECREASE).",
            "adjustmentDirection"
          )
        );
      }
      break;
    }
  }

  if (
    input.appliedExchangeRateScaled !== undefined &&
    input.appliedExchangeRateScaled !== null &&
    (!Number.isSafeInteger(input.appliedExchangeRateScaled) || input.appliedExchangeRateScaled <= 0)
  ) {
    errors.push(
      createDomainError(
        "INVALID_EXCHANGE_RATE",
        "La tasa de cambio aplicada debe ser un entero positivo.",
        "appliedExchangeRateScaled"
      )
    );
  }

  if (errors.length > 0) return errList(errors);

  return ok({
    id: input.id,
    date: input.date,
    type: input.type,
    amountCents: input.amountCents,
    currency: input.currency,
    sourceAccountId: srcAcc,
    sourceCardId: srcCard,
    destinationAccountId: dstAcc,
    destinationCardId: dstCard,
    destinationAmountCents: input.destinationAmountCents ?? null,
    destinationCurrency: input.destinationCurrency ?? null,
    sourceDebitedCents: input.sourceDebitedCents ?? null,
    sourceCurrency: input.sourceCurrency ?? null,
    appliedExchangeRateScaled: input.appliedExchangeRateScaled ?? null,
    categoryId,
    description,
    origin: input.origin ?? "MANUAL",
    originalTranscript: input.originalTranscript ?? null,
    parserUsed: input.parserUsed ?? null,
    confidence: input.confidence ?? null,
    status: "ACTIVO",
    voidReason: null,
    plannedMovementId: input.plannedMovementId ?? null,
    adjustmentDirection: input.adjustmentDirection ?? null,
    countAdjustmentInReports: input.countAdjustmentInReports ?? false,
    receiptImage: input.receiptImage ?? null,
  });
}

export function voidTransaction(
  tx: Transaction,
  reason: string
): Result<Transaction, DomainError[]> {
  const errors: DomainError[] = [];
  if (tx.status === "ANULADO") {
    errors.push(
      createDomainError("ALREADY_VOIDED", "El movimiento ya se encuentra anulado.", "status")
    );
  }
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    errors.push(
      createDomainError(
        "VOID_REASON_REQUIRED",
        "Debes indicar un motivo para anular el movimiento.",
        "voidReason"
      )
    );
  }
  if (errors.length > 0) return errList(errors);
  return ok({
    ...tx,
    status: "ANULADO",
    voidReason: trimmedReason,
  });
}

export function countsAsIncome(tx: Transaction): boolean {
  if (tx.status !== "ACTIVO") return false;
  if (tx.type === "INGRESO") return true;
  if (tx.type === "AJUSTE" && tx.countAdjustmentInReports && tx.adjustmentDirection === "INCREASE") {
    return true;
  }
  return false;
}

export function countsAsExpense(tx: Transaction): boolean {
  if (tx.status !== "ACTIVO") return false;
  if (tx.type === "GASTO") return true;
  if (tx.type === "AJUSTE" && tx.countAdjustmentInReports && tx.adjustmentDirection === "DECREASE") {
    return true;
  }
  return false;
}

export function isInternalMovement(tx: Transaction): boolean {
  if (tx.status !== "ACTIVO") return false;
  return (
    tx.type === "TRANSFERENCIA" ||
    tx.type === "PAGO_TARJETA" ||
    tx.type === "RETIRO_EFECTIVO"
  );
}
