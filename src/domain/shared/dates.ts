import { createDomainError, type DomainError } from "./errors";
import { errList, ok, type Result } from "./result";

/**
 * Calendar date in ISO format YYYY-MM-DD (no time component, timezone-independent).
 */
export type CalendarDate = string;

export const HONDURAS_TIMEZONE = "America/Tegucigalpa";

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export const MONTHS_SHORT_ES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

export const MONTHS_LONG_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export interface DateParts {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return isLeapYear(year) ? 29 : 28;
    default:
      throw new Error(`Mes inválido: ${month}`);
  }
}

export function parseCalendarDate(date: string): Result<DateParts, DomainError[]> {
  const match = DATE_REGEX.exec(date);
  if (!match) {
    return errList([
      createDomainError(
        "INVALID_DATE",
        `Fecha inválida "${date}". Se espera formato YYYY-MM-DD.`,
        "date"
      ),
    ]);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12) {
    return errList([
      createDomainError("INVALID_DATE", `Mes inválido en fecha "${date}".`, "date"),
    ]);
  }
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    return errList([
      createDomainError("INVALID_DATE", `Día inválido en fecha "${date}".`, "date"),
    ]);
  }
  return ok({ year, month, day });
}

export function isValidCalendarDate(date: string): boolean {
  return parseCalendarDate(date).ok;
}

export function toCalendarDate(year: number, month: number, day: number): CalendarDate {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  const formatted = `${y}-${m}-${d}`;
  if (!isValidCalendarDate(formatted)) {
    throw new Error(`Fecha calendario inválida: ${formatted}`);
  }
  return formatted;
}

export function toClampedCalendarDate(year: number, month: number, day: number): CalendarDate {
  const maxDay = daysInMonth(year, month);
  const clampedDay = Math.max(1, Math.min(day, maxDay));
  return toCalendarDate(year, month, clampedDay);
}

export function toEpochDay(date: CalendarDate): number {
  const parsed = parseCalendarDate(date);
  if (!parsed.ok) {
    throw new Error(parsed.error[0]?.message ?? "Fecha inválida");
  }
  const { year, month, day } = parsed.value;
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function fromEpochDay(epochDay: number): CalendarDate {
  const dt = new Date(epochDay * MS_PER_DAY);
  return toCalendarDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function compareDates(a: CalendarDate, b: CalendarDate): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function isBefore(a: CalendarDate, b: CalendarDate): boolean {
  return a < b;
}

export function isAfter(a: CalendarDate, b: CalendarDate): boolean {
  return a > b;
}

export function isOnOrBefore(a: CalendarDate, b: CalendarDate): boolean {
  return a <= b;
}

export function isOnOrAfter(a: CalendarDate, b: CalendarDate): boolean {
  return a >= b;
}

export function isBetweenInclusive(
  date: CalendarDate,
  from: CalendarDate,
  to: CalendarDate
): boolean {
  return date >= from && date <= to;
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  return fromEpochDay(toEpochDay(date) + days);
}

export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  return toEpochDay(to) - toEpochDay(from);
}

export function shiftMonth(
  year: number,
  month: number,
  deltaMonths: number
): { year: number; month: number } {
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return { year: newYear, month: newMonth };
}

export function addMonthsClamped(date: CalendarDate, months: number): CalendarDate {
  const parsed = parseCalendarDate(date);
  if (!parsed.ok) {
    throw new Error(parsed.error[0]?.message ?? "Fecha inválida");
  }
  const shifted = shiftMonth(parsed.value.year, parsed.value.month, months);
  return toClampedCalendarDate(shifted.year, shifted.month, parsed.value.day);
}

/**
 * 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
 */
export function getDayOfWeek(date: CalendarDate): number {
  const parsed = parseCalendarDate(date);
  if (!parsed.ok) {
    throw new Error(parsed.error[0]?.message ?? "Fecha inválida");
  }
  return new Date(Date.UTC(parsed.value.year, parsed.value.month - 1, parsed.value.day)).getUTCDay();
}

export function startOfMonth(year: number, month: number): CalendarDate {
  return toCalendarDate(year, month, 1);
}

export function endOfMonth(year: number, month: number): CalendarDate {
  return toCalendarDate(year, month, daysInMonth(year, month));
}

export function eachDayInRange(from: CalendarDate, to: CalendarDate): CalendarDate[] {
  const start = toEpochDay(from);
  const end = toEpochDay(to);
  if (end < start) return [];
  const days: CalendarDate[] = [];
  for (let d = start; d <= end; d++) {
    days.push(fromEpochDay(d));
  }
  return days;
}

export interface MonthBucket {
  readonly year: number;
  readonly month: number;
  readonly key: string; // YYYY-MM
}

export function eachMonthInRange(from: CalendarDate, to: CalendarDate): MonthBucket[] {
  const pFrom = parseCalendarDate(from);
  const pTo = parseCalendarDate(to);
  if (!pFrom.ok || !pTo.ok || from > to) return [];

  const buckets: MonthBucket[] = [];
  let y = pFrom.value.year;
  let m = pFrom.value.month;
  while (y < pTo.value.year || (y === pTo.value.year && m <= pTo.value.month)) {
    buckets.push({
      year: y,
      month: m,
      key: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`,
    });
    const next = shiftMonth(y, m, 1);
    y = next.year;
    m = next.month;
  }
  return buckets;
}

export function formatDateHN(date: CalendarDate): string {
  const parsed = parseCalendarDate(date);
  if (!parsed.ok) return date;
  const d = String(parsed.value.day).padStart(2, "0");
  const m = String(parsed.value.month).padStart(2, "0");
  return `${d}/${m}/${parsed.value.year}`;
}

export function formatDateShortHN(date: CalendarDate): string {
  const parsed = parseCalendarDate(date);
  if (!parsed.ok) return date;
  const d = String(parsed.value.day).padStart(2, "0");
  const mAbbr = MONTHS_SHORT_ES[parsed.value.month - 1] ?? "";
  return `${d}-${mAbbr}`;
}

export function formatMonthYearES(year: number, month: number): string {
  const name = MONTHS_LONG_ES[month - 1] ?? "";
  return `${name} ${year}`;
}

export function formatDateInHonduras(instant: Date): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: HONDURAS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "01");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "01");
  return toCalendarDate(year, month, day);
}
