import { describe, expect, it } from "vitest";
import type { Account } from "./account";
import { calculateAccountBalance, calculateCreditCardBalance } from "./balance-calculator";
import type { CreditCard } from "./credit-card";
import { countsAsExpense, countsAsIncome } from "./transaction";
import { buildCardPaymentTransaction, buildTransferTransaction } from "./transfer-rules";

const accBp: Account = {
  id: "acc-bp",
  name: "Banpaís",
  type: "AHORRO",
  institution: "Banpaís",
  currency: "HNL",
  initialBalanceCents: 1000000, // L 10,000
  initialBalanceDate: "2026-12-01",
  includeInLiquidity: true,
  color: "#000",
  archived: false,
  aliases: [],
};

const accBac: Account = {
  ...accBp,
  id: "acc-bac",
  name: "BAC",
  initialBalanceCents: 500000, // L 5,000
};

const accUsd: Account = {
  ...accBp,
  id: "acc-usd",
  name: "BAC USD",
  currency: "USD",
  initialBalanceCents: 20000, // $ 200
};

const cardBac1: CreditCard = {
  id: "card-bac1",
  name: "BAC1",
  bank: "BAC",
  description: "Visa",
  initialDebtHnlCents: 400000, // L 4,000
  initialDebtUsdCents: 10000, // $ 100
  initialBalanceDate: "2026-12-01",
  statementDay: 20,
  paymentDueDay: 5,
  remindersEnabled: true,
  reminderDaysBefore: null,
  reminderForStatement: false,
  reminderForPayment: true,
  creditLimitHnlCents: null,
  creditLimitUsdCents: null,
  archived: false,
  aliases: [],
};

describe("transfer-rules", () => {
  it("transferencia entre cuentas propias conserva liquidez total y no cuenta como ingreso ni gasto", () => {
    const txRes = buildTransferTransaction({
      id: "tr-1",
      date: "2026-12-10",
      amountCents: 300000,
      sourceAccount: accBp,
      destinationAccount: accBac,
    });
    expect(txRes.ok).toBe(true);
    if (txRes.ok) {
      const tx = txRes.value;
      expect(countsAsExpense(tx)).toBe(false);
      expect(countsAsIncome(tx)).toBe(false);
      const b1 = calculateAccountBalance(accBp, [tx]).balanceCents;
      const b2 = calculateAccountBalance(accBac, [tx]).balanceCents;
      expect(b1).toBe(700000);
      expect(b2).toBe(800000);
      expect(b1 + b2).toBe(1500000); // Liquidez total sin cambio
    }
  });

  it("rechaza transferencia cuando origen y destino son la misma cuenta", () => {
    const res = buildTransferTransaction({
      id: "tr-bad",
      date: "2026-12-10",
      amountCents: 10000,
      sourceAccount: accBp,
      destinationAccount: accBp,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error[0]?.code).toBe("SAME_SOURCE_AND_DESTINATION");
  });

  it("pago de tarjeta en USD desde cuenta HNL registra monto debitado en HNL, tasa aplicada y no cuenta como gasto", () => {
    const payRes = buildCardPaymentTransaction({
      id: "pay-1",
      date: "2026-12-15",
      debtAmountCents: 10000, // $ 100.00
      debtCurrency: "USD",
      sourceAccount: accBp,
      destinationCard: cardBac1,
      appliedExchangeRateScaled: 252500, // L 25.25
    });
    expect(payRes.ok).toBe(true);
    if (payRes.ok) {
      const tx = payRes.value;
      expect(countsAsExpense(tx)).toBe(false);
      expect(tx.sourceDebitedCents).toBe(252500); // L 2,525.00
      expect(tx.sourceCurrency).toBe("HNL");
      expect(tx.appliedExchangeRateScaled).toBe(252500);

      expect(calculateAccountBalance(accBp, [tx]).balanceCents).toBe(747500);
      expect(calculateCreditCardBalance(cardBac1, [tx]).debtUsdCents).toBe(0);
      expect(calculateCreditCardBalance(cardBac1, [tx]).debtHnlCents).toBe(400000);
    }
  });

  it("rechaza monedas cruzadas sin tasa de cambio disponible", () => {
    const payNoRate = buildCardPaymentTransaction({
      id: "pay-norate",
      date: "2026-12-15",
      debtAmountCents: 5000,
      debtCurrency: "USD",
      sourceAccount: accBp,
      destinationCard: cardBac1,
    });
    expect(payNoRate.ok).toBe(false);
    if (!payNoRate.ok) expect(payNoRate.error[0]?.code).toBe("EXCHANGE_RATE_REQUIRED");

    const trNoRate = buildTransferTransaction({
      id: "tr-norate",
      date: "2026-12-15",
      amountCents: 25000,
      sourceAccount: accBp,
      destinationAccount: accUsd,
    });
    expect(trNoRate.ok).toBe(false);
    if (!trNoRate.ok) expect(trNoRate.error[0]?.code).toBe("EXCHANGE_RATE_REQUIRED");
  });

  it("resuelve tasa desde historial en transferencia/pago cruzado, soporta override y rechaza archivados", () => {
    const rates = [{ id: "r1", rateScaled: 250000, effectiveDate: "2026-12-01", source: "MANUAL" }];

    const trCross = buildTransferTransaction({
      id: "tr-cross",
      date: "2026-12-15",
      amountCents: 250000, // L 2,500 -> $100
      sourceAccount: accBp,
      destinationAccount: accUsd,
      exchangeRates: rates,
    });
    expect(trCross.ok).toBe(true);
    if (trCross.ok) {
      expect(trCross.value.destinationAmountCents).toBe(10000);
      expect(trCross.value.appliedExchangeRateScaled).toBe(250000);
    }

    const payOverride = buildCardPaymentTransaction({
      id: "pay-ov",
      date: "2026-12-15",
      debtAmountCents: 10000,
      debtCurrency: "USD",
      sourceAccount: accBp,
      destinationCard: cardBac1,
      exchangeRates: rates,
      sourceDebitedCentsOverride: 255000,
    });
    expect(payOverride.ok && payOverride.value.sourceDebitedCents).toBe(255000);

    const payBadOverride = buildCardPaymentTransaction({
      id: "pay-ov-bad",
      date: "2026-12-15",
      debtAmountCents: 10000,
      debtCurrency: "USD",
      sourceAccount: accBp,
      destinationCard: cardBac1,
      exchangeRates: rates,
      sourceDebitedCentsOverride: 0,
    });
    expect(payBadOverride.ok).toBe(false);

    const archivedTr = buildTransferTransaction({
      id: "tr-arch",
      date: "2026-12-15",
      amountCents: 1000,
      sourceAccount: { ...accBp, archived: true },
      destinationAccount: { ...accBac, archived: true },
    });
    expect(archivedTr.ok).toBe(false);

    const archivedPay = buildCardPaymentTransaction({
      id: "pay-arch",
      date: "2026-12-15",
      debtAmountCents: 1000,
      debtCurrency: "HNL",
      sourceAccount: { ...accBp, archived: true },
      destinationCard: { ...cardBac1, archived: true },
    });
    expect(archivedPay.ok).toBe(false);
  });
});
