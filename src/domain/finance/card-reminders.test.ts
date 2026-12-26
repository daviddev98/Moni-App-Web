import { describe, expect, it } from "vitest";
import {
  DEFAULT_GLOBAL_REMINDER_CONFIG,
  evaluateAllCardReminders,
  evaluateCardReminder,
  type CardBalanceSnapshot,
} from "./card-reminders";
import type { CreditCard } from "./credit-card";
import { validateTransactionInput } from "./transaction";

function makeCard(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: "card-1",
    name: "BAC1",
    bank: "BAC",
    description: "Visa uso diario",
    initialDebtHnlCents: 100000,
    initialDebtUsdCents: 0,
    initialBalanceDate: "2026-12-01",
    statementDay: 15,
    paymentDueDay: 29,
    remindersEnabled: true,
    reminderDaysBefore: null,
    reminderForStatement: false,
    reminderForPayment: true,
    creditLimitHnlCents: null,
    creditLimitUsdCents: null,
    archived: false,
    aliases: [],
    ...overrides,
  };
}

describe("card-reminders", () => {
  it("evalúa estados Al día, Corte próximo, Pago próximo, Vence hoy y Vencido con días restantes y saldo a cubrir", () => {
    const ref = "2026-12-26";

    // Pago próximo en 3 días (29-Dic)
    const upcomingPay = evaluateCardReminder(
      makeCard({ id: "c-pay", paymentDueDay: 29, statementDay: 10 }),
      { cardId: "c-pay", debtHnlCents: 150000, debtUsdCents: 2500 },
      [],
      ref
    );
    expect(upcomingPay.status).toBe("PAGO_PROXIMO");
    expect(upcomingPay.daysUntilNextPayment).toBe(3);
    expect(upcomingPay.amountToCoverHnlCents).toBe(150000);
    expect(upcomingPay.amountToCoverUsdCents).toBe(2500);

    // Vence hoy (26-Dic)
    const dueToday = evaluateCardReminder(
      makeCard({ id: "c-today", paymentDueDay: 26, statementDay: 5 }),
      { cardId: "c-today", debtHnlCents: 50000, debtUsdCents: 0 },
      [],
      ref
    );
    expect(dueToday.status).toBe("VENCE_HOY");
    expect(dueToday.daysUntilNextPayment).toBe(0);

    // Corte próximo (28-Dic, 2 días) con recordatorio de corte activado y pago lejano (15-Ene)
    const upcomingStmt = evaluateCardReminder(
      makeCard({
        id: "c-stmt",
        statementDay: 28,
        paymentDueDay: 15,
        reminderForStatement: true,
        reminderForPayment: false,
      }),
      { cardId: "c-stmt", debtHnlCents: 0, debtUsdCents: 0 },
      [],
      ref
    );
    expect(upcomingStmt.status).toBe("CORTE_PROXIMO");
    expect(upcomingStmt.daysUntilNextStatement).toBe(2);

    // Vencido (pago era el 22-Dic, sin pago registrado y saldo > 0)
    const overdue = evaluateCardReminder(
      makeCard({ id: "c-over", paymentDueDay: 22, statementDay: 5 }),
      { cardId: "c-over", debtHnlCents: 0, debtUsdCents: 3500 }, // Solo USD > 0
      [],
      ref
    );
    expect(overdue.status).toBe("VENCIDO");
    expect(overdue.events[0]?.daysRemaining).toBe(-4);

    // Al día (pago el 15-Ene, fuera de ventana [5,3,1], sin pago vencido posterior a initialBalanceDate)
    const okCard = evaluateCardReminder(
      makeCard({
        id: "c-ok",
        initialBalanceDate: "2026-12-20",
        paymentDueDay: 15,
        statementDay: 2,
      }),
      { cardId: "c-ok", debtHnlCents: 100000, debtUsdCents: 0 },
      [],
      ref
    );
    expect(okCard.status).toBe("AL_DIA");
  });

  it("suprime Vencido y Pago próximo cuando la deuda es 0 o saldo a favor en ambas monedas", () => {
    const ref = "2026-12-26";
    const card = makeCard({ id: "c-zero", paymentDueDay: 22, statementDay: 5 });

    const zeroRes = evaluateCardReminder(
      card,
      { cardId: "c-zero", debtHnlCents: 0, debtUsdCents: 0 },
      [],
      ref
    );
    expect(zeroRes.status).toBe("AL_DIA");
    expect(zeroRes.events).toHaveLength(0);

    const creditBalanceRes = evaluateCardReminder(
      card,
      { cardId: "c-zero", debtHnlCents: -5000, debtUsdCents: 0 },
      [],
      ref
    );
    expect(creditBalanceRes.status).toBe("AL_DIA");
    expect(creditBalanceRes.amountToCoverHnlCents).toBe(0);
    expect(creditBalanceRes.events).toHaveLength(0);
  });

  it("quita el estado Vencido si existe un PAGO_TARJETA registrado desde la fecha límite", () => {
    const ref = "2026-12-26";
    const card = makeCard({ id: "c-paid", paymentDueDay: 22, statementDay: 5 });
    const payTx = validateTransactionInput({
      id: "tx-pay",
      date: "2026-12-23",
      type: "PAGO_TARJETA",
      amountCents: 50000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      destinationCardId: "c-paid",
      description: "Pago tarjeta",
    });
    expect(payTx.ok).toBe(true);
    if (!payTx.ok) return;

    const res = evaluateCardReminder(
      card,
      { cardId: "c-paid", debtHnlCents: 20000, debtUsdCents: 0 },
      [payTx.value],
      ref
    );
    expect(res.status).toBe("AL_DIA");
    expect(res.events).toHaveLength(0);
  });

  it("respeta remindersEnabled=false, días personalizados, prioridad al coincidir corte y pago, excluye archivadas y ordena por fecha", () => {
    const ref = "2026-12-26";

    const disabledCard = makeCard({
      id: "c-off",
      name: "OFF",
      paymentDueDay: 27,
      remindersEnabled: false,
    });
    const archivedCard = makeCard({
      id: "c-arch",
      name: "ARCH",
      paymentDueDay: 27,
      archived: true,
    });
    const bothCard = makeCard({
      id: "c-both",
      name: "BOTH",
      statementDay: 29,
      paymentDueDay: 28,
      reminderForStatement: true,
      reminderForPayment: true,
      reminderDaysBefore: [4, 2],
    });
    const overdueCard = makeCard({
      id: "c-late",
      name: "LATE",
      paymentDueDay: 24,
      statementDay: 5,
    });

    const balances = new Map<string, CardBalanceSnapshot>([
      ["c-off", { cardId: "c-off", debtHnlCents: 100000, debtUsdCents: 0 }],
      ["c-arch", { cardId: "c-arch", debtHnlCents: 100000, debtUsdCents: 0 }],
      ["c-both", { cardId: "c-both", debtHnlCents: 80000, debtUsdCents: 0 }],
      ["c-late", { cardId: "c-late", debtHnlCents: 40000, debtUsdCents: 0 }],
    ]);

    const summary = evaluateAllCardReminders(
      [disabledCard, archivedCard, bothCard, overdueCard],
      balances,
      [],
      ref,
      DEFAULT_GLOBAL_REMINDER_CONFIG
    );

    // Archivada excluida
    expect(summary.evaluations.map((e) => e.cardId)).not.toContain("c-arch");
    // Desactivada -> SIN_RECORDATORIOS pero mantiene fechas
    const offEval = summary.evaluations.find((e) => e.cardId === "c-off");
    expect(offEval?.status).toBe("SIN_RECORDATORIOS");
    expect(offEval?.nextPaymentDueDate).toBe("2026-12-27");

    // Coinciden corte y pago -> prioridad PAGO_PROXIMO > CORTE_PROXIMO y ambos eventos presentes
    const bothEval = summary.evaluations.find((e) => e.cardId === "c-both");
    expect(bothEval?.status).toBe("PAGO_PROXIMO");
    expect(bothEval?.events).toHaveLength(2);

    // Lista de próximos eventos ordenada por fecha ascendente: 24-Dic (vencido), 28-Dic (pago), 29-Dic (corte)
    expect(summary.upcomingEvents.map((e) => e.eventDate)).toEqual([
      "2026-12-24",
      "2026-12-28",
      "2026-12-29",
    ]);
    expect(summary.overdueCount).toBe(1);
    expect(summary.upcomingCount).toBe(2);
  });
});
