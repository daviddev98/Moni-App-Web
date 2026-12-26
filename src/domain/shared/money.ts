import { createDomainError, type DomainError } from "./errors";
import { errList, ok, type Result } from "./result";

export type Currency = "HNL" | "USD";

export const SUPPORTED_CURRENCIES: readonly Currency[] = ["HNL", "USD"] as const;

export interface Money {
  readonly amountCents: number;
  readonly currency: Currency;
}

export function isCurrency(value: string): value is Currency {
  return value === "HNL" || value === "USD";
}

export function createMoney(
  amountCents: number,
  currency: Currency
): Result<Money, DomainError[]> {
  if (!Number.isSafeInteger(amountCents)) {
    return errList([
      createDomainError(
        "INVALID_MONEY",
        "El monto en centavos debe ser un número entero seguro.",
        "amountCents"
      ),
    ]);
  }
  if (!isCurrency(currency)) {
    return errList([
      createDomainError("INVALID_MONEY", `Moneda no soportada: ${String(currency)}`, "currency"),
    ]);
  }
  return ok({ amountCents, currency });
}

export function createPositiveMoney(
  amountCents: number,
  currency: Currency
): Result<Money, DomainError[]> {
  const base = createMoney(amountCents, currency);
  if (!base.ok) return base;
  if (amountCents <= 0) {
    return errList([
      createDomainError(
        "NEGATIVE_OR_ZERO_AMOUNT",
        "El monto debe ser mayor que cero.",
        "amountCents"
      ),
    ]);
  }
  return base;
}

export function money(amountCents: number, currency: Currency): Money {
  const res = createMoney(amountCents, currency);
  if (!res.ok) {
    throw new Error(res.error[0]?.message ?? "Monto inválido");
  }
  return res.value;
}

export function zeroMoney(currency: Currency): Money {
  return { amountCents: 0, currency };
}

export function addMoney(a: Money, b: Money): Result<Money, DomainError[]> {
  if (a.currency !== b.currency) {
    return errList([
      createDomainError(
        "CURRENCY_MISMATCH",
        `No se pueden sumar montos de monedas distintas (${a.currency} y ${b.currency}) sin conversión.`
      ),
    ]);
  }
  const sum = BigInt(a.amountCents) + BigInt(b.amountCents);
  const num = Number(sum);
  if (!Number.isSafeInteger(num)) {
    return errList([
      createDomainError("INVALID_MONEY", "El resultado de la suma excede el límite entero seguro."),
    ]);
  }
  return ok({ amountCents: num, currency: a.currency });
}

export function subtractMoney(a: Money, b: Money): Result<Money, DomainError[]> {
  if (a.currency !== b.currency) {
    return errList([
      createDomainError(
        "CURRENCY_MISMATCH",
        `No se pueden restar montos de monedas distintas (${a.currency} y ${b.currency}) sin conversión.`
      ),
    ]);
  }
  const diff = BigInt(a.amountCents) - BigInt(b.amountCents);
  const num = Number(diff);
  if (!Number.isSafeInteger(num)) {
    return errList([
      createDomainError(
        "INVALID_MONEY",
        "El resultado de la resta excede el límite entero seguro."
      ),
    ]);
  }
  return ok({ amountCents: num, currency: a.currency });
}

export function negateMoney(a: Money): Money {
  return { amountCents: a.amountCents === 0 ? 0 : -a.amountCents, currency: a.currency };
}

export function sumMoney(items: readonly Money[], currency: Currency): Result<Money, DomainError[]> {
  let total = 0n;
  for (const item of items) {
    if (item.currency !== currency) {
      return errList([
        createDomainError(
          "CURRENCY_MISMATCH",
          `Todos los montos deben estar en ${currency}; se encontró ${item.currency}.`
        ),
      ]);
    }
    total += BigInt(item.amountCents);
  }
  const num = Number(total);
  if (!Number.isSafeInteger(num)) {
    return errList([
      createDomainError("INVALID_MONEY", "La suma total excede el límite entero seguro."),
    ]);
  }
  return ok({ amountCents: num, currency });
}

export function compareMoney(a: Money, b: Money): Result<-1 | 0 | 1, DomainError[]> {
  if (a.currency !== b.currency) {
    return errList([
      createDomainError(
        "CURRENCY_MISMATCH",
        `No se pueden comparar monedas distintas (${a.currency} y ${b.currency}).`
      ),
    ]);
  }
  if (a.amountCents < b.amountCents) return ok(-1);
  if (a.amountCents > b.amountCents) return ok(1);
  return ok(0);
}

/**
 * Exact half-up rounding on magnitude for BigInt division:
 * roundHalfUpBigInt(5n, 2n) === 3n
 * roundHalfUpBigInt(-5n, 2n) === -3n
 */
export function roundHalfUpBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error("El denominador debe ser mayor que cero.");
  }
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const rounded = (absNum * 2n + denominator) / (denominator * 2n);
  return negative ? -rounded : rounded;
}

/**
 * Parses a decimal string like "1,234.56", "0.1", "500", "-12.5" directly into integer cents
 * without using floating point math.
 */
