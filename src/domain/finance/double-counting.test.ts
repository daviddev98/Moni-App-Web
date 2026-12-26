import { describe, expect, it } from "vitest";
import { aggregatePeriod } from "./aggregations";
import type { Category } from "./category";
import { createMonthPeriod } from "./period";
import { validateTransactionInput, voidTransaction, type Transaction } from "./transaction";

describe("double-counting", () => {
  it("incluye compras con tarjeta en gastos, pero excluye pagos de tarjeta, transferencias, ajustes por defecto y gastos anulados", () => {
    const categories: Category[] = [
      { id: "cat-gas", name: "Combustible", kind: "GASTO", icon: "Fuel", color: "#f97316", keywords: [] },
      { id: "cat-sal", name: "Salario", kind: "INGRESO", icon: "Wallet", color: "#10b981", keywords: [] },
    ];

    const txCardPurchase = validateTransactionInput({
      id: "t1",
      date: "2026-12-05",
      type: "GASTO",
      amountCents: 50000, // L 500 con tarjeta
      currency: "HNL",
      sourceCardId: "card-bac1",
      categoryId: "cat-gas",
      description: "Gasolina",
    });

    const txCardPayment = validateTransactionInput({
      id: "t2",
      date: "2026-12-10",
      type: "PAGO_TARJETA",
      amountCents: 50000, // Pagar esa misma tarjeta -> NO cuenta como gasto
      currency: "HNL",
      sourceAccountId: "acc-bp",
      destinationCardId: "card-bac1",
      description: "Pago tarjeta BAC1",
    });

    const txTransfer = validateTransactionInput({
      id: "t3",
      date: "2026-12-11",
      type: "TRANSFERENCIA",
      amountCents: 200000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      destinationAccountId: "acc-bac",
      description: "Traspaso propio",
    });

    const txAdjustment = validateTransactionInput({
      id: "t4",
      date: "2026-12-12",
      type: "AJUSTE",
      amountCents: 15000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      adjustmentDirection: "DECREASE",
      description: "Ajuste estado de cuenta",
    });

    const txVoidedRaw = validateTransactionInput({
      id: "t5",
      date: "2026-12-14",
      type: "GASTO",
      amountCents: 80000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      categoryId: "cat-gas",
      description: "Error duplicado",
    });

    const txIncome = validateTransactionInput({
      id: "t6",
      date: "2026-12-15",
      type: "INGRESO",
      amountCents: 1500000,
      currency: "HNL",
      destinationAccountId: "acc-bp",
      categoryId: "cat-sal",
      description: "Quincena",
    });

    expect(
      txCardPurchase.ok &&
        txCardPayment.ok &&
        txTransfer.ok &&
        txAdjustment.ok &&
        txVoidedRaw.ok &&
        txIncome.ok
    ).toBe(true);

    if (
      !txCardPurchase.ok ||
      !txCardPayment.ok ||
      !txTransfer.ok ||
      !txAdjustment.ok ||
      !txVoidedRaw.ok ||
      !txIncome.ok
    ) {
      return;
    }

    const txVoided = voidTransaction(txVoidedRaw.value, "Duplicado");
    expect(txVoided.ok).toBe(true);
    if (!txVoided.ok) return;

    const txs: Transaction[] = [
      txCardPurchase.value,
      txCardPayment.value,
      txTransfer.value,
      txAdjustment.value,
      txVoided.value,
      txIncome.value,
    ];

    const periodRes = createMonthPeriod(2026, 12);
    expect(periodRes.ok).toBe(true);
    if (!periodRes.ok) return;

    const agg = aggregatePeriod(periodRes.value, txs, categories, [], [
      { id: "r1", rateScaled: 250000, effectiveDate: "2026-01-01", source: "MANUAL" },
    ]);

    expect(agg.ok).toBe(true);
    if (agg.ok) {
      expect(agg.value.totals.totalExpenseHnlCents).toBe(50000); // SOLO la compra con tarjeta
      expect(agg.value.totals.totalIncomeHnlCents).toBe(1500000);
      expect(agg.value.totals.netCashFlowHnlCents).toBe(1450000);
      expect(agg.value.totals.totalCardPaymentsHnlCents).toBe(50000);
      expect(agg.value.totals.totalTransfersHnlCents).toBe(200000);
      expect(agg.value.totals.internalMovementsCount).toBe(2);
    }
  });
});
