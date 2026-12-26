import { describe, expect, it } from "vitest";
import { calculateCreditCardBalance } from "./balance-calculator";
import type { CreditCard } from "./credit-card";
import type { Transaction } from "./transaction";

function makeCard(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: "card-bac1",
    name: "BAC1",
    bank: "BAC Credomatic",
    description: "Visa clásica, uso diario",
    initialDebtHnlCents: 200000, // L 2,000.00
    initialDebtUsdCents: 5000, // $ 50.00
    initialBalanceDate: "2026-12-01",
    statementDay: 20,
    paymentDueDay: 5,
    remindersEnabled: true,
    reminderDaysBefore: [5, 3, 1],
    reminderForStatement: false,
    reminderForPayment: true,
    creditLimitHnlCents: 5000000,
    creditLimitUsdCents: 200000,
    archived: false,
    aliases: ["bac1", "bac uno"],
    ...overrides,
  };
}

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: "tx-1",
    date: "2026-12-10",
    type: "GASTO",
    amountCents: 10000,
    currency: "HNL",
    sourceAccountId: null,
    sourceCardId: null,
    destinationAccountId: null,
    destinationCardId: null,
    destinationAmountCents: null,
    destinationCurrency: null,
    sourceDebitedCents: null,
    sourceCurrency: null,
    appliedExchangeRateScaled: null,
    categoryId: "cat-1",
    description: "Compra",
    origin: "MANUAL",
    originalTranscript: null,
    parserUsed: null,
    confidence: null,
    status: "ACTIVO",
    voidReason: null,
    plannedMovementId: null,
    adjustmentDirection: null,
    countAdjustmentInReports: false,
    ...overrides,
  };
}

describe("credit-card-balance", () => {
  it("mantiene deudas HNL y USD completamente independientes", () => {
    const card = makeCard();
    const txs: Transaction[] = [
      // Gasto en USD sube solo USD, no toca HNL
      makeTx({
        id: "t1",
        type: "GASTO",
        sourceCardId: "card-bac1",
        currency: "USD",
        amountCents: 2500, // $25
      }),
      // Gasto en HNL sube solo HNL
      makeTx({
        id: "t2",
        type: "GASTO",
        sourceCardId: "card-bac1",
        currency: "HNL",
        amountCents: 50000, // L 500
      }),
    ];

    const bal = calculateCreditCardBalance(card, txs);
    expect(bal.debtHnlCents).toBe(250000);
    expect(bal.debtUsdCents).toBe(7500);
  });

  it("baja deuda al pagar tarjeta en la moneda pagada y genera saldo a favor si se paga de más", () => {
    const card = makeCard({ initialDebtHnlCents: 100000, initialDebtUsdCents: 4000 });
    const txs: Transaction[] = [
      makeTx({
        id: "p1",
        type: "PAGO_TARJETA",
        sourceAccountId: "acc-bp",
        destinationCardId: "card-bac1",
        currency: "HNL",
        amountCents: 120000, // Paga L 1,200 sobre deuda de L 1,000 => -L 200 (saldo a favor)
      }),
      makeTx({
        id: "p2",
        type: "PAGO_TARJETA",
        sourceAccountId: "acc-bp",
        destinationCardId: "card-bac1",
        currency: "USD",
        amountCents: 1500, // Paga $15 sobre deuda de $40 => $25 restante
        sourceDebitedCents: 37500,
        sourceCurrency: "HNL",
        appliedExchangeRateScaled: 250000,
      }),
    ];

    const bal = calculateCreditCardBalance(card, txs);
    expect(bal.debtHnlCents).toBe(-20000); // saldo a favor
    expect(bal.debtUsdCents).toBe(2500);
  });

  it("ignora transacciones anteriores a la fecha inicial y anuladas", () => {
    const card = makeCard({ initialBalanceDate: "2026-12-10" });
    const txs: Transaction[] = [
      makeTx({ id: "old", date: "2026-12-09", sourceCardId: "card-bac1", amountCents: 50000 }),
      makeTx({
        id: "void",
        date: "2026-12-11",
        sourceCardId: "card-bac1",
        amountCents: 50000,
        status: "ANULADO",
        voidReason: "Duplicado",
      }),
    ];
    const bal = calculateCreditCardBalance(card, txs);
    expect(bal.debtHnlCents).toBe(200000);
    expect(bal.debtUsdCents).toBe(5000);
  });
});
