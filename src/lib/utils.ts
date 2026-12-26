import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  formatDateHN,
  formatDateShortHN,
  type CalendarDate,
} from "@/domain/shared/dates";
import { formatExchangeRate } from "@/domain/shared/exchange-rate";
import {
  centsToEditableDecimal,
  formatCents,
  type Currency,
} from "@/domain/shared/money";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fmtMoney(
  cents: number,
  currency: Currency = "HNL",
  options?: { showSign?: boolean }
): string {
  return formatCents(cents, currency, options);
}

export function fmtDate(date: CalendarDate | null | undefined): string {
  if (!date) return "—";
  return formatDateHN(date);
}

export function fmtDateShort(date: CalendarDate | null | undefined): string {
  if (!date) return "—";
  return formatDateShortHN(date);
}

export function fmtRate(rateScaled: number, decimals: 2 | 4 = 4): string {
  return formatExchangeRate(rateScaled, decimals);
}

export function toDecimalString(cents: number): string {
  return centsToEditableDecimal(cents);
}
