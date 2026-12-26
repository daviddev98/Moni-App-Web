import { compareDates, isValidCalendarDate, type CalendarDate } from "./dates";
import { createDomainError, type DomainError } from "./errors";
import {
  roundHalfUpBigInt,
  type Currency,
  type Money,
} from "./money";
import { errList, ok, type Result } from "./result";

export const EXCHANGE_RATE_SCALE = 10_000;
const EXCHANGE_RATE_SCALE_BIG = 10_000n;

export interface ExchangeRateRecord {
  readonly id: string;
  readonly rateScaled: number; // e.g., 24.7500 -> 247500
  readonly effectiveDate: CalendarDate;
  readonly source: string;
  readonly createdAt?: string;
}

/**
 * Parses a decimal string like "24.75" or "24.7500" into an integer scaled by 10,000.
 * Never uses floating-point arithmetic.
 */
export function parseExchangeRateToScaled(raw: string): Result<number, DomainError[]> {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,4})?$/.test(cleaned)) {
    return errList([
      createDomainError(
        "INVALID_EXCHANGE_RATE",
        `Tasa de cambio inválida: "${raw}". Usa hasta 4 decimales (ej. 24.7500).`,
        "rate"
      ),
    ]);
  }
  const [intStr = "0", fracStr = ""] = cleaned.split(".");
  const paddedFrac = fracStr.padEnd(4, "0");
  const scaledBig = BigInt(intStr) * EXCHANGE_RATE_SCALE_BIG + BigInt(paddedFrac);
  const scaledNum = Number(scaledBig);
  if (!Number.isSafeInteger(scaledNum) || scaledNum <= 0) {
    return errList([
      createDomainError(
        "INVALID_EXCHANGE_RATE",
        "La tasa de cambio debe ser mayor que cero.",
        "rate"
      ),
    ]);
  }
  return ok(scaledNum);
}

export function validateRateScaled(rateScaled: number): Result<number, DomainError[]> {
  if (!Number.isSafeInteger(rateScaled) || rateScaled <= 0) {
    return errList([
      createDomainError(
        "INVALID_EXCHANGE_RATE",
        "La tasa de cambio escalada debe ser un entero positivo.",
        "rateScaled"
      ),
    ]);
  }
  return ok(rateScaled);
}

export function formatExchangeRate(rateScaled: number, decimals: 2 | 4 = 4): string {
  const scaledBig = BigInt(rateScaled);
  const intPart = scaledBig / EXCHANGE_RATE_SCALE_BIG;
  const fracPart = (scaledBig % EXCHANGE_RATE_SCALE_BIG).toString().padStart(4, "0");
  if (decimals === 2) {
    const rounded2 = roundHalfUpBigInt(scaledBig, 100n);
    const i2 = rounded2 / 100n;
    const f2 = (rounded2 % 100n).toString().padStart(2, "0");
    return `${i2.toString()}.${f2}`;
  }
  return `${intPart.toString()}.${fracPart}`;
}

export function createExchangeRateRecord(input: {
  id: string;
  rateScaled: number;
  effectiveDate: CalendarDate;
  source?: string;
  createdAt?: string;
}): Result<ExchangeRateRecord, DomainError[]> {
  const errors: DomainError[] = [];
  if (!Number.isSafeInteger(input.rateScaled) || input.rateScaled <= 0) {
    errors.push(
      createDomainError(
        "INVALID_EXCHANGE_RATE",
        "La tasa de cambio debe ser mayor que cero.",
        "rateScaled"
      )
    );
  }
  if (!isValidCalendarDate(input.effectiveDate)) {
    errors.push(
      createDomainError(
        "INVALID_DATE",
        `Fecha de vigencia inválida: "${input.effectiveDate}".`,
        "effectiveDate"
      )
    );
  }
  if (errors.length > 0) return errList(errors);
  return ok({
    id: input.id,
    rateScaled: input.rateScaled,
    effectiveDate: input.effectiveDate,
    source: input.source?.trim() || "MANUAL",
    createdAt: input.createdAt,
  });
}

/**
 * Returns the latest exchange rate whose effectiveDate <= targetDate.
 * If multiple rates share the same effectiveDate, the last one (by createdAt or array order) wins.
 */
