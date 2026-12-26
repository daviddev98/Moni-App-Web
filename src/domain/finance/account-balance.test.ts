import { describe, expect, it } from "vitest";
import { validateAccountInput, type Account } from "./account";
import { calculateAccountBalance } from "./balance-calculator";
import type { Transaction } from "./transaction";

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: "acc-bp",
    name: "Banpaís",
    type: "AHORRO",
    institution: "Banpaís",
    currency: "HNL",
    initialBalanceCents: 100000, // L 1,000.00
    initialBalanceDate: "2026-12-01",
    includeInLiquidity: true,
    color: "#0f766e",
    archived: false,
    aliases: ["bp", "banpais"],
    ...overrides,
  };
}

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: "tx-1",
    date: "2026-12-05",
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
    description: "Mov",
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

describe("account-balance", () => {
  it("calcula saldo actual = inicial + ingresos - gastos - transferencias salientes - pagos de tarjeta + transferencias entrantes", () => {
    const bp = makeAccount({ initialBalanceCents: 100000 });
    const txs: Transaction[] = [
      makeTx({ id: "t1", type: "INGRESO", destinationAccountId: "acc-bp", amountCents: 50000 }),
      makeTx({ id: "t2", type: "GASTO", sourceAccountId: "acc-bp", amountCents: 20000 }),
      makeTx({
        id: "t3",
        type: "TRANSFERENCIA",
        sourceAccountId: "acc-bp",
        destinationAccountId: "acc-bac",
        amountCents: 15000,
      }),
      makeTx({
        id: "t4",
        type: "TRANSFERENCIA",
        sourceAccountId: "acc-atl",
        destinationAccountId: "acc-bp",
        amountCents: 5000,
      }),
      makeTx({
        id: "t5",
        type: "PAGO_TARJETA",
        sourceAccountId: "acc-bp",
        destinationCardId: "card-bac1",
        amountCents: 30000,
      }),
      makeTx({
        id: "t6",
        type: "RETIRO_EFECTIVO",
        sourceAccountId: "acc-bp",
        destinationAccountId: "acc-efe",
        amountCents: 10000,
      }),
      makeTx({
        id: "t7",
        type: "AJUSTE",
        sourceAccountId: "acc-bp",
        amountCents: 2500,
        adjustmentDirection: "INCREASE",
      }),
    ];

    // 100000 + 50000 - 20000 - 15000 + 5000 - 30000 - 10000 + 2500 = 82500
    const res = calculateAccountBalance(bp, txs);
    expect(res.balanceCents).toBe(82500);
    expect(res.currency).toBe("HNL");
  });

  it("ignora movimientos anteriores a la fecha del saldo inicial y movimientos anulados", () => {
    const bp = makeAccount({ initialBalanceCents: 100000, initialBalanceDate: "2026-12-10" });
    const txs: Transaction[] = [
      // Anterior -> ignorado
      makeTx({
        id: "old",
        date: "2026-12-09",
        type: "INGRESO",
        destinationAccountId: "acc-bp",
        amountCents: 99999,
      }),
      // Anulado -> ignorado
      makeTx({
        id: "voided",
        date: "2026-12-12",
        type: "GASTO",
        sourceAccountId: "acc-bp",
        amountCents: 50000,
        status: "ANULADO",
        voidReason: "Error",
      }),
      // Válido en fecha exacta del saldo inicial
      makeTx({
        id: "valid",
        date: "2026-12-10",
        type: "GASTO",
        sourceAccountId: "acc-bp",
        amountCents: 12000,
      }),
    ];

    expect(calculateAccountBalance(bp, txs).balanceCents).toBe(88000);
    // Con asOfDate anterior al movimiento
    expect(calculateAccountBalance(bp, txs, "2026-12-09").balanceCents).toBe(100000);
  });

  it("soporta cuenta en USD y validación de creación de cuentas", () => {
    const usdAcc = makeAccount({
      id: "acc-usd",
      name: "Ahorro USD",
      currency: "USD",
      initialBalanceCents: 50000, // $500.00
    });
    const txs: Transaction[] = [
      makeTx({
        id: "u1",
        type: "INGRESO",
        currency: "USD",
        destinationAccountId: "acc-usd",
        amountCents: 25000,
      }),
      makeTx({
        id: "u2",
        type: "GASTO",
        currency: "USD",
        sourceAccountId: "acc-usd",
        amountCents: 10000,
      }),
    ];
    const bal = calculateAccountBalance(usdAcc, txs);
    expect(bal).toEqual({ accountId: "acc-usd", currency: "USD", balanceCents: 65000 });

    const invalid = validateAccountInput({
      id: "x",
      name: "",
      type: "AHORRO",
      currency: "HNL",
      initialBalanceCents: 10.5,
      initialBalanceDate: "invalid",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error.length).toBeGreaterThanOrEqual(3);

    const longName = validateAccountInput({
      id: "x2",
      name: "A".repeat(85),
      type: "INVALID" as "AHORRO",
      currency: "EUR" as "HNL",
      initialBalanceCents: 100,
      initialBalanceDate: "2026-12-01",
    });
    expect(longName.ok).toBe(false);
  });
});
