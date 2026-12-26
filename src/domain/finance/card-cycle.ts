import {
  compareDates,
  parseCalendarDate,
  shiftMonth,
  toClampedCalendarDate,
  type CalendarDate,
} from "../shared/dates";

export interface CardCycleDates {
  readonly nextStatementDate: CalendarDate | null;
  readonly nextPaymentDueDate: CalendarDate | null;
  readonly paymentDueDateForNextStatement: CalendarDate | null;
  readonly lastPastPaymentDueDate: CalendarDate | null;
}

/**
 * Computes the next occurrence (including referenceDate itself) of a day-of-month (1–31),
 * clamping to the last day of shorter months (e.g., 31 in April -> 30, Feb -> 28/29).
 */
export function getNextOccurrenceOfDay(
  dayOfMonth: number,
  referenceDate: CalendarDate
): CalendarDate {
  const parsed = parseCalendarDate(referenceDate);
  if (!parsed.ok) {
    throw new Error(parsed.error[0]?.message ?? "Fecha de referencia inválida");
  }
  const { year, month } = parsed.value;
  const candidateThisMonth = toClampedCalendarDate(year, month, dayOfMonth);
  if (compareDates(candidateThisMonth, referenceDate) >= 0) {
    return candidateThisMonth;
  }
  const nextMonth = shiftMonth(year, month, 1);
  return toClampedCalendarDate(nextMonth.year, nextMonth.month, dayOfMonth);
}

/**
 * Computes the most recent strictly past occurrence (< referenceDate) of a day-of-month (1–31).
 */
export function getLastPastOccurrenceOfDay(
  dayOfMonth: number,
  referenceDate: CalendarDate
): CalendarDate {
  const parsed = parseCalendarDate(referenceDate);
  if (!parsed.ok) {
    throw new Error(parsed.error[0]?.message ?? "Fecha de referencia inválida");
  }
  const { year, month } = parsed.value;
  const candidateThisMonth = toClampedCalendarDate(year, month, dayOfMonth);
  if (compareDates(candidateThisMonth, referenceDate) < 0) {
    return candidateThisMonth;
  }
  const prevMonth = shiftMonth(year, month, -1);
  return toClampedCalendarDate(prevMonth.year, prevMonth.month, dayOfMonth);
}

export function getNextStatementDate(
  statementDay: number | null | undefined,
  referenceDate: CalendarDate
): CalendarDate | null {
  if (statementDay === null || statementDay === undefined) return null;
  return getNextOccurrenceOfDay(statementDay, referenceDate);
}

export function getNextPaymentDueDate(
  paymentDueDay: number | null | undefined,
  referenceDate: CalendarDate
): CalendarDate | null {
  if (paymentDueDay === null || paymentDueDay === undefined) return null;
  return getNextOccurrenceOfDay(paymentDueDay, referenceDate);
}

/**
 * Returns the first payment due date strictly after a given statement date.
 * If paymentDueDay <= statementDay (or if clamping produces a date <= statementDate),
 * the payment due date falls in the following month (handling year rollover and short months).
 */
export function getPaymentDueDateForStatement(
  statementDate: CalendarDate,
  statementDay: number,
  paymentDueDay: number
): CalendarDate {
  const parsed = parseCalendarDate(statementDate);
  if (!parsed.ok) {
    throw new Error(parsed.error[0]?.message ?? "Fecha de corte inválida");
  }
  const { year, month } = parsed.value;

  if (paymentDueDay <= statementDay) {
    const next = shiftMonth(year, month, 1);
    return toClampedCalendarDate(next.year, next.month, paymentDueDay);
  }

  const sameMonthCandidate = toClampedCalendarDate(year, month, paymentDueDay);
  if (compareDates(sameMonthCandidate, statementDate) > 0) {
    return sameMonthCandidate;
  }

  const next = shiftMonth(year, month, 1);
  return toClampedCalendarDate(next.year, next.month, paymentDueDay);
}

export function computeCardCycleDates(
  statementDay: number | null | undefined,
  paymentDueDay: number | null | undefined,
  referenceDate: CalendarDate
): CardCycleDates {
  const nextStatementDate = getNextStatementDate(statementDay, referenceDate);
  const nextPaymentDueDate = getNextPaymentDueDate(paymentDueDay, referenceDate);
  const lastPastPaymentDueDate =
    paymentDueDay !== null && paymentDueDay !== undefined
      ? getLastPastOccurrenceOfDay(paymentDueDay, referenceDate)
      : null;

  const paymentDueDateForNextStatement =
    nextStatementDate !== null &&
    statementDay !== null &&
    statementDay !== undefined &&
    paymentDueDay !== null &&
    paymentDueDay !== undefined
      ? getPaymentDueDateForStatement(nextStatementDate, statementDay, paymentDueDay)
      : null;

  return {
    nextStatementDate,
    nextPaymentDueDate,
    paymentDueDateForNextStatement,
    lastPastPaymentDueDate,
  };
}
