import { isValidCalendarDate, type CalendarDate } from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { errList, ok, type Result } from "../shared/result";
import {
  deduplicateAliases,
  isCardNetwork,
  isCardStyle,
  type CardNetwork,
  type CardStyle,
} from "./account";

export const MAX_CARD_DESCRIPTION_LENGTH = 280;
export const MAX_REMINDER_DAY_BEFORE = 30;
export const DEFAULT_REMINDER_DAYS_BEFORE: readonly number[] = [5, 3, 1] as const;

export interface CreditCard {
  readonly id: string;
  readonly name: string;
  readonly bank: string;
  readonly description: string | null;
  readonly initialDebtHnlCents: number;
  readonly initialDebtUsdCents: number;
  readonly initialBalanceDate: CalendarDate;
  readonly statementDay: number | null;
  readonly paymentDueDay: number | null;
  readonly remindersEnabled: boolean;
  readonly reminderDaysBefore: readonly number[] | null; // null => usar global
  readonly reminderForStatement: boolean;
  readonly reminderForPayment: boolean;
  readonly creditLimitHnlCents: number | null;
  readonly creditLimitUsdCents: number | null;
  readonly color?: string;
  readonly cardStyle?: CardStyle;
  readonly cardNetwork?: CardNetwork | null;
  readonly bankLogo?: string | null;
  readonly archived: boolean;
  readonly aliases: readonly string[];
}

export interface CreateCreditCardInput {
  readonly id: string;
  readonly name: string;
  readonly bank: string;
  readonly description?: string | null;
  readonly initialDebtHnlCents: number;
  readonly initialDebtUsdCents: number;
  readonly initialBalanceDate: CalendarDate;
  readonly statementDay?: number | null;
  readonly paymentDueDay?: number | null;
  readonly remindersEnabled?: boolean;
  readonly reminderDaysBefore?: readonly number[] | null;
  readonly reminderForStatement?: boolean;
  readonly reminderForPayment?: boolean;
  readonly creditLimitHnlCents?: number | null;
  readonly creditLimitUsdCents?: number | null;
  readonly color?: string;
  readonly cardStyle?: CardStyle;
  readonly cardNetwork?: CardNetwork | null;
  readonly bankLogo?: string | null;
  readonly archived?: boolean;
  readonly aliases?: readonly string[];
}

export interface CardReminderSettingsInput {
  readonly remindersEnabled: boolean;
  readonly reminderDaysBefore: readonly number[] | null;
  readonly reminderForStatement: boolean;
  readonly reminderForPayment: boolean;
}

export function validateDayOfMonth(
  day: number | null | undefined,
  field: "statementDay" | "paymentDueDay",
  label: string
): DomainError | null {
  if (day === null || day === undefined) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return createDomainError(
      "INVALID_DAY_OF_MONTH",
      `${label} debe ser un entero entre 1 y 31.`,
      field
    );
  }
  return null;
}

export function validateReminderDaysBefore(
  days: readonly number[] | null | undefined,
  field = "reminderDaysBefore"
): DomainError[] {
  if (days === null || days === undefined) return [];
  const errors: DomainError[] = [];
  const seen = new Set<number>();

  for (const d of days) {
    if (!Number.isInteger(d) || d < 0 || d > MAX_REMINDER_DAY_BEFORE) {
      errors.push(
        createDomainError(
          "INVALID_REMINDER_DAYS",
          `Cada día de anticipación debe ser un entero entre 0 y ${MAX_REMINDER_DAY_BEFORE} (recibido: ${String(d)}).`,
          field
        )
      );
      continue;
    }
    if (seen.has(d)) {
      errors.push(
        createDomainError(
          "INVALID_REMINDER_DAYS",
          `Los días de anticipación no pueden repetirse (duplicado: ${d}).`,
          field
        )
      );
    }
    seen.add(d);
  }

  return errors;
}

export function validateCardDescription(description: string | null | undefined): DomainError | null {
  if (description === null || description === undefined) return null;
  const trimmed = description.trim();
  if (trimmed.length > MAX_CARD_DESCRIPTION_LENGTH) {
    return createDomainError(
      "DESCRIPTION_TOO_LONG",
      `La descripción de la tarjeta no puede superar ${MAX_CARD_DESCRIPTION_LENGTH} caracteres.`,
      "description"
    );
  }
  return null;
}

