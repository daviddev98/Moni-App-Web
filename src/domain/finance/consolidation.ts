import type { CalendarDate } from "../shared/dates";
import type { DomainError } from "../shared/errors";
import {
  convertUsdToHnlCents,
  getEffectiveExchangeRate,
  type ExchangeRateRecord,
} from "../shared/exchange-rate";
import type { Currency } from "../shared/money";
import { errList, ok, type Result } from "../shared/result";
import { isAccountIncludedInLiquidity, type Account } from "./account";
import {
  calculateAllAccountBalances,
  calculateAllCardBalances,
  type AccountBalance,
  type CreditCardBalance,
} from "./balance-calculator";
import type { CreditCard } from "./credit-card";
import type { Transaction } from "./transaction";

export interface ConsolidatedAccountLine {
  readonly accountId: string;
  readonly name: string;
  readonly type: Account["type"];
  readonly currency: Currency;
  readonly originalBalanceCents: number;
  readonly consolidatedHnlCents: number;
  readonly includedInLiquidity: boolean;
}

export interface ConsolidatedCardLine {
  readonly cardId: string;
  readonly name: string;
  readonly bank: string;
  readonly description: string | null;
  readonly debtHnlCents: number;
  readonly debtUsdCents: number;
  readonly debtUsdInHnlCents: number;
  readonly totalDebtHnlCents: number;
}

export interface FinancialConsolidation {
  readonly asOfDate: CalendarDate;
  readonly exchangeRateScaled: number;
  readonly exchangeRateDate: CalendarDate;
  readonly accounts: readonly ConsolidatedAccountLine[];
  readonly cards: readonly ConsolidatedCardLine[];
  readonly totalLiquidityHnlCents: number;
  readonly totalCardDebtHnlPartCents: number;
  readonly totalCardDebtUsdCents: number;
  readonly totalCardDebtUsdInHnlCents: number;
  readonly totalCardDebtConsolidatedHnlCents: number;
  readonly netPositionHnlCents: number;
}

export interface ConsolidationOptions {
  readonly includePoints?: boolean;
  readonly asOfDate: CalendarDate;
  readonly exchangeRateScaled?: number;
  readonly exchangeRates?: readonly ExchangeRateRecord[];
  readonly accountBalances?: ReadonlyMap<string, AccountBalance>;
  readonly cardBalances?: ReadonlyMap<string, CreditCardBalance>;
}

export function consolidateFinances(
  accounts: readonly Account[],
  cards: readonly CreditCard[],
  transactions: readonly Transaction[],
  options: ConsolidationOptions
): Result<FinancialConsolidation, DomainError[]> {
  let rateScaled = options.exchangeRateScaled;
  let rateDate = options.asOfDate;

  if (rateScaled === undefined) {
    const rateRes = getEffectiveExchangeRate(options.exchangeRates ?? [], options.asOfDate);
    if (!rateRes.ok) return rateRes;
    rateScaled = rateRes.value.rateScaled;
    rateDate = rateRes.value.effectiveDate;
  }

  const accBalances =
    options.accountBalances ??
    calculateAllAccountBalances(accounts, transactions, options.asOfDate);
  const cardBalances =
    options.cardBalances ?? calculateAllCardBalances(cards, transactions, options.asOfDate);

  const accountLines: ConsolidatedAccountLine[] = [];
  let totalLiquidity = 0n;

  for (const account of accounts) {
    if (account.archived) continue;
    const bal = accBalances.get(account.id)?.balanceCents ?? account.initialBalanceCents;
    let hnlCents = bal;
    if (account.currency === "USD") {
      const conv = convertUsdToHnlCents(bal, rateScaled);
      if (!conv.ok) return errList(conv.error);
      hnlCents = conv.value;
    }

    const included = isAccountIncludedInLiquidity(account, {
      includePoints: options.includePoints,
    });
    if (included) {
      totalLiquidity += BigInt(hnlCents);
    }

    accountLines.push({
      accountId: account.id,
      name: account.name,
      type: account.type,
      currency: account.currency,
      originalBalanceCents: bal,
      consolidatedHnlCents: hnlCents,
      includedInLiquidity: included,
    });
  }

  const cardLines: ConsolidatedCardLine[] = [];
  let totalHnlDebt = 0n;
  let totalUsdDebt = 0n;

  for (const card of cards) {
    if (card.archived) continue;
    const bal = cardBalances.get(card.id) ?? {
      cardId: card.id,
      debtHnlCents: card.initialDebtHnlCents,
      debtUsdCents: card.initialDebtUsdCents,
    };

    const convCardUsd = convertUsdToHnlCents(bal.debtUsdCents, rateScaled);
    if (!convCardUsd.ok) return errList(convCardUsd.error);

    totalHnlDebt += BigInt(bal.debtHnlCents);
    totalUsdDebt += BigInt(bal.debtUsdCents);

    cardLines.push({
      cardId: card.id,
      name: card.name,
      bank: card.bank,
      description: card.description,
      debtHnlCents: bal.debtHnlCents,
      debtUsdCents: bal.debtUsdCents,
      debtUsdInHnlCents: convCardUsd.value,
      totalDebtHnlCents: Number(BigInt(bal.debtHnlCents) + BigInt(convCardUsd.value)),
    });
  }

  // Per notebook rule 3.1 / 3.7:
  // Deuda total consolidada = suma de saldos en L de tarjetas + (suma de saldos en $ de tarjetas * tasa)
  const totalUsdDebtInHnlRes = convertUsdToHnlCents(Number(totalUsdDebt), rateScaled);
  if (!totalUsdDebtInHnlRes.ok) return errList(totalUsdDebtInHnlRes.error);

  const totalConsolidatedDebt = totalHnlDebt + BigInt(totalUsdDebtInHnlRes.value);
  const netPosition = totalLiquidity - totalConsolidatedDebt;

  return ok({
    asOfDate: options.asOfDate,
    exchangeRateScaled: rateScaled,
    exchangeRateDate: rateDate,
    accounts: accountLines,
    cards: cardLines,
    totalLiquidityHnlCents: Number(totalLiquidity),
    totalCardDebtHnlPartCents: Number(totalHnlDebt),
    totalCardDebtUsdCents: Number(totalUsdDebt),
    totalCardDebtUsdInHnlCents: totalUsdDebtInHnlRes.value,
    totalCardDebtConsolidatedHnlCents: Number(totalConsolidatedDebt),
    netPositionHnlCents: Number(netPosition),
  });
}
