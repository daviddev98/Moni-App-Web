import type { CalendarDate } from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import {
  convertMoney,
  getEffectiveExchangeRate,
  type ExchangeRateRecord,
} from "../shared/exchange-rate";
import type { Currency } from "../shared/money";
import { errList, type Result } from "../shared/result";
import type { Account } from "./account";
import type { CreditCard } from "./credit-card";
import {
  validateTransactionInput,
  type Transaction,
  type TransactionOrigin,
} from "./transaction";

export interface BuildTransferInput {
  readonly id: string;
  readonly date: CalendarDate;
  readonly amountCents: number; // Amount debited from sourceAccount in sourceAccount.currency
  readonly sourceAccount: Account;
  readonly destinationAccount: Account;
  readonly description?: string;
  readonly appliedExchangeRateScaled?: number | null;
  readonly exchangeRates?: readonly ExchangeRateRecord[];
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
  readonly plannedMovementId?: string | null;
}

export function buildTransferTransaction(
  input: BuildTransferInput
): Result<Transaction, DomainError[]> {
  const errors: DomainError[] = [];

  if (input.sourceAccount.archived) {
    errors.push(
      createDomainError(
        "ACCOUNT_ARCHIVED",
        `La cuenta origen "${input.sourceAccount.name}" está archivada.`,
        "sourceAccountId"
      )
    );
  }
  if (input.destinationAccount.archived) {
    errors.push(
      createDomainError(
        "ACCOUNT_ARCHIVED",
        `La cuenta destino "${input.destinationAccount.name}" está archivada.`,
        "destinationAccountId"
      )
    );
  }
  if (input.sourceAccount.id === input.destinationAccount.id) {
    errors.push(
      createDomainError(
        "SAME_SOURCE_AND_DESTINATION",
        "La cuenta origen y la cuenta destino no pueden ser la misma.",
        "destinationAccountId"
      )
    );
  }

  let appliedRateScaled: number | null = input.appliedExchangeRateScaled ?? null;
  let destinationAmountCents = input.amountCents;

  if (input.sourceAccount.currency !== input.destinationAccount.currency) {
    if (appliedRateScaled === null && input.exchangeRates) {
      const rateRes = getEffectiveExchangeRate(input.exchangeRates, input.date);
      if (rateRes.ok) {
        appliedRateScaled = rateRes.value.rateScaled;
      }
    }
    if (appliedRateScaled === null) {
      errors.push(
        createDomainError(
          "EXCHANGE_RATE_REQUIRED",
          `Transferencia entre monedas distintas (${input.sourceAccount.currency} → ${input.destinationAccount.currency}) requiere tasa de cambio.`,
          "appliedExchangeRateScaled"
        )
      );
    } else if (Number.isSafeInteger(input.amountCents) && input.amountCents > 0) {
      const conv = convertMoney(
        { amountCents: input.amountCents, currency: input.sourceAccount.currency },
        input.destinationAccount.currency,
        appliedRateScaled
      );
      if (!conv.ok) {
        errors.push(...conv.error);
      } else {
        destinationAmountCents = conv.value.amountCents;
      }
    }
  }

  if (errors.length > 0) return errList(errors);

  return validateTransactionInput({
    id: input.id,
    date: input.date,
    type: "TRANSFERENCIA",
    amountCents: input.amountCents,
    currency: input.sourceAccount.currency,
    sourceAccountId: input.sourceAccount.id,
    destinationAccountId: input.destinationAccount.id,
    sourceDebitedCents: input.amountCents,
    sourceCurrency: input.sourceAccount.currency,
    destinationAmountCents,
    destinationCurrency: input.destinationAccount.currency,
    appliedExchangeRateScaled: appliedRateScaled,
    description:
      input.description?.trim() ||
      `Transferencia de ${input.sourceAccount.name} a ${input.destinationAccount.name}`,
    origin: input.origin,
    originalTranscript: input.originalTranscript,
    parserUsed: input.parserUsed,
    confidence: input.confidence,
    plannedMovementId: input.plannedMovementId,
  });
}

