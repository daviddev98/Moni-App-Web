import { describe, expect, it } from "vitest";
import type { Account } from "./account";
import type { CreditCard } from "./credit-card";
import { buildPositionSheet } from "./position-sheet";
import type { PlannedMovement } from "./projection";

describe("position-sheet", () => {
  it("arma la hoja de posición estilo cuaderno con disponible, ingresos incluidos, tarjetas bimoneda y proyección", () => {
    const accounts: Account[] = [
      {
        id: "bac",
        name: "BAC",
        type: "AHORRO",
        institution: "BAC",
        currency: "HNL",
        initialBalanceCents: 1200000, // L 12,000
        initialBalanceDate: "2026-12-01",
        includeInLiquidity: true,
        color: "#000",
        archived: false,
        aliases: [],
      },
      {
        id: "efe",
        name: "Efectivo",
        type: "EFECTIVO",
        institution: null,
        currency: "HNL",
        initialBalanceCents: 250000, // L 2,500
        initialBalanceDate: "2026-12-01",
        includeInLiquidity: true,
        color: "#000",
        archived: false,
        aliases: [],
      },
      {
        id: "pts",
        name: "Puntos BAC",
        type: "PUNTOS",
        institution: "BAC",
        currency: "HNL",
        initialBalanceCents: 150000, // L 1,500
        initialBalanceDate: "2026-12-01",
        includeInLiquidity: true,
        color: "#000",
        archived: false,
        aliases: [],
      },
    ];

    const cards: CreditCard[] = [
      {
        id: "bac1",
        name: "BAC1",
        bank: "BAC",
        description: "Visa",
        initialDebtHnlCents: 2000000, // L 20,000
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
      },
      {
        id: "fic1",
        name: "FIC1",
        bank: "Ficohsa",
        description: "Mastercard",
        initialDebtHnlCents: 500000, // L 5,000
        initialDebtUsdCents: 20000, // $ 200
        initialBalanceDate: "2026-12-01",
        statementDay: 15,
        paymentDueDay: 30,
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

    const planned: PlannedMovement[] = [
      {
        id: "pm-quincena",
        expectedDate: "2026-12-30",
        type: "INGRESO",
        amountCents: 1400000, // L 14,000 incluida en disponible
        currency: "HNL",
        sourceAccountId: null,
        sourceCardId: null,
        destinationAccountId: "bac",
        destinationCardId: null,
        categoryId: "cat-sal",
        description: "Quincena 30-Dic",
        includeInAvailable: true,
        recurrence: "NINGUNA",
        status: "PENDIENTE",
        confirmedTransactionId: null,
      },
      {
        id: "pm-cliente",
        expectedDate: "2027-01-06",
        type: "INGRESO",
        amountCents: 1800000, // L 18,000 futuro
        currency: "HNL",
        sourceAccountId: null,
        sourceCardId: null,
        destinationAccountId: "bac",
        destinationCardId: null,
        categoryId: "cat-cli",
        description: "Pago cliente 6-Ene",
        includeInAvailable: false,
        recurrence: "NINGUNA",
        status: "PENDIENTE",
        confirmedTransactionId: null,
      },
    ];

    const res = buildPositionSheet(accounts, cards, [], planned, {
      referenceDate: "2026-12-26",
      targetDate: "2027-01-06",
      exchangeRateScaled: 250000, // L 25.00
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      const sheet = res.value;
      // Cuentas: 12,000 + 2,500 + 1,500 = 16,000
      expect(sheet.totalLiquidAccountsHnlCents).toBe(1600000);
      // Esperado incluido: 14,000 -> Total disponible = 30,000
      expect(sheet.totalExpectedIncludedHnlCents).toBe(1400000);
      expect(sheet.totalAvailableHnlCents).toBe(3000000);
      // Tarjetas: L 25,000 + ($300 * 25 = L 7,500) = L 32,500
      expect(sheet.subtotalCardsHnlCents).toBe(2500000);
      expect(sheet.subtotalCardsUsdCents).toBe(30000);
      expect(sheet.subtotalCardsUsdInHnlCents).toBe(750000);
      expect(sheet.totalConsolidatedDebtHnlCents).toBe(3250000);
      // Posición neta = 30,000 - 32,500 = -2,500
      expect(sheet.netPositionHnlCents).toBe(-250000);
      expect(sheet.isNetPositionNegative).toBe(true);
      // Proyectado al 6-Ene = -2,500 + 18,000 = +15,500
      expect(sheet.projectedNetPositionHnlCents).toBe(1550000);
      expect(sheet.isProjectedNegative).toBe(false);
    }

    // Errores propagados: sin tasa de cambio y targetDate < referenceDate
    const noRate = buildPositionSheet(accounts, cards, [], planned, {
      referenceDate: "2026-12-26",
      targetDate: "2027-01-06",
      exchangeRates: [],
    });
    expect(noRate.ok).toBe(false);

    const badTarget = buildPositionSheet(accounts, cards, [], planned, {
      referenceDate: "2026-12-26",
      targetDate: "2026-12-20",
      exchangeRateScaled: 250000,
    });
    expect(badTarget.ok).toBe(false);
  });
});
