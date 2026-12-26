import { compareDates, type CalendarDate } from "../shared/dates";
import type { Currency } from "../shared/money";
import type { Account } from "./account";
import type { CardBalanceSnapshot } from "./card-reminders";
import type { CreditCard } from "./credit-card";
import type { Transaction } from "./transaction";

export interface AccountBalance {
  readonly accountId: string;
  readonly currency: Currency;
  readonly balanceCents: number;
}

export interface CreditCardBalance extends CardBalanceSnapshot {
  readonly cardId: string;
  readonly debtHnlCents: number; // > 0 deuda, < 0 saldo a favor
  readonly debtUsdCents: number; // > 0 deuda, < 0 saldo a favor
}

/**
 * Computes current balance for a single liquid account:
 * initialBalanceCents + effect of active transactions on or after initialBalanceDate (and <= asOfDate if given).
 * Transactions prior to initialBalanceDate or voided are ignored.
 */
export function calculateAccountBalance(
  account: Account,
  transactions: readonly Transaction[],
  asOfDate?: CalendarDate
): AccountBalance {
  let balance = BigInt(account.initialBalanceCents);

  for (const tx of transactions) {
    if (tx.status !== "ACTIVO") continue;
    if (compareDates(tx.date, account.initialBalanceDate) < 0) continue;
    if (asOfDate && compareDates(tx.date, asOfDate) > 0) continue;

    switch (tx.type) {
      case "GASTO": {
        if (tx.sourceAccountId === account.id) {
          balance -= BigInt(tx.sourceDebitedCents ?? tx.amountCents);
        }
        break;
      }
      case "INGRESO": {
        if (tx.destinationAccountId === account.id) {
          balance += BigInt(tx.destinationAmountCents ?? tx.amountCents);
        }
        break;
      }
      case "TRANSFERENCIA": {
        if (tx.sourceAccountId === account.id) {
          balance -= BigInt(tx.sourceDebitedCents ?? tx.amountCents);
        }
        if (tx.destinationAccountId === account.id) {
          balance += BigInt(tx.destinationAmountCents ?? tx.amountCents);
        }
        break;
      }
      case "PAGO_TARJETA": {
        if (tx.sourceAccountId === account.id) {
          balance -= BigInt(tx.sourceDebitedCents ?? tx.amountCents);
        }
        break;
      }
      case "RETIRO_EFECTIVO": {
        if (tx.sourceAccountId === account.id) {
          balance -= BigInt(tx.sourceDebitedCents ?? tx.amountCents);
        }
        if (tx.destinationAccountId === account.id) {
          balance += BigInt(tx.destinationAmountCents ?? tx.amountCents);
        }
        break;
      }
      case "AJUSTE": {
        const affectsAccount =
          tx.sourceAccountId === account.id || tx.destinationAccountId === account.id;
        if (affectsAccount) {
          const delta = BigInt(tx.amountCents);
          balance += tx.adjustmentDirection === "DECREASE" ? -delta : delta;
        }
        break;
      }
    }
  }

  return {
    accountId: account.id,
    currency: account.currency,
    balanceCents: Number(balance),
  };
}

/**
 * Computes HNL and USD debt balances independently for a dual-currency credit card.
 * Positive values represent debt owed; negative values represent credit balance ("saldo a favor").
 */
export function calculateCreditCardBalance(
  card: CreditCard,
  transactions: readonly Transaction[],
  asOfDate?: CalendarDate
): CreditCardBalance {
  let debtHnl = BigInt(card.initialDebtHnlCents);
  let debtUsd = BigInt(card.initialDebtUsdCents);

  const applyDelta = (currency: Currency, delta: bigint) => {
    if (currency === "HNL") {
      debtHnl += delta;
    } else {
      debtUsd += delta;
    }
  };

  for (const tx of transactions) {
    if (tx.status !== "ACTIVO") continue;
    if (compareDates(tx.date, card.initialBalanceDate) < 0) continue;
    if (asOfDate && compareDates(tx.date, asOfDate) > 0) continue;

    switch (tx.type) {
      case "GASTO":
      case "RETIRO_EFECTIVO": {
        if (tx.sourceCardId === card.id) {
          applyDelta(tx.currency, BigInt(tx.amountCents));
        }
        break;
      }
      case "PAGO_TARJETA": {
        if (tx.destinationCardId === card.id) {
          const paidCurrency = tx.destinationCurrency ?? tx.currency;
          const paidCents = tx.destinationAmountCents ?? tx.amountCents;
          applyDelta(paidCurrency, -BigInt(paidCents));
        }
        break;
      }
      case "INGRESO": {
        if (tx.destinationCardId === card.id) {
          applyDelta(tx.currency, -BigInt(tx.amountCents));
        }
        break;
      }
      case "AJUSTE": {
        const affectsCard = tx.sourceCardId === card.id || tx.destinationCardId === card.id;
        if (affectsCard) {
          const delta = BigInt(tx.amountCents);
          applyDelta(tx.currency, tx.adjustmentDirection === "DECREASE" ? -delta : delta);
        }
        break;
      }
      case "TRANSFERENCIA":
        break;
    }
  }

  return {
    cardId: card.id,
    debtHnlCents: Number(debtHnl),
    debtUsdCents: Number(debtUsd),
  };
}

export function calculateAllAccountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  asOfDate?: CalendarDate
): Map<string, AccountBalance> {
  const map = new Map<string, AccountBalance>();
  for (const account of accounts) {
    map.set(account.id, calculateAccountBalance(account, transactions, asOfDate));
  }
  return map;
}

export function calculateAllCardBalances(
  cards: readonly CreditCard[],
  transactions: readonly Transaction[],
  asOfDate?: CalendarDate
): Map<string, CreditCardBalance> {
  const map = new Map<string, CreditCardBalance>();
  for (const card of cards) {
    map.set(card.id, calculateCreditCardBalance(card, transactions, asOfDate));
  }
  return map;
}