export interface BuildCardPaymentInput {
  readonly id: string;
  readonly date: CalendarDate;
  readonly debtAmountCents: number; // Amount paid toward card debt in debtCurrency
  readonly debtCurrency: Currency;
  readonly sourceAccount: Account;
  readonly destinationCard: CreditCard;
  readonly description?: string;
  readonly appliedExchangeRateScaled?: number | null;
  readonly sourceDebitedCentsOverride?: number | null;
  readonly exchangeRates?: readonly ExchangeRateRecord[];
  readonly origin?: TransactionOrigin;
  readonly originalTranscript?: string | null;
  readonly parserUsed?: string | null;
  readonly confidence?: number | null;
  readonly plannedMovementId?: string | null;
}

export function buildCardPaymentTransaction(
  input: BuildCardPaymentInput
): Result<Transaction, DomainError[]> {
  const errors: DomainError[] = [];

  if (input.sourceAccount.archived) {
    errors.push(
      createDomainError(
        "ACCOUNT_ARCHIVED",
        `La cuenta origen "${input.sourceAccount.name}" está archivada.`,
        "sourceAccountId"
      )
    );
  }
  if (input.destinationCard.archived) {
    errors.push(
      createDomainError(
        "INVALID_CREDIT_CARD",
        `La tarjeta destino "${input.destinationCard.name}" está archivada.`,
        "destinationCardId"
      )
    );
  }

  let appliedRateScaled: number | null = input.appliedExchangeRateScaled ?? null;
  let sourceDebitedCents = input.debtAmountCents;

  if (input.sourceAccount.currency !== input.debtCurrency) {
    if (appliedRateScaled === null && input.exchangeRates) {
      const rateRes = getEffectiveExchangeRate(input.exchangeRates, input.date);
      if (rateRes.ok) {
        appliedRateScaled = rateRes.value.rateScaled;
      }
    }

    if (appliedRateScaled === null) {
      errors.push(
        createDomainError(
          "EXCHANGE_RATE_REQUIRED",
          `Pagar deuda en ${input.debtCurrency} desde una cuenta en ${input.sourceAccount.currency} requiere tasa de cambio.`,
          "appliedExchangeRateScaled"
        )
      );
    } else if (
      input.sourceDebitedCentsOverride !== undefined &&
      input.sourceDebitedCentsOverride !== null
    ) {
      if (!Number.isSafeInteger(input.sourceDebitedCentsOverride) || input.sourceDebitedCentsOverride <= 0) {
        errors.push(
          createDomainError(
            "NEGATIVE_OR_ZERO_AMOUNT",
            "El monto debitado de la cuenta origen debe ser mayor que cero.",
            "sourceDebitedCents"
          )
        );
      } else {
        sourceDebitedCents = input.sourceDebitedCentsOverride;
      }
    } else if (Number.isSafeInteger(input.debtAmountCents) && input.debtAmountCents > 0) {
      const conv = convertMoney(
        { amountCents: input.debtAmountCents, currency: input.debtCurrency },
        input.sourceAccount.currency,
        appliedRateScaled
      );
      if (!conv.ok) {
        errors.push(...conv.error);
      } else {
        sourceDebitedCents = conv.value.amountCents;
      }
    }
  }

  if (errors.length > 0) return errList(errors);

  return validateTransactionInput({
    id: input.id,
    date: input.date,
    type: "PAGO_TARJETA",
    amountCents: input.debtAmountCents,
    currency: input.debtCurrency,
    sourceAccountId: input.sourceAccount.id,
    destinationCardId: input.destinationCard.id,
    sourceDebitedCents,
    sourceCurrency: input.sourceAccount.currency,
    destinationAmountCents: input.debtAmountCents,
    destinationCurrency: input.debtCurrency,
    appliedExchangeRateScaled: appliedRateScaled,
    description:
      input.description?.trim() ||
      `Pago tarjeta ${input.destinationCard.name} (${input.debtCurrency})`,
    origin: input.origin,
    originalTranscript: input.originalTranscript,
    parserUsed: input.parserUsed,
    confidence: input.confidence,
    plannedMovementId: input.plannedMovementId,
  });
}
