import { describe, expect, it } from "vitest";
import {
  MAX_CARD_DESCRIPTION_LENGTH,
  validateCardReminderSettings,
  validateCreditCardInput,
} from "./credit-card";

describe("credit-card", () => {
  it("acepta días de corte y pago válidos (1 y 31) y aplica valores por defecto de recordatorios", () => {
    const res = validateCreditCardInput({
      id: "card-1",
      name: "BAC1",
      bank: "BAC",
      description: "Visa clásica, uso diario",
      initialDebtHnlCents: 150000,
      initialDebtUsdCents: 2500,
      initialBalanceDate: "2026-12-01",
      statementDay: 1,
      paymentDueDay: 31,
      aliases: ["bac1", "BAC1", "bac uno"],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.statementDay).toBe(1);
      expect(res.value.paymentDueDay).toBe(31);
      expect(res.value.remindersEnabled).toBe(true);
      expect(res.value.reminderDaysBefore).toBeNull();
      expect(res.value.reminderForPayment).toBe(true);
      expect(res.value.reminderForStatement).toBe(false);
      expect(res.value.aliases).toEqual(["bac1", "bac uno"]);
    }
  });

  it("rechaza días de corte y pago 0, 32 y decimales", () => {
    const r0 = validateCreditCardInput({
      id: "c",
      name: "BAC",
      bank: "BAC",
      initialDebtHnlCents: 0,
      initialDebtUsdCents: 0,
      initialBalanceDate: "2026-12-01",
      statementDay: 0,
      paymentDueDay: 32,
    });
    expect(r0.ok).toBe(false);
    if (!r0.ok) {
      expect(r0.error.filter((e) => e.code === "INVALID_DAY_OF_MONTH")).toHaveLength(2);
    }

    const rDec = validateCreditCardInput({
      id: "c",
      name: "BAC",
      bank: "BAC",
      initialDebtHnlCents: 0,
      initialDebtUsdCents: 0,
      initialBalanceDate: "2026-12-01",
      statementDay: 15.5,
      paymentDueDay: 20.1,
    });
    expect(rDec.ok).toBe(false);
  });

  it("valida largo máximo de descripción y días de anticipación sin repetidos (0..30)", () => {
    const longDesc = "a".repeat(MAX_CARD_DESCRIPTION_LENGTH + 1);
    const res = validateCreditCardInput({
      id: "c",
      name: "BAC",
      bank: "BAC",
      description: longDesc,
      initialDebtHnlCents: 0,
      initialDebtUsdCents: 0,
      initialBalanceDate: "2026-12-01",
      reminderDaysBefore: [5, 5, -1, 31, 2.5],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.some((e) => e.code === "DESCRIPTION_TOO_LONG")).toBe(true);
      expect(res.error.filter((e) => e.code === "INVALID_REMINDER_DAYS").length).toBeGreaterThanOrEqual(4);
    }

    const validSettings = validateCardReminderSettings({
      remindersEnabled: true,
      reminderDaysBefore: [1, 7, 3, 0],
      reminderForStatement: true,
      reminderForPayment: true,
    });
    expect(validSettings.ok).toBe(true);
    if (validSettings.ok) {
      expect(validSettings.value.reminderDaysBefore).toEqual([7, 3, 1, 0]);
    }

    const badSettings = validateCardReminderSettings({
      remindersEnabled: true,
      reminderDaysBefore: [-1],
      reminderForStatement: false,
      reminderForPayment: true,
    });
    expect(badSettings.ok).toBe(false);

    const badCard = validateCreditCardInput({
      id: "bad",
      name: "  ",
      bank: "",
      initialDebtHnlCents: 1.5,
      initialDebtUsdCents: 2.5,
      initialBalanceDate: "bad",
      creditLimitHnlCents: -100,
      creditLimitUsdCents: -50,
    });
    expect(badCard.ok).toBe(false);
    if (!badCard.ok) expect(badCard.error.length).toBeGreaterThanOrEqual(7);
  });
});
