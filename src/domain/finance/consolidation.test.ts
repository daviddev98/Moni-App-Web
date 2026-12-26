import { describe, expect, it } from "vitest";
import type { Account } from "./account";
import { consolidateFinances } from "./consolidation";
import type { CreditCard } from "./credit-card";

const accounts: Account[] = [
  {
    id: "acc-bac",
    name: "BAC",
    type: "AHORRO",
    institution: "BAC",
    currency: "HNL",
    initialBalanceCents: 500000, // L 5,000.00
    initialBalanceDate: "2026-12-01",
    includeInLiquidity: true,
    color: "#111",
    archived: false,
    aliases: ["bac"],
  },
  {
    id: "acc-usd",
    name: "Ahorro USD",
    type: "AHORRO",
    institution: "BAC",
    currency: "USD",
    initialBalanceCents: 20000, // $ 200.00 -> L 5,000.00 at 25.00
    initialBalanceDate: "2026-12-01",
    includeInLiquidity: true,
    color: "#222",
    archived: false,
    aliases: ["usd"],
  },
  {
    id: "acc-pts",
    name: "Puntos BAC",
    type: "PUNTOS",
    institution: "BAC",
    currency: "HNL",
    initialBalanceCents: 150000, // L 1,500.00
    initialBalanceDate: "2026-12-01",
    includeInLiquidity: true,
    color: "#333",
    archived: false,
    aliases: ["pts"],
  },
];

const cards: CreditCard[] = [
  {
    id: "card-1",
    name: "BAC1",
    bank: "BAC",
    description: "Uso diario",
    initialDebtHnlCents: 600000, // L 6,000.00
    initialDebtUsdCents: 10000, // $ 100.00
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
    aliases: ["bac1"],
  },
  {
    id: "card-2",
    name: "FIC1",
    bank: "Ficohsa",
    description: "Suscripciones",
    initialDebtHnlCents: 200000, // L 2,000.00
    initialDebtUsdCents: 10000, // $ 100.00
    initialBalanceDate: "2026-12-01",
    statementDay: 15,
    paymentDueDay: 28,
    remindersEnabled: true,
    reminderDaysBefore: null,
    reminderForStatement: false,
    reminderForPayment: true,
    creditLimitHnlCents: null,
    creditLimitUsdCents: null,
    archived: false,
    aliases: ["fic1"],
  },
];

describe("consolidation", () => {
  it("consolida liquidez con y sin puntos, cuentas USD, deuda bimoneda y posición neta positiva/negativa", () => {
    const withPoints = consolidateFinances(accounts, cards, [], {
      asOfDate: "2026-12-26",
      exchangeRateScaled: 250000, // L 25.00
      includePoints: true,
    });

    expect(withPoints.ok).toBe(true);
    if (withPoints.ok) {
      // Liquidez = 5,000 + 5,000 (USD) + 1,500 (pts) = L 11,500.00
      expect(withPoints.value.totalLiquidityHnlCents).toBe(1150000);
      // Deuda L = 8,000; Deuda $ = $200 = L 5,000 => Total = L 13,000.00
      expect(withPoints.value.totalCardDebtHnlPartCents).toBe(800000);
      expect(withPoints.value.totalCardDebtUsdCents).toBe(20000);
      expect(withPoints.value.totalCardDebtUsdInHnlCents).toBe(500000);
      expect(withPoints.value.totalCardDebtConsolidatedHnlCents).toBe(1300000);
      // Posición neta negativa: 11,500 - 13,000 = -L 1,500.00
      expect(withPoints.value.netPositionHnlCents).toBe(-150000);
      expect(withPoints.value.accounts).toHaveLength(3);
      expect(withPoints.value.cards).toHaveLength(2);
    }

    const withoutPoints = consolidateFinances(accounts, cards, [], {
      asOfDate: "2026-12-26",
      exchangeRateScaled: 250000,
      includePoints: false,
    });
    expect(withoutPoints.ok).toBe(true);
    if (withoutPoints.ok) {
      expect(withoutPoints.value.totalLiquidityHnlCents).toBe(1000000);
      expect(withoutPoints.value.netPositionHnlCents).toBe(-300000);
    }

    // Posición neta positiva (sin tarjetas)
    const positive = consolidateFinances(accounts, [], [], {
      asOfDate: "2026-12-26",
      exchangeRateScaled: 250000,
    });
    expect(positive.ok && positive.value.netPositionHnlCents).toBe(1150000);

    // Usando exchangeRates array y omitiendo archivadas
    const withArchived = consolidateFinances(
      [...accounts, { ...accounts[0]!, id: "acc-arch", archived: true }],
      [...cards, { ...cards[0]!, id: "card-arch", archived: true }],
      [],
      {
        asOfDate: "2026-12-26",
        exchangeRates: [{ id: "r1", rateScaled: 250000, effectiveDate: "2026-12-01", source: "MANUAL" }],
      }
    );
    expect(withArchived.ok).toBe(true);
    if (withArchived.ok) {
      expect(withArchived.value.accounts).toHaveLength(3);
      expect(withArchived.value.cards).toHaveLength(2);
    }

    // Sin tasa disponible -> error
    const noRate = consolidateFinances(accounts, cards, [], {
      asOfDate: "2026-12-26",
      exchangeRates: [],
    });
    expect(noRate.ok).toBe(false);
  });
});
