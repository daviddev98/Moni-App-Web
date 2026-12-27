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
  const isNegative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fracFormatted = frac.toString().padStart(2, "0");
  const symbol = currency === "HNL" ? "L." : "$";
  const sign = isNegative ? "-" : options?.showSign && cents > 0 ? "+" : "";
  return `${sign}${symbol}${wholeFormatted}.${fracFormatted}`;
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