export function validateCardReminderSettings(
  input: CardReminderSettingsInput
): Result<CardReminderSettingsInput, DomainError[]> {
  const errors = validateReminderDaysBefore(input.reminderDaysBefore);
  if (errors.length > 0) return errList(errors);
  return ok({
    remindersEnabled: input.remindersEnabled,
    reminderDaysBefore:
      input.reminderDaysBefore === null
        ? null
        : [...input.reminderDaysBefore].sort((a, b) => b - a),
    reminderForStatement: input.reminderForStatement,
    reminderForPayment: input.reminderForPayment,
  });
}

export function validateCreditCardInput(
  input: CreateCreditCardInput
): Result<CreditCard, DomainError[]> {
  const errors: DomainError[] = [];
  const name = input.name.trim();
  const bank = input.bank.trim();

  if (!name) {
    errors.push(
      createDomainError("INVALID_CREDIT_CARD", "El nombre de la tarjeta es obligatorio.", "name")
    );
  }
  if (!bank) {
    errors.push(
      createDomainError("INVALID_CREDIT_CARD", "El banco emisor es obligatorio.", "bank")
    );
  }

  const descErr = validateCardDescription(input.description);
  if (descErr) errors.push(descErr);

  if (!Number.isSafeInteger(input.initialDebtHnlCents)) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "La deuda inicial en HNL debe ser un entero en centavos.",
        "initialDebtHnlCents"
      )
    );
  }
  if (!Number.isSafeInteger(input.initialDebtUsdCents)) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "La deuda inicial en USD debe ser un entero en centavos.",
        "initialDebtUsdCents"
      )
    );
  }

  if (!isValidCalendarDate(input.initialBalanceDate)) {
    errors.push(
      createDomainError(
        "INVALID_DATE",
        `Fecha de saldo inicial inválida: "${input.initialBalanceDate}".`,
        "initialBalanceDate"
      )
    );
  }

  const stmtErr = validateDayOfMonth(input.statementDay, "statementDay", "El día de corte");
  if (stmtErr) errors.push(stmtErr);

  const dueErr = validateDayOfMonth(
    input.paymentDueDay,
    "paymentDueDay",
    "El día límite de pago"
  );
  if (dueErr) errors.push(dueErr);

  errors.push(...validateReminderDaysBefore(input.reminderDaysBefore));

  if (
    input.creditLimitHnlCents !== undefined &&
    input.creditLimitHnlCents !== null &&
    (!Number.isSafeInteger(input.creditLimitHnlCents) || input.creditLimitHnlCents < 0)
  ) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El límite de crédito en HNL debe ser un entero mayor o igual a cero.",
        "creditLimitHnlCents"
      )
    );
  }

  if (
    input.creditLimitUsdCents !== undefined &&
    input.creditLimitUsdCents !== null &&
    (!Number.isSafeInteger(input.creditLimitUsdCents) || input.creditLimitUsdCents < 0)
  ) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El límite de crédito en USD debe ser un entero mayor o igual a cero.",
        "creditLimitUsdCents"
      )
    );
  }

  if (errors.length > 0) return errList(errors);

  const trimmedDesc = input.description?.trim() ?? "";

  return ok({
    id: input.id,
    name,
    bank,
    description: trimmedDesc.length > 0 ? trimmedDesc : null,
    initialDebtHnlCents: input.initialDebtHnlCents,
    initialDebtUsdCents: input.initialDebtUsdCents,
    initialBalanceDate: input.initialBalanceDate,
    statementDay: input.statementDay ?? null,
    paymentDueDay: input.paymentDueDay ?? null,
    remindersEnabled: input.remindersEnabled ?? true,
    reminderDaysBefore:
      input.reminderDaysBefore === undefined || input.reminderDaysBefore === null
        ? null
        : [...input.reminderDaysBefore].sort((a, b) => b - a),
    reminderForStatement: input.reminderForStatement ?? false,
    reminderForPayment: input.reminderForPayment ?? true,
    creditLimitHnlCents: input.creditLimitHnlCents ?? null,
    creditLimitUsdCents: input.creditLimitUsdCents ?? null,
    color: input.color?.trim() || "#dc2626",
    cardStyle: isCardStyle(input.cardStyle) ? input.cardStyle : "GLASS_DARK",
    cardNetwork: isCardNetwork(input.cardNetwork) ? input.cardNetwork : null,
    bankLogo: input.bankLogo?.trim() ? input.bankLogo.trim() : null,
    archived: input.archived ?? false,
    aliases: deduplicateAliases(input.aliases),
  });
}
