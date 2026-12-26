import { aggregatePeriod, type PeriodAggregations } from "@/domain/finance/aggregations";
import { calculateAllCardBalances } from "@/domain/finance/balance-calculator";
import {
  evaluateAllCardReminders,
  type CardsReminderSummary,
} from "@/domain/finance/card-reminders";
import {
  consolidateFinances,
  type FinancialConsolidation,
} from "@/domain/finance/consolidation";
import {
  createCustomRangePeriod,
  createMonthPeriod,
  createShortcutPeriod,
  getMonthPeriodForDate,
  type DatePeriod,
  type PeriodShortcut,
} from "@/domain/finance/period";
import { buildPositionSheet, type PositionSheet } from "@/domain/finance/position-sheet";
import {
  calculateCashFlowProjection,
  type CashFlowProjection,
  type PlannedMovement,
} from "@/domain/finance/projection";
import { addDays, endOfMonth, parseCalendarDate, type CalendarDate } from "@/domain/shared/dates";
import type { DomainError } from "@/domain/shared/errors";
import { errList, ok, type Result } from "@/domain/shared/result";
import type { AppSettings, MoniAppDeps } from "../ports/repositories";

export interface DashboardQuery {
  readonly mode?: "MONTH" | "RANGE";
  readonly year?: number;
  readonly month?: number;
  readonly from?: CalendarDate;
  readonly to?: CalendarDate;
  readonly shortcut?: PeriodShortcut;
  readonly targetDate?: CalendarDate;
}

export interface DashboardData {
  readonly today: CalendarDate;
  readonly period: DatePeriod;
  readonly settings: AppSettings;
  readonly consolidation: FinancialConsolidation;
  readonly aggregations: PeriodAggregations;
  readonly projection: CashFlowProjection;
  readonly cardReminders: CardsReminderSummary;
  readonly upcomingPlanned: readonly PlannedMovement[];
  readonly overduePlanned: readonly PlannedMovement[];
}

function resolveDefaultTargetDate(
  today: CalendarDate,
  planned: readonly PlannedMovement[]
): CalendarDate {
  const parsed = parseCalendarDate(today);
  const monthEnd = parsed.ok ? endOfMonth(parsed.value.year, parsed.value.month) : addDays(today, 15);
  const nextFuturePlanned = planned
    .filter((p) => p.status === "PENDIENTE" && p.expectedDate >= today)
    .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
  const lastNearPlanned = nextFuturePlanned.find((p) => p.expectedDate > monthEnd);
  if (lastNearPlanned && lastNearPlanned.expectedDate <= addDays(today, 30)) {
    return lastNearPlanned.expectedDate;
  }
  return monthEnd >= today ? monthEnd : addDays(today, 15);
}

export async function obtenerDashboard(
  deps: MoniAppDeps,
  query: DashboardQuery = {}
): Promise<Result<DashboardData, DomainError[]>> {
  const today = deps.clock.today();

  let periodRes: Result<DatePeriod, DomainError[]>;
  if (query.shortcut) {
    periodRes = createShortcutPeriod(query.shortcut, today);
  } else if (query.mode === "RANGE" && query.from && query.to) {
    periodRes = createCustomRangePeriod(query.from, query.to);
  } else if (query.year !== undefined && query.month !== undefined) {
    periodRes = createMonthPeriod(query.year, query.month);
  } else {
    periodRes = getMonthPeriodForDate(today);
  }
  if (!periodRes.ok) return periodRes;

  const [accounts, cards, categories, transactions, planned, rates, settings] = await Promise.all([
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.categories.list(),
    deps.transactions.list(),
    deps.planned.list(),
    deps.exchangeRates.list(),
    deps.settings.getSettings(),
  ]);

  const consolidationRes = consolidateFinances(accounts, cards, transactions, {
    asOfDate: today,
    includePoints: settings.includePointsInLiquidity,
    exchangeRates: rates,
  });
  if (!consolidationRes.ok) return errList(consolidationRes.error);

  const aggregationsRes = aggregatePeriod(
    periodRes.value,
    transactions,
    categories,
    cards,
    rates,
    consolidationRes.value.exchangeRateScaled
  );
  if (!aggregationsRes.ok) return errList(aggregationsRes.error);

  const targetDate =
    query.targetDate && query.targetDate >= today
      ? query.targetDate
      : resolveDefaultTargetDate(today, planned);

  const projectionRes = calculateCashFlowProjection(planned, {
    referenceDate: today,
    targetDate,
    currentNetPositionHnlCents: consolidationRes.value.netPositionHnlCents,
    exchangeRateScaled: consolidationRes.value.exchangeRateScaled,
  });
  if (!projectionRes.ok) return errList(projectionRes.error);

  const cardBalances = calculateAllCardBalances(cards, transactions, today);
  const cardReminders = evaluateAllCardReminders(
    cards,
    cardBalances,
    transactions,
    today,
    settings.globalReminders
  );

  const pendingPlanned = planned
    .filter((p) => p.status === "PENDIENTE")
    .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
  const overduePlanned = pendingPlanned.filter((p) => p.expectedDate < today);
  const upcomingPlanned = pendingPlanned.filter((p) => p.expectedDate >= today);

  return ok({
    today,
    period: periodRes.value,
    settings,
    consolidation: consolidationRes.value,
    aggregations: aggregationsRes.value,
    projection: projectionRes.value,
    cardReminders,
    upcomingPlanned,
    overduePlanned,
  });
}

export async function obtenerHojaDePosicion(
  deps: MoniAppDeps,
  options: { readonly targetDate?: CalendarDate; readonly includePoints?: boolean } = {}
): Promise<Result<PositionSheet, DomainError[]>> {
  const today = deps.clock.today();
  const [accounts, cards, transactions, planned, rates, settings] = await Promise.all([
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.transactions.list(),
    deps.planned.list(),
    deps.exchangeRates.list(),
    deps.settings.getSettings(),
  ]);

  const targetDate =
    options.targetDate && options.targetDate >= today
      ? options.targetDate
      : resolveDefaultTargetDate(today, planned);

  return buildPositionSheet(accounts, cards, transactions, planned, {
    referenceDate: today,
    targetDate,
    includePoints: options.includePoints ?? settings.includePointsInLiquidity,
    exchangeRates: rates,
  });
}

export async function obtenerProyeccionAFecha(
  deps: MoniAppDeps,
  targetDate: CalendarDate
): Promise<Result<CashFlowProjection, DomainError[]>> {
  const today = deps.clock.today();
  const [accounts, cards, transactions, planned, rates, settings] = await Promise.all([
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.transactions.list(),
    deps.planned.list(),
    deps.exchangeRates.list(),
    deps.settings.getSettings(),
  ]);

  const consRes = consolidateFinances(accounts, cards, transactions, {
    asOfDate: today,
    includePoints: settings.includePointsInLiquidity,
    exchangeRates: rates,
  });
  if (!consRes.ok) return errList(consRes.error);

  return calculateCashFlowProjection(planned, {
    referenceDate: today,
    targetDate,
    currentNetPositionHnlCents: consRes.value.netPositionHnlCents,
    exchangeRateScaled: consRes.value.exchangeRateScaled,
  });
}
