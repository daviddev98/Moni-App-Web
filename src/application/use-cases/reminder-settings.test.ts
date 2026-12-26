import { describe, expect, it } from "vitest";
import { createInMemoryMoniDeps } from "@/infrastructure/db/in-memory-repositories";
import {
  configurarRecordatoriosGlobales,
  configurarRecordatoriosTarjeta,
  crearTarjeta,
  obtenerRecordatoriosTarjetas,
} from "./card-use-cases";

describe("reminder-settings (casos de uso)", () => {
  it("configura recordatorios por tarjeta y globales, rechaza inválidos acumulando errores y registra en bitácora", async () => {
    const deps = createInMemoryMoniDeps({ today: "2026-12-26" });

    const cardRes = await crearTarjeta(deps, {
      name: "BAC1",
      bank: "BAC",
      description: "Visa personal",
      initialDebtHnlCents: 150000,
      initialDebtUsdCents: 0,
      initialBalanceDate: "2026-12-01",
      statementDay: 28,
      paymentDueDay: 30,
    });
    expect(cardRes.ok).toBe(true);
    if (!cardRes.ok) return;

    // Valores inválidos acumulados (duplicados y fuera de rango)
    const badCardRem = await configurarRecordatoriosTarjeta(deps, cardRes.value.id, {
      remindersEnabled: true,
      reminderDaysBefore: [5, 5, -2, 45],
      reminderForStatement: true,
      reminderForPayment: true,
    });
    expect(badCardRem.ok).toBe(false);
    if (!badCardRem.ok) {
      expect(badCardRem.error.length).toBeGreaterThanOrEqual(3);
      expect(badCardRem.error.every((e) => e.code === "INVALID_REMINDER_DAYS")).toBe(true);
    }

    // Valores válidos por tarjeta
    const goodCardRem = await configurarRecordatoriosTarjeta(deps, cardRes.value.id, {
      remindersEnabled: true,
      reminderDaysBefore: [1, 7, 3],
      reminderForStatement: true,
      reminderForPayment: true,
    });
    expect(goodCardRem.ok).toBe(true);
    if (goodCardRem.ok) {
      expect(goodCardRem.value.reminderDaysBefore).toEqual([7, 3, 1]);
      expect(goodCardRem.value.reminderForStatement).toBe(true);
    }

    // Configurar globales inválidos -> rechazado
    const badGlobal = await configurarRecordatoriosGlobales(deps, {
      enabled: true,
      reminderDaysBefore: [3, 3, 99],
      reminderForStatement: false,
      reminderForPayment: true,
    });
    expect(badGlobal.ok).toBe(false);

    // Configurar globales válidos
    const goodGlobal = await configurarRecordatoriosGlobales(deps, {
      enabled: true,
      reminderDaysBefore: [10, 5, 1],
      reminderForStatement: true,
      reminderForPayment: true,
    });
    expect(goodGlobal.ok).toBe(true);

    // Evaluar recordatorios de tarjetas
    const summary = await obtenerRecordatoriosTarjetas(deps);
    expect(summary.evaluations).toHaveLength(1);
    expect(summary.upcomingEvents.length).toBe(2); // Corte (28-Dic) y Pago (30-Dic)

    // Verificar bitácora
    const logs = await deps.audit.listAllOrdered();
    expect(logs.map((l) => l.type)).toContain("CARD_REMINDERS_UPDATED");
    expect(logs.map((l) => l.type)).toContain("GLOBAL_REMINDERS_UPDATED");
  });
});
