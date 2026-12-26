import type { CalendarDate } from "../shared/dates";
import type { DomainError } from "../shared/errors";
import type { ExchangeRateRecord } from "../shared/exchange-rate";
import { errList, ok, type Result } from "../shared/result";
import type { Account } from "./account";
import {
  consolidateFinances,
  type ConsolidatedAccountLine,
  type ConsolidatedCardLine,
} from "./consolidation";
import type { CreditCard } from "./credit-card";
import {
  calculateCashFlowProjection,
  type PlannedMovement,
  type ProjectedItem,
} from "./projection";
import type { Transaction } from "./transaction";

export interface PositionSheet {
  readonly referenceDate: CalendarDate;
  readonly targetDate: CalendarDate;
  readonly exchangeRateScaled: number;
  readonly exchangeRateDate: CalendarDate;
  // Lado Disponible (izquierda en desktop)
  readonly liquidAccounts: readonly ConsolidatedAccountLine[];
  readonly expectedIncomesIncluded: readonly ProjectedItem[];
  readonly totalLiquidAccountsHnlCents: number;
  readonly totalExpectedIncludedHnlCents: number;
  readonly totalAvailableHnlCents: number;
  // Lado Tarjetas / Deudas (derecha en desktop)
  readonly cards: readonly ConsolidatedCardLine[];
  readonly subtotalCardsHnlCents: number;
  readonly subtotalCardsUsdCents: number;
  readonly subtotalCardsUsdInHnlCents: number;
  readonly totalConsolidatedDebtHnlCents: number;
  // Posición Neta
  readonly netPositionHnlCents: number;
  readonly isNetPositionNegative: boolean;
  // Proyección futura a la fecha objetivo
  readonly futureMovements: readonly ProjectedItem[];
  readonly overdueUnconfirmed: readonly ProjectedItem[];
  readonly totalFutureDeltaHnlCents: number;
  readonly projectedNetPositionHnlCents: number;
  readonly isProjectedNegative: boolean;
}

export interface BuildPositionSheetOptions {
  readonly referenceDate: CalendarDate;
  readonly targetDate: CalendarDate;
  readonly includePoints?: boolean;
  readonly exchangeRateScaled?: number;
  readonly exchangeRates?: readonly ExchangeRateRecord[];
}

/**
 * Builds the notebook-style "Hoja de posición":
 * 1. Total disponible = cuentas líquidas (+ puntos si incluidos) + ingresos esperados incluidos.
 * 2. Deuda total consolidada = suma L de tarjetas + (suma $ de tarjetas * tasa).
 * 3. Posición neta = Total disponible − Deuda total consolidada.
 * 4. Posición neta proyectada a fecha objetivo = Posición neta + movimientos futuros hasta targetDate.
 */
export function buildPositionSheet(
  accounts: readonly Account[],
  cards: readonly CreditCard[],
  transactions: readonly Transaction[],
  plannedMovements: readonly PlannedMovement[],
  options: BuildPositionSheetOptions
): Result<PositionSheet, DomainError[]> {
  const consolidationRes = consolidateFinances(accounts, cards, transactions, {
    asOfDate: options.referenceDate,
    includePoints: options.includePoints,
    exchangeRateScaled: options.exchangeRateScaled,
    exchangeRates: options.exchangeRates,
  });
  if (!consolidationRes.ok) return errList(consolidationRes.error);
  const cons = consolidationRes.value;

  const projectionRes = calculateCashFlowProjection(plannedMovements, {
    referenceDate: options.referenceDate,
    targetDate: options.targetDate,
    currentNetPositionHnlCents: cons.netPositionHnlCents,
    exchangeRateScaled: cons.exchangeRateScaled,
  });
  if (!projectionRes.ok) return errList(projectionRes.error);
  const proj = projectionRes.value;

  const totalAvailableHnlCents = Number(
    BigInt(cons.totalLiquidityHnlCents) + BigInt(proj.includedInAvailableHnlCents)
  );
  const netPositionWithIncluded = Number(
    BigInt(totalAvailableHnlCents) - BigInt(cons.totalCardDebtConsolidatedHnlCents)
  );
  const totalFutureDeltaHnlCents = Number(
    BigInt(proj.projectedNetPositionHnlCents) - BigInt(netPositionWithIncluded)
  );

  return ok({
    referenceDate: options.referenceDate,
    targetDate: options.targetDate,
    exchangeRateScaled: cons.exchangeRateScaled,
    exchangeRateDate: cons.exchangeRateDate,
    liquidAccounts: cons.accounts,
    expectedIncomesIncluded: proj.includedItemsInAvailable,
    totalLiquidAccountsHnlCents: cons.totalLiquidityHnlCents,
    totalExpectedIncludedHnlCents: proj.includedInAvailableHnlCents,
    totalAvailableHnlCents,
    cards: cons.cards,
    subtotalCardsHnlCents: cons.totalCardDebtHnlPartCents,
    subtotalCardsUsdCents: cons.totalCardDebtUsdCents,
    subtotalCardsUsdInHnlCents: cons.totalCardDebtUsdInHnlCents,
    totalConsolidatedDebtHnlCents: cons.totalCardDebtConsolidatedHnlCents,
    netPositionHnlCents: netPositionWithIncluded,
    isNetPositionNegative: netPositionWithIncluded < 0,
    futureMovements: proj.projectedFutureItems,
    overdueUnconfirmed: proj.overdueUnconfirmedItems,
    totalFutureDeltaHnlCents,
    projectedNetPositionHnlCents: proj.projectedNetPositionHnlCents,
    isProjectedNegative: proj.projectedNetPositionHnlCents < 0,
  });
}
