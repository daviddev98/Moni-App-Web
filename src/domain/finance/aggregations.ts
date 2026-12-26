import {
  eachDayInRange,
  eachMonthInRange,
  formatDateShortHN,
  formatMonthYearES,
  isBetweenInclusive,
  type CalendarDate,
} from "../shared/dates";
import type { DomainError } from "../shared/errors";
import {
  convertUsdToHnlCents,
  getEffectiveExchangeRate,
  type ExchangeRateRecord,
} from "../shared/exchange-rate";
import { errList, ok, type Result } from "../shared/result";
import { calculateAllCardBalances } from "./balance-calculator";
import type { Category } from "./category";
import type { CreditCard } from "./credit-card";
import type { DatePeriod } from "./period";
import {
  countsAsExpense,
  countsAsIncome,
  isInternalMovement,
  type Transaction,
} from "./transaction";

export interface PeriodTotals {
  readonly totalIncomeHnlCents: number;
  readonly totalExpenseHnlCents: number;
  readonly netCashFlowHnlCents: number;
  readonly totalCardPaymentsHnlCents: number;
  readonly totalTransfersHnlCents: number;
  readonly internalMovementsCount: number;
}

export interface TimeSeriesPoint {
  readonly key: string; // YYYY-MM-DD or YYYY-MM
  readonly label: string;
  readonly incomeHnlCents: number;
  readonly expenseHnlCents: number;
  readonly netHnlCents: number;
}

export interface CategoryExpenseSlice {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly color: string;
  readonly icon: string;
  readonly totalHnlCents: number;
  readonly percentageTenths: number; // integer tenths of a percent, sums to 1000 (= 100.0%)
  readonly percentage: number; // e.g. 34.5
  readonly count: number;
}

export interface CardDebtEvolutionPoint {
  readonly key: string; // YYYY-MM-DD or YYYY-MM
  readonly label: string;
  readonly totalDebtHnlCents: number;
  readonly debtByCardHnlCents: Readonly<Record<string, number>>;
}

export interface PeriodAggregations {
  readonly period: DatePeriod;
  readonly totals: PeriodTotals;
  readonly incomeVsExpenseSeries: readonly TimeSeriesPoint[];
  readonly expensesByCategory: readonly CategoryExpenseSlice[];
  readonly cardDebtEvolution: readonly CardDebtEvolutionPoint[];
}

function transactionToHnlCents(
  tx: Transaction,
  rates: readonly ExchangeRateRecord[],
  fallbackRateScaled?: number
): Result<number, DomainError[]> {
  if (tx.currency === "HNL") {
    return ok(tx.amountCents);
  }
  let rateScaled = tx.appliedExchangeRateScaled ?? null;
  if (rateScaled === null) {
    const rateRes = getEffectiveExchangeRate(rates, tx.date);
    if (rateRes.ok) {
      rateScaled = rateRes.value.rateScaled;
    } else if (fallbackRateScaled !== undefined) {
      rateScaled = fallbackRateScaled;
    } else {
      return errList(rateRes.error);
    }
  }
  return convertUsdToHnlCents(tx.amountCents, rateScaled);
}

/**
 * Largest Remainder (Hamilton) method to distribute integer tenths of a percent (total = 1000 = 100.0%)
 * without floating-point drift.
 */
function distributePercentageTenths(amounts: readonly bigint[]): number[] {
  const total = amounts.reduce((acc, a) => acc + a, 0n);
  if (total === 0n) return amounts.map(() => 0);

  const exact = amounts.map((a, index) => {
    const scaled = a * 1000n;
    const floor = Number(scaled / total);
    const remainder = scaled % total;
    return { index, floor, remainder };
  });

  let sumFloor = exact.reduce((acc, item) => acc + item.floor, 0);
  const remaining = 1000 - sumFloor;

  const sortedByRem = [...exact].sort((a, b) => {
    if (b.remainder > a.remainder) return 1;
    if (b.remainder < a.remainder) return -1;
    return a.index - b.index;
  });

  const result = exact.map((e) => e.floor);
  for (let i = 0; i < remaining; i++) {
    const target = sortedByRem[i];
    if (target) {
      result[target.index] = (result[target.index] ?? 0) + 1;
      sumFloor += 1;
    }
  }
  void sumFloor;
  return result;
}

