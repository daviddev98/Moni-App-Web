import { describe, expect, it } from "vitest";
import type { ExchangeRateRecord } from "../shared/exchange-rate";
import { aggregatePeriod } from "./aggregations";
import type { Category } from "./category";
import type { CreditCard } from "./credit-card";
import { createCustomRangePeriod } from "./period";
import { validateTransactionInput, type Transaction } from "./transaction";

const categories: Category[] = [
  { id: "c1", name: "Supermercado", kind: "GASTO", icon: "ShoppingCart", color: "#10b981", keywords: [] },
  { id: "c2", name: "Combustible", kind: "GASTO", icon: "Fuel", color: "#f59e0b", keywords: [] },
  { id: "c3", name: "Suscripciones", kind: "GASTO", icon: "Tv", color: "#8b5cf6", keywords: [] },
  { id: "c4", name: "Salario", kind: "INGRESO", icon: "Wallet", color: "#06b6d4", keywords: [] },
];

const cards: CreditCard[] = [
  {
    id: "card-bac1",
    name: "BAC1",
    bank: "BAC",
    description: "Visa",
    initialDebtHnlCents: 100000,
    initialDebtUsdCents: 0,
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
  },
];

const rates: ExchangeRateRecord[] = [
  { id: "r1", rateScaled: 250000, effectiveDate: "2026-01-01", source: "MANUAL" },
];

describe("aggregations", () => {
  it("calcula ingresos, gastos consolidados USD→HNL, porcentajes que suman 100%, días en cero y evolución de deuda", () => {
    const txs: Transaction[] = [
      validateTransactionInput({
        id: "t1",
        date: "2026-12-01",
        type: "GASTO",
        amountCents: 10000, // L 100
        currency: "HNL",
        sourceCardId: "card-bac1",
        categoryId: "c1",
        description: "Súper",
      }),
      validateTransactionInput({
        id: "t2",
        date: "2026-12-01",
        type: "GASTO",
        amountCents: 10000, // L 100
        currency: "HNL",
        sourceAccountId: "acc-bp",
        categoryId: "c2",
        description: "Gasolina",
      }),
      validateTransactionInput({
        id: "t3",
        date: "2026-12-03",
        type: "GASTO",
        amountCents: 400, // $4.00 => L 100 at 25.00
        currency: "USD",
        sourceCardId: "card-bac1",
        categoryId: "c3",
        description: "Spotify",
      }),
      validateTransactionInput({
        id: "t4",
        date: "2026-12-02",
        type: "INGRESO",
        amountCents: 100000, // L 1,000
        currency: "HNL",
        destinationAccountId: "acc-bp",
        categoryId: "c4",
        description: "Pago",
      }),
    ].map((r) => {
      if (!r.ok) throw new Error("tx inválida");
      return r.value;
    });

    const periodRes = createCustomRangePeriod("2026-12-01", "2026-12-04");
    expect(periodRes.ok).toBe(true);
    if (!periodRes.ok) return;

    const aggRes = aggregatePeriod(periodRes.value, txs, categories, cards, rates);
    expect(aggRes.ok).toBe(true);
    if (!aggRes.ok) return;

    const agg = aggRes.value;
    expect(agg.totals.totalIncomeHnlCents).toBe(100000);
    expect(agg.totals.totalExpenseHnlCents).toBe(30000); // 100 + 100 + 100
    expect(agg.totals.netCashFlowHnlCents).toBe(70000);

    // 4 días en la serie, día 4 con 0
    expect(agg.incomeVsExpenseSeries).toHaveLength(4);
    expect(agg.incomeVsExpenseSeries[3]?.incomeHnlCents).toBe(0);
    expect(agg.incomeVsExpenseSeries[3]?.expenseHnlCents).toBe(0);

    // 3 categorías iguales (1/3 cada una) -> porcentajes deben sumar exactamente 100.0% (1000 décimas)
    const sumTenths = agg.expensesByCategory.reduce((s, c) => s + c.percentageTenths, 0);
    expect(sumTenths).toBe(1000);
    const sumPct = Math.round(agg.expensesByCategory.reduce((s, c) => s + c.percentage, 0) * 10) / 10;
    expect(sumPct).toBe(100);

    // Evolución deuda tarjeta BAC1:
    // Dic 1: inicial 1,000 + gasto 100 = 1,100
    // Dic 3: + $4 (= L 100) = 1,200
    expect(agg.cardDebtEvolution[0]?.totalDebtHnlCents).toBe(110000);
    expect(agg.cardDebtEvolution[2]?.totalDebtHnlCents).toBe(120000);
  });

  it("agrupa por mes cuando el rango supera los 62 días", () => {
    const periodRes = createCustomRangePeriod("2026-10-01", "2026-12-31");
    expect(periodRes.ok).toBe(true);
    if (!periodRes.ok) return;

    const aggRes = aggregatePeriod(periodRes.value, [], categories, cards, rates);
    expect(aggRes.ok).toBe(true);
    if (aggRes.ok) {
      expect(aggRes.value.incomeVsExpenseSeries.map((p) => p.key)).toEqual([
        "2026-10",
        "2026-11",
        "2026-12",
      ]);
    }

    // Error cuando no hay tasa de cambio para tarjeta ni fallback
    const noRate = aggregatePeriod(periodRes.value, [], categories, cards, []);
    expect(noRate.ok).toBe(false);
  });
});