export function getEffectiveExchangeRate(
  rates: readonly ExchangeRateRecord[],
  targetDate: CalendarDate
): Result<ExchangeRateRecord, DomainError[]> {
  if (!isValidCalendarDate(targetDate)) {
    return errList([
      createDomainError("INVALID_DATE", `Fecha inválida para buscar tasa: "${targetDate}".`),
    ]);
  }

  let best: ExchangeRateRecord | undefined;
  for (const rate of rates) {
    if (compareDates(rate.effectiveDate, targetDate) <= 0) {
      if (!best) {
        best = rate;
      } else {
        const cmp = compareDates(rate.effectiveDate, best.effectiveDate);
        if (cmp > 0) {
          best = rate;
        } else if (cmp === 0) {
          if (rate.createdAt && best.createdAt) {
            if (rate.createdAt >= best.createdAt) {
              best = rate;
            }
          } else {
            best = rate;
          }
        }
      }
    }
  }

  if (!best) {
    return errList([
      createDomainError(
        "EXCHANGE_RATE_REQUIRED",
        `No hay tasa de cambio vigente disponible para la fecha ${targetDate}; se requiere tasa.`
      ),
    ]);
  }

  return ok(best);
}

/**
 * Converts USD cents to HNL cents using integer half-up rounding:
 * hnlCents = roundHalfUp(usdCents * rateScaled / 10000)
 */
export function convertUsdToHnlCents(
  usdCents: number,
  rateScaled: number
): Result<number, DomainError[]> {
  if (!Number.isSafeInteger(usdCents)) {
    return errList([
      createDomainError("INVALID_MONEY", "El monto en centavos USD debe ser entero."),
    ]);
  }
  const rateCheck = validateRateScaled(rateScaled);
  if (!rateCheck.ok) return rateCheck;

  if (usdCents === 0) return ok(0);

  const converted = roundHalfUpBigInt(BigInt(usdCents) * BigInt(rateScaled), EXCHANGE_RATE_SCALE_BIG);
  const num = Number(converted);
  if (!Number.isSafeInteger(num)) {
    return errList([
      createDomainError("INVALID_MONEY", "La conversión USD→HNL excede el límite entero seguro."),
    ]);
  }
  return ok(num);
}

/**
 * Converts HNL cents to USD cents using integer half-up rounding:
 * usdCents = roundHalfUp(hnlCents * 10000 / rateScaled)
 */
export function convertHnlToUsdCents(
  hnlCents: number,
  rateScaled: number
): Result<number, DomainError[]> {
  if (!Number.isSafeInteger(hnlCents)) {
    return errList([
      createDomainError("INVALID_MONEY", "El monto en centavos HNL debe ser entero."),
    ]);
  }
  const rateCheck = validateRateScaled(rateScaled);
  if (!rateCheck.ok) return rateCheck;

  if (hnlCents === 0) return ok(0);

  const converted = roundHalfUpBigInt(BigInt(hnlCents) * EXCHANGE_RATE_SCALE_BIG, BigInt(rateScaled));
  const num = Number(converted);
  if (!Number.isSafeInteger(num)) {
    return errList([
      createDomainError("INVALID_MONEY", "La conversión HNL→USD excede el límite entero seguro."),
    ]);
  }
  return ok(num);
}

export function convertMoney(
  amount: Money,
  targetCurrency: Currency,
  rateScaled?: number | null
): Result<Money, DomainError[]> {
  if (amount.currency === targetCurrency) {
    return ok(amount);
  }
  if (rateScaled === undefined || rateScaled === null) {
    return errList([
      createDomainError(
        "EXCHANGE_RATE_REQUIRED",
        `Se requiere tasa de cambio para convertir de ${amount.currency} a ${targetCurrency}.`
      ),
    ]);
  }
  const converted =
    amount.currency === "USD" && targetCurrency === "HNL"
      ? convertUsdToHnlCents(amount.amountCents, rateScaled)
      : convertHnlToUsdCents(amount.amountCents, rateScaled);

  if (!converted.ok) return converted;
  return ok({ amountCents: converted.value, currency: targetCurrency });
}