export function aggregatePeriod(
  period: DatePeriod,
  transactions: readonly Transaction[],
  categories: readonly Category[],
  cards: readonly CreditCard[],
  rates: readonly ExchangeRateRecord[],
  fallbackRateScaled?: number
): Result<PeriodAggregations, DomainError[]> {
  const periodTxs = transactions.filter(
    (tx) => tx.status === "ACTIVO" && isBetweenInclusive(tx.date, period.from, period.to)
  );

  // Build time buckets (zero-filled!)
  const bucketMap = new Map<
    string,
    { label: string; income: bigint; expense: bigint; bucketEndDate: CalendarDate }
  >();

  if (period.granularity === "DAY") {
    for (const day of eachDayInRange(period.from, period.to)) {
      bucketMap.set(day, {
        label: formatDateShortHN(day),
        income: 0n,
        expense: 0n,
        bucketEndDate: day,
      });
    }
  } else {
    const months = eachMonthInRange(period.from, period.to);
    for (const m of months) {
      // Bucket end date is min(end of month, period.to)
      const monthLastDay = `${m.key}-${String(
        new Date(Date.UTC(m.year, m.month, 0)).getUTCDate()
      ).padStart(2, "0")}`;
      const bucketEndDate = monthLastDay > period.to ? period.to : monthLastDay;
      bucketMap.set(m.key, {
        label: formatMonthYearES(m.year, m.month).slice(0, 3) + " " + String(m.year).slice(-2),
        income: 0n,
        expense: 0n,
        bucketEndDate,
      });
    }
  }

  let totalIncome = 0n;
  let totalExpense = 0n;
  let totalCardPayments = 0n;
  let totalTransfers = 0n;
  let internalCount = 0;

  const expenseByCategoryMap = new Map<string, { total: bigint; count: number }>();

  for (const tx of periodTxs) {
    const hnlRes = transactionToHnlCents(tx, rates, fallbackRateScaled);
    if (!hnlRes.ok) return errList(hnlRes.error);
    const amountHnl = BigInt(hnlRes.value);
    const bucketKey = period.granularity === "DAY" ? tx.date : tx.date.slice(0, 7);
    const bucket = bucketMap.get(bucketKey);

    if (countsAsIncome(tx)) {
      totalIncome += amountHnl;
      if (bucket) bucket.income += amountHnl;
    } else if (countsAsExpense(tx)) {
      totalExpense += amountHnl;
      if (bucket) bucket.expense += amountHnl;
      const catKey = tx.categoryId ?? "sin-categoria";
      const existing = expenseByCategoryMap.get(catKey) ?? { total: 0n, count: 0 };
      existing.total += amountHnl;
      existing.count += 1;
      expenseByCategoryMap.set(catKey, existing);
    } else if (isInternalMovement(tx)) {
      internalCount += 1;
      if (tx.type === "PAGO_TARJETA") {
        totalCardPayments += amountHnl;
      } else {
        totalTransfers += amountHnl;
      }
    }
  }

  const incomeVsExpenseSeries: TimeSeriesPoint[] = [];
  for (const [key, b] of bucketMap.entries()) {
    incomeVsExpenseSeries.push({
      key,
      label: b.label,
      incomeHnlCents: Number(b.income),
      expenseHnlCents: Number(b.expense),
      netHnlCents: Number(b.income - b.expense),
    });
  }

  // Expenses by category sorted descending
  const categoryLookup = new Map(categories.map((c) => [c.id, c]));
  const rawCatEntries = Array.from(expenseByCategoryMap.entries()).sort((a, b) => {
    if (b[1].total > a[1].total) return 1;
    if (b[1].total < a[1].total) return -1;
    return a[0].localeCompare(b[0]);
  });

  const tenths = distributePercentageTenths(rawCatEntries.map(([, v]) => v.total));

  const expensesByCategory: CategoryExpenseSlice[] = rawCatEntries.map(([catId, data], idx) => {
    const cat = categoryLookup.get(catId);
    const pctTenths = tenths[idx] ?? 0;
    return {
      categoryId: catId,
      categoryName: cat?.name ?? "Sin categoría",
      color: cat?.color ?? "#64748b",
      icon: cat?.icon ?? "Tag",
      totalHnlCents: Number(data.total),
      percentageTenths: pctTenths,
      percentage: pctTenths / 10,
      count: data.count,
    };
  });

  // Card debt evolution per bucket (active cards only)
  const activeCards = cards.filter((c) => !c.archived);
  const cardDebtEvolution: CardDebtEvolutionPoint[] = [];

  for (const [key, b] of bucketMap.entries()) {
    const rateRes = getEffectiveExchangeRate(rates, b.bucketEndDate);
    const rateScaled = rateRes.ok ? rateRes.value.rateScaled : fallbackRateScaled;
    if (rateScaled === undefined) {
      return errList(rateRes.ok ? [] : rateRes.error);
    }

    const balances = calculateAllCardBalances(activeCards, transactions, b.bucketEndDate);
    const debtByCardHnlCents: Record<string, number> = {};
    let totalHnlPart = 0n;
    let totalUsdPart = 0n;

    for (const card of activeCards) {
      const bal = balances.get(card.id) ?? {
        cardId: card.id,
        debtHnlCents: card.initialDebtHnlCents,
        debtUsdCents: card.initialDebtUsdCents,
      };
      const usdInHnlRes = convertUsdToHnlCents(bal.debtUsdCents, rateScaled);
      if (!usdInHnlRes.ok) return errList(usdInHnlRes.error);
      debtByCardHnlCents[card.id] = Number(BigInt(bal.debtHnlCents) + BigInt(usdInHnlRes.value));
      totalHnlPart += BigInt(bal.debtHnlCents);
      totalUsdPart += BigInt(bal.debtUsdCents);
    }

    const totalUsdInHnlRes = convertUsdToHnlCents(Number(totalUsdPart), rateScaled);
    if (!totalUsdInHnlRes.ok) return errList(totalUsdInHnlRes.error);

    cardDebtEvolution.push({
      key,
      label: b.label,
      totalDebtHnlCents: Number(totalHnlPart + BigInt(totalUsdInHnlRes.value)),
      debtByCardHnlCents,
    });
  }

  return ok({
    period,
    totals: {
      totalIncomeHnlCents: Number(totalIncome),
      totalExpenseHnlCents: Number(totalExpense),
      netCashFlowHnlCents: Number(totalIncome - totalExpense),
      totalCardPaymentsHnlCents: Number(totalCardPayments),
      totalTransfersHnlCents: Number(totalTransfers),
      internalMovementsCount: internalCount,
    },
    incomeVsExpenseSeries,
    expensesByCategory,
    cardDebtEvolution,
  });
}
