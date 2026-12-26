import { describe, expect, it } from "vitest";
import { calculateCashFlowProjection, type PlannedMovement } from "./projection";

function makePlanned(overrides: Partial<PlannedMovement>): PlannedMovement {
  return {
    id: "pm-1",
    expectedDate: "2026-12-30",
    type: "INGRESO",
    amountCents: 100000,
    currency: "HNL",
    sourceAccountId: null,
    sourceCardId: null,
    destinationAccountId: "acc-bp",
    destinationCardId: null,
    categoryId: "cat-1",
    description: "Proyectado",
    includeInAvailable: false,
    recurrence: "NINGUNA",
    status: "PENDIENTE",
    confirmedTransactionId: null,
    ...overrides,
  };
}

describe("projection", () => {
  it("proyecta posición neta sumando ingresos, restando gastos, excluyendo posteriores a targetDate y sin doble conteo", () => {
    const items: PlannedMovement[] = [
      // Ya incluido en disponible -> suma al starting efectivo, NO se suma dos veces
      makePlanned({
        id: "pm-incl",
        expectedDate: "2026-12-30",
        type: "INGRESO",
        amountCents: 500000, // +L 5,000
        includeInAvailable: true,
        description: "Quincena incluida",
      }),
      // Gasto futuro el 28-Dic -> baja posición neta a negativo
      makePlanned({
        id: "pm-gasto",
        expectedDate: "2026-12-28",
        type: "GASTO",
        amountCents: 700000, // -L 7,000
        sourceAccountId: "acc-bp",
        destinationAccountId: null,
        description: "Alquiler",
      }),
      // Pago tarjeta futuro el 31-Dic -> efecto 0 sobre posición neta
      makePlanned({
        id: "pm-pay",
        expectedDate: "2026-12-31",
        type: "PAGO_TARJETA",
        amountCents: 300000,
        sourceAccountId: "acc-bp",
        destinationAccountId: null,
        destinationCardId: "card-bac1",
        categoryId: null,
        description: "Pago BAC1",
      }),
      // Ingreso futuro el 6-Ene -> sube posición neta a positivo
      makePlanned({
        id: "pm-ing",
        expectedDate: "2027-01-06",
        type: "INGRESO",
        amountCents: 1000000, // +L 10,000
        description: "Cobro cliente",
      }),
      // Posterior a targetDate (10-Ene) -> excluido
      makePlanned({
        id: "pm-after",
        expectedDate: "2027-01-10",
        type: "INGRESO",
        amountCents: 999999,
        description: "Fuera de rango",
      }),
      // Cancelado -> excluido
      makePlanned({
        id: "pm-cancel",
        expectedDate: "2026-12-29",
        type: "GASTO",
        amountCents: 500000,
        status: "CANCELADO",
        description: "Cancelado",
      }),
      // Vencido sin confirmar (22-Dic < hoy 26-Dic) -> reportado aparte
      makePlanned({
        id: "pm-overdue",
        expectedDate: "2026-12-22",
        type: "GASTO",
        amountCents: 85000,
        sourceAccountId: "acc-bp",
        destinationAccountId: null,
        description: "Internet vencido",
      }),
    ];

    const res = calculateCashFlowProjection(items, {
      referenceDate: "2026-12-26",
      targetDate: "2027-01-06",
      currentNetPositionHnlCents: 100000, // +L 1,000 actual
      exchangeRateScaled: 250000,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const p = res.value;
    // Starting efectivo = 1,000 + 5,000 (incluido) = 6,000
    expect(p.includedInAvailableHnlCents).toBe(500000);
    expect(p.effectiveStartingNetPositionHnlCents).toBe(600000);
    // El 28-Dic: 6,000 - 7,000 = -1,000 (punto más bajo, negativo!)
    expect(p.everNegative).toBe(true);
    expect(p.lowestPoint.date).toBe("2026-12-28");
    expect(p.lowestPoint.projectedNetPositionHnlCents).toBe(-100000);
    // El 31-Dic: pago de tarjeta no cambia (-1,000)
    const dec31 = p.timeline.find((pt) => pt.date === "2026-12-31");
    expect(dec31?.projectedNetPositionHnlCents).toBe(-100000);
    // El 6-Ene: -1,000 + 10,000 = +9,000
    expect(p.projectedNetPositionHnlCents).toBe(900000);
    // Vencido sin confirmar separado
    expect(p.overdueUnconfirmedItems).toHaveLength(1);
    expect(p.overdueUnconfirmedItems[0]?.sourcePlannedId).toBe("pm-overdue");
    // Línea de tiempo diaria desde 26-Dic hasta 6-Ene = 12 días
    expect(p.timeline).toHaveLength(12);
  });

  it("maneja proyectados en USD, includeOverdueInProjection y errores de validación de fechas y campos", () => {
    const usdPlanned = makePlanned({
      id: "pm-usd",
      expectedDate: "2026-12-27",
      type: "GASTO",
      amountCents: 10000, // $100 -> -L 2,500
      currency: "USD",
      sourceCardId: "card-1",
      destinationAccountId: null,
      description: "Suscripción USD",
    });
    const overdue = makePlanned({
      id: "pm-ov",
      expectedDate: "2026-12-24",
      type: "GASTO",
      amountCents: 50000,
      sourceAccountId: "acc-1",
      destinationAccountId: null,
      description: "Vencido",
    });

    const res = calculateCashFlowProjection([usdPlanned, overdue], {
      referenceDate: "2026-12-26",
      targetDate: "2026-12-28",
      currentNetPositionHnlCents: 500000,
      exchangeRateScaled: 250000,
      includeOverdueInProjection: true,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.projectedNetPositionHnlCents).toBe(200000); // 5,000 - 500 - 2,500
    }

    const badRange = calculateCashFlowProjection([], {
      referenceDate: "2026-12-26",
      targetDate: "2026-12-20",
      currentNetPositionHnlCents: 0,
      exchangeRateScaled: 250000,
    });
    expect(badRange.ok).toBe(false);

    const badDates = calculateCashFlowProjection([], {
      referenceDate: "bad",
      targetDate: "2026-12-28",
      currentNetPositionHnlCents: 0,
      exchangeRateScaled: 250000,
    });
    expect(badDates.ok).toBe(false);
  });
});
