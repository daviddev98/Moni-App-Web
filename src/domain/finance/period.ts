import {
  addDays,
  compareDates,
  daysBetween,
  endOfMonth,
  formatDateHN,
  formatMonthYearES,
  isValidCalendarDate,
  parseCalendarDate,
  shiftMonth,
  startOfMonth,
  toCalendarDate,
  type CalendarDate,
} from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { errList, ok, type Result } from "../shared/result";

export type PeriodMode = "MONTH" | "RANGE";

export type PeriodShortcut =
  | "LAST_7_DAYS"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "THIS_QUARTER"
  | "THIS_YEAR";

export const DEFAULT_MAX_RANGE_DAYS = 366 * 5; // 5 years configurable

export interface DatePeriod {
  readonly mode: PeriodMode;
  readonly from: CalendarDate;
  readonly to: CalendarDate;
  readonly label: string;
  readonly year?: number;
  readonly month?: number;
  readonly totalDays: number;
  readonly granularity: "DAY" | "MONTH";
}

export function createMonthPeriod(year: number, month: number): Result<DatePeriod, DomainError[]> {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return errList([
      createDomainError("INVALID_DATE", `Año inválido: ${String(year)}`, "year"),
    ]);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return errList([
      createDomainError("INVALID_DATE", `Mes inválido: ${String(month)}`, "month"),
    ]);
  }
  const from = startOfMonth(year, month);
  const to = endOfMonth(year, month);
  const totalDays = daysBetween(from, to) + 1;
  return ok({
    mode: "MONTH",
    from,
    to,
    year,
    month,
    label: formatMonthYearES(year, month),
    totalDays,
    granularity: totalDays <= 62 ? "DAY" : "MONTH",
  });
}

export function getMonthPeriodForDate(date: CalendarDate): Result<DatePeriod, DomainError[]> {
  const parsed = parseCalendarDate(date);
  if (!parsed.ok) return parsed;
  return createMonthPeriod(parsed.value.year, parsed.value.month);
}

export function previousMonthPeriod(period: { year: number; month: number }): DatePeriod {
  const prev = shiftMonth(period.year, period.month, -1);
  const res = createMonthPeriod(prev.year, prev.month);
  if (!res.ok) throw new Error("Mes anterior inválido");
  return res.value;
}

export function nextMonthPeriod(period: { year: number; month: number }): DatePeriod {
  const next = shiftMonth(period.year, period.month, 1);
  const res = createMonthPeriod(next.year, next.month);
  if (!res.ok) throw new Error("Mes siguiente inválido");
  return res.value;
}

export function createCustomRangePeriod(
  from: CalendarDate,
  to: CalendarDate,
  maxRangeDays: number = DEFAULT_MAX_RANGE_DAYS
): Result<DatePeriod, DomainError[]> {
  const errors: DomainError[] = [];
  if (!isValidCalendarDate(from)) {
    errors.push(
      createDomainError("INVALID_DATE", `Fecha "desde" inválida: "${from}".`, "from")
    );
  }
  if (!isValidCalendarDate(to)) {
    errors.push(
      createDomainError("INVALID_DATE", `Fecha "hasta" inválida: "${to}".`, "to")
    );
  }
  if (errors.length > 0) return errList(errors);

  if (compareDates(from, to) > 0) {
    return errList([
      createDomainError(
        "INVALID_DATE_RANGE",
        'La fecha "desde" no puede ser mayor que la fecha "hasta".',
        "from"
      ),
    ]);
  }

  const totalDays = daysBetween(from, to) + 1;
  if (totalDays > maxRangeDays) {
    return errList([
      createDomainError(
        "DATE_RANGE_TOO_LARGE",
        `El rango seleccionado (${totalDays} días) supera el máximo permitido (${maxRangeDays} días).`,
        "to"
      ),
    ]);
  }

  return ok({
    mode: "RANGE",
    from,
    to,
    label: `${formatDateHN(from)} – ${formatDateHN(to)}`,
    totalDays,
    granularity: totalDays <= 62 ? "DAY" : "MONTH",
  });
}

export function createShortcutPeriod(
  shortcut: PeriodShortcut,
  today: CalendarDate
): Result<DatePeriod, DomainError[]> {
  const parsed = parseCalendarDate(today);
  if (!parsed.ok) return parsed;
  const { year, month } = parsed.value;

  switch (shortcut) {
    case "LAST_7_DAYS": {
      const from = addDays(today, -6);
      const res = createCustomRangePeriod(from, today);
      if (!res.ok) return res;
      return ok({ ...res.value, label: "Últimos 7 días" });
    }
    case "THIS_MONTH": {
      return createMonthPeriod(year, month);
    }
    case "LAST_MONTH": {
      const prev = shiftMonth(year, month, -1);
      return createMonthPeriod(prev.year, prev.month);
    }
    case "THIS_QUARTER": {
      const quarterStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
      const quarterEndMonth = quarterStartMonth + 2;
      const from = startOfMonth(year, quarterStartMonth);
      const to = endOfMonth(year, quarterEndMonth);
      const res = createCustomRangePeriod(from, to);
      if (!res.ok) return res;
      return ok({ ...res.value, label: `Trimestre ${Math.floor((month - 1) / 3) + 1} ${year}` });
    }
    case "THIS_YEAR": {
      const from = toCalendarDate(year, 1, 1);
      const to = toCalendarDate(year, 12, 31);
      const res = createCustomRangePeriod(from, to);
      if (!res.ok) return res;
      return ok({ ...res.value, label: `Año ${year}` });
    }
  }
}