export function decimalStringToCents(raw: string): Result<number, DomainError[]> {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (cleaned.length === 0) {
    return errList([createDomainError("INVALID_MONEY", "El monto no puede estar vacío.", "amount")]);
  }

  let sign = 1n;
  let unsigned = cleaned;
  if (unsigned.startsWith("-")) {
    sign = -1n;
    unsigned = unsigned.slice(1);
  } else if (unsigned.startsWith("+")) {
    unsigned = unsigned.slice(1);
  }

  // Validate thousands grouping if commas are present (e.g. 1,234.56)
  if (unsigned.includes(",")) {
    const [intWithCommas] = unsigned.split(".");
    if (!intWithCommas || !/^\d{1,3}(,\d{3})*$/.test(intWithCommas)) {
      return errList([
        createDomainError("INVALID_MONEY", `Formato de monto inválido: "${raw}".`, "amount"),
      ]);
    }
    unsigned = unsigned.replace(/,/g, "");
  }

  if (!/^\d+(\.\d+)?$/.test(unsigned)) {
    return errList([
      createDomainError("INVALID_MONEY", `Formato de monto inválido: "${raw}".`, "amount"),
    ]);
  }

  const [intPartStr = "0", fracPartStr = ""] = unsigned.split(".");
  if (fracPartStr.length > 2) {
    // Allow rounding half-up only if purely decimal digits, or reject >2 decimals?
    // For strict financial entry we round half-up if >2 decimals or parse exact up to 2?
    // Let's reject >2 decimals on user input to prevent ambiguity, OR support exact 2 decimals.
    return errList([
      createDomainError(
        "INVALID_MONEY",
        "El monto no puede tener más de 2 decimales.",
        "amount"
      ),
    ]);
  }

  const paddedFrac = fracPartStr.padEnd(2, "0");
  const centsBig = sign * (BigInt(intPartStr) * 100n + BigInt(paddedFrac));
  const centsNum = Number(centsBig);
  if (!Number.isSafeInteger(centsNum)) {
    return errList([
      createDomainError("INVALID_MONEY", "El monto excede el máximo soportado.", "amount"),
    ]);
  }
  return ok(centsNum);
}

/**
 * Parses money strings with optional currency symbols like "L 1,234.56", "L 1234.56", "$25",
 * "$ 25.00", "1,234.56", "USD 10.50", "HNL 500".
 */
export function parseMoneyInput(
  raw: string,
  fallbackCurrency: Currency = "HNL"
): Result<Money, DomainError[]> {
  let working = raw.trim();
  if (!working) {
    return errList([createDomainError("INVALID_MONEY", "El monto está vacío.", "amount")]);
  }

  let detectedCurrency: Currency = fallbackCurrency;
  let negativePrefix = false;

  if (working.startsWith("-")) {
    negativePrefix = true;
    working = working.slice(1).trim();
  }

  if (/^(?:L\.?|LPS\.?|HNL)\s*/i.test(working)) {
    detectedCurrency = "HNL";
    working = working.replace(/^(?:L\.?|LPS\.?|HNL)\s*/i, "");
  } else if (/^(?:\$|USD)\s*/i.test(working)) {
    detectedCurrency = "USD";
    working = working.replace(/^(?:\$|USD)\s*/i, "");
  } else if (/\s*(?:L\.?|LPS\.?|HNL)$/i.test(working)) {
    detectedCurrency = "HNL";
    working = working.replace(/\s*(?:L\.?|LPS\.?|HNL)$/i, "");
  } else if (/\s*(?:\$|USD)$/i.test(working)) {
    detectedCurrency = "USD";
    working = working.replace(/\s*(?:\$|USD)$/i, "");
  }

  const centsRes = decimalStringToCents(negativePrefix ? `-${working}` : working);
  if (!centsRes.ok) return centsRes;

  return createMoney(centsRes.value, detectedCurrency);
}

export function parsePositiveMoneyInput(
  raw: string,
  fallbackCurrency: Currency = "HNL"
): Result<Money, DomainError[]> {
  const parsed = parseMoneyInput(raw, fallbackCurrency);
  if (!parsed.ok) return parsed;
  if (parsed.value.amountCents <= 0) {
    return errList([
      createDomainError(
        "NEGATIVE_OR_ZERO_AMOUNT",
        "El monto del movimiento debe ser mayor que cero.",
        "amount"
      ),
    ]);
  }
  return parsed;
}

export function formatCentsPlain(amountCents: number): string {
  const negative = amountCents < 0;
  const absBig = BigInt(amountCents) < 0n ? -BigInt(amountCents) : BigInt(amountCents);
  const intPart = (absBig / 100n).toString();
  const fracPart = (absBig % 100n).toString().padStart(2, "0");
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${withCommas}.${fracPart}`;
}

export function formatCents(
  amountCents: number,
  currency: Currency,
  options?: { showSign?: boolean }
): string {
  const symbol = currency === "HNL" ? "L" : "$";
  const negative = amountCents < 0;
  const positive = amountCents > 0;
  const absCents = negative ? -amountCents : amountCents;
  const plain = formatCentsPlain(absCents);
  const sign = negative ? "-" : options?.showSign && positive ? "+" : "";
  return `${sign}${symbol} ${plain}`;
}

export function formatMoney(m: Money, options?: { showSign?: boolean }): string {
  return formatCents(m.amountCents, m.currency, options);
}

export function centsToEditableDecimal(amountCents: number): string {
  const negative = amountCents < 0;
  const absBig = BigInt(amountCents) < 0n ? -BigInt(amountCents) : BigInt(amountCents);
  const intPart = (absBig / 100n).toString();
  const fracPart = (absBig % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${intPart}.${fracPart}`;
}
