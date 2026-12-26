import { compareDates, daysBetween, type CalendarDate } from "../shared/dates";
import { computeCardCycleDates } from "./card-cycle";
import { DEFAULT_REMINDER_DAYS_BEFORE, type CreditCard } from "./credit-card";
import type { Transaction } from "./transaction";

export type CardReminderStatus =
  | "VENCIDO"
  | "VENCE_HOY"
  | "PAGO_PROXIMO"
  | "CORTE_PROXIMO"
  | "AL_DIA"
  | "SIN_RECORDATORIOS";

export type CardReminderEventType = "PAGO" | "CORTE";

export interface GlobalReminderConfig {
  readonly enabled: boolean;
  readonly reminderDaysBefore: readonly number[];
  readonly reminderForStatement: boolean;
  readonly reminderForPayment: boolean;
}

export const DEFAULT_GLOBAL_REMINDER_CONFIG: GlobalReminderConfig = {
  enabled: true,
  reminderDaysBefore: DEFAULT_REMINDER_DAYS_BEFORE,
  reminderForStatement: false,
  reminderForPayment: true,
};

export interface CardBalanceSnapshot {
  readonly cardId: string;
  readonly debtHnlCents: number;
  readonly debtUsdCents: number;
}

export interface CardReminderEvent {
  readonly cardId: string;
  readonly cardName: string;
  readonly cardDescription: string | null;
  readonly eventType: CardReminderEventType;
  readonly status: Exclude<CardReminderStatus, "AL_DIA" | "SIN_RECORDATORIOS">;
  readonly eventDate: CalendarDate;
  readonly daysRemaining: number; // negative when overdue, 0 when today, >0 upcoming
  readonly amountToCoverHnlCents: number;
  readonly amountToCoverUsdCents: number;
}

export interface CardReminderEvaluation {
  readonly cardId: string;
  readonly cardName: string;
  readonly cardDescription: string | null;
  readonly status: CardReminderStatus;
  readonly statusLabel: string;
  readonly nextStatementDate: CalendarDate | null;
  readonly nextPaymentDueDate: CalendarDate | null;
  readonly paymentDueDateForNextStatement: CalendarDate | null;
  readonly daysUntilNextStatement: number | null;
  readonly daysUntilNextPayment: number | null;
  readonly amountToCoverHnlCents: number;
  readonly amountToCoverUsdCents: number;
  readonly hasDebtToCover: boolean;
  readonly remindersActive: boolean;
  readonly events: readonly CardReminderEvent[];
}

const STATUS_PRIORITY: Record<CardReminderStatus, number> = {
  VENCIDO: 5,
  VENCE_HOY: 4,
  PAGO_PROXIMO: 3,
  CORTE_PROXIMO: 2,
  AL_DIA: 1,
  SIN_RECORDATORIOS: 0,
};

export const CARD_REMINDER_STATUS_LABELS: Record<CardReminderStatus, string> = {
  VENCIDO: "Vencido",
  VENCE_HOY: "Vence hoy",
  PAGO_PROXIMO: "Pago próximo",
  CORTE_PROXIMO: "Corte próximo",
  AL_DIA: "Al día",
  SIN_RECORDATORIOS: "Sin recordatorios",
};

function hasCardPaymentOnOrAfter(
  cardId: string,
  sinceDate: CalendarDate,
  referenceDate: CalendarDate,
  transactions: readonly Transaction[]
): boolean {
  return transactions.some(
    (tx) =>
      tx.status === "ACTIVO" &&
      tx.type === "PAGO_TARJETA" &&
      tx.destinationCardId === cardId &&
      compareDates(tx.date, sinceDate) >= 0 &&
      compareDates(tx.date, referenceDate) <= 0
  );
}

export function evaluateCardReminder(
  card: CreditCard,
  balance: CardBalanceSnapshot,
  transactions: readonly Transaction[],
  referenceDate: CalendarDate,
  globalConfig: GlobalReminderConfig = DEFAULT_GLOBAL_REMINDER_CONFIG
): CardReminderEvaluation {
  const cycle = computeCardCycleDates(card.statementDay, card.paymentDueDay, referenceDate);

  const amountToCoverHnlCents = Math.max(0, balance.debtHnlCents);
  const amountToCoverUsdCents = Math.max(0, balance.debtUsdCents);
  const hasDebtToCover = amountToCoverHnlCents > 0 || amountToCoverUsdCents > 0;

  const daysUntilNextStatement =
    cycle.nextStatementDate !== null ? daysBetween(referenceDate, cycle.nextStatementDate) : null;
  const daysUntilNextPayment =
    cycle.nextPaymentDueDate !== null ? daysBetween(referenceDate, cycle.nextPaymentDueDate) : null;

  const hasAnyDate = card.statementDay !== null || card.paymentDueDay !== null;
  const remindersActive = globalConfig.enabled && card.remindersEnabled && hasAnyDate;

  if (!remindersActive) {
    return {
      cardId: card.id,
      cardName: card.name,
      cardDescription: card.description,
      status: "SIN_RECORDATORIOS",
      statusLabel: CARD_REMINDER_STATUS_LABELS.SIN_RECORDATORIOS,
      nextStatementDate: cycle.nextStatementDate,
      nextPaymentDueDate: cycle.nextPaymentDueDate,
      paymentDueDateForNextStatement: cycle.paymentDueDateForNextStatement,
      daysUntilNextStatement,
      daysUntilNextPayment,
      amountToCoverHnlCents,
      amountToCoverUsdCents,
      hasDebtToCover,
      remindersActive: false,
      events: [],
    };
  }

  const effectiveDaysBefore = card.reminderDaysBefore ?? globalConfig.reminderDaysBefore;
  const maxWindow =
    effectiveDaysBefore.length > 0 ? Math.max(...effectiveDaysBefore) : -1;

  const notifyPayment = card.reminderForPayment && globalConfig.reminderForPayment;
  const notifyStatement = card.reminderForStatement || globalConfig.reminderForStatement;
  // Wait: per-card flags override when card explicitly enables/disables statement vs payment.
  // Let's honor card.reminderForPayment and card.reminderForStatement directly when card reminders are enabled!
  const effectiveNotifyPayment = card.reminderForPayment;
  const effectiveNotifyStatement = card.reminderForStatement;
  void notifyPayment;
  void notifyStatement;

  const events: CardReminderEvent[] = [];

  // 1) Payment reminders (suppressed when debt <= 0 in both currencies)
  if (effectiveNotifyPayment && card.paymentDueDay !== null && hasDebtToCover) {
    // Check overdue on last past due date (no PAGO_TARJETA recorded since that due date)
    if (
      cycle.lastPastPaymentDueDate !== null &&
      compareDates(cycle.lastPastPaymentDueDate, card.initialBalanceDate) >= 0 &&
      !hasCardPaymentOnOrAfter(card.id, cycle.lastPastPaymentDueDate, referenceDate, transactions)
    ) {
      events.push({
        cardId: card.id,
        cardName: card.name,
        cardDescription: card.description,
        eventType: "PAGO",
        status: "VENCIDO",
        eventDate: cycle.lastPastPaymentDueDate,
        daysRemaining: daysBetween(referenceDate, cycle.lastPastPaymentDueDate),
        amountToCoverHnlCents,
        amountToCoverUsdCents,
      });
    }

    if (cycle.nextPaymentDueDate !== null && daysUntilNextPayment !== null) {
      if (daysUntilNextPayment === 0) {
        events.push({
          cardId: card.id,
          cardName: card.name,
          cardDescription: card.description,
          eventType: "PAGO",
          status: "VENCE_HOY",
          eventDate: cycle.nextPaymentDueDate,
          daysRemaining: 0,
          amountToCoverHnlCents,
          amountToCoverUsdCents,
        });
      } else if (
        maxWindow >= 0 &&
        daysUntilNextPayment > 0 &&
        (effectiveDaysBefore.includes(daysUntilNextPayment) || daysUntilNextPayment <= maxWindow)
      ) {
        events.push({
          cardId: card.id,
          cardName: card.name,
          cardDescription: card.description,
          eventType: "PAGO",
          status: "PAGO_PROXIMO",
          eventDate: cycle.nextPaymentDueDate,
          daysRemaining: daysUntilNextPayment,
          amountToCoverHnlCents,
          amountToCoverUsdCents,
        });
      }
    }
  }

  // 2) Statement reminders (can still show even if balance is 0 when enabled)
  if (
    effectiveNotifyStatement &&
    card.statementDay !== null &&
    cycle.nextStatementDate !== null &&
    daysUntilNextStatement !== null
  ) {
    if (daysUntilNextStatement === 0) {
      events.push({
        cardId: card.id,
        cardName: card.name,
        cardDescription: card.description,
        eventType: "CORTE",
        status: "VENCE_HOY",
        eventDate: cycle.nextStatementDate,
        daysRemaining: 0,
        amountToCoverHnlCents,
        amountToCoverUsdCents,
      });
    } else if (
      maxWindow >= 0 &&
      daysUntilNextStatement > 0 &&
      (effectiveDaysBefore.includes(daysUntilNextStatement) || daysUntilNextStatement <= maxWindow)
    ) {
      events.push({
        cardId: card.id,
        cardName: card.name,
        cardDescription: card.description,
        eventType: "CORTE",
        status: "CORTE_PROXIMO",
        eventDate: cycle.nextStatementDate,
        daysRemaining: daysUntilNextStatement,
        amountToCoverHnlCents,
        amountToCoverUsdCents,
      });
    }
  }

  let primaryStatus: CardReminderStatus = "AL_DIA";
  for (const ev of events) {
    if (STATUS_PRIORITY[ev.status] > STATUS_PRIORITY[primaryStatus]) {
      primaryStatus = ev.status;
    }
  }

  // Sort card's own events by priority desc then date asc
  events.sort((a, b) => {
    const pDiff = STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status];
    if (pDiff !== 0) return pDiff;
    return compareDates(a.eventDate, b.eventDate);
  });

  return {
    cardId: card.id,
    cardName: card.name,
    cardDescription: card.description,
    status: primaryStatus,
    statusLabel: CARD_REMINDER_STATUS_LABELS[primaryStatus],
    nextStatementDate: cycle.nextStatementDate,
    nextPaymentDueDate: cycle.nextPaymentDueDate,
    paymentDueDateForNextStatement: cycle.paymentDueDateForNextStatement,
    daysUntilNextStatement,
    daysUntilNextPayment,
    amountToCoverHnlCents,
    amountToCoverUsdCents,
    hasDebtToCover,
    remindersActive: true,
    events,
  };
}

export interface CardsReminderSummary {
  readonly evaluations: readonly CardReminderEvaluation[];
  readonly upcomingEvents: readonly CardReminderEvent[];
  readonly overdueCount: number;
  readonly dueTodayCount: number;
  readonly upcomingCount: number;
}

export function evaluateAllCardReminders(
  cards: readonly CreditCard[],
  balancesByCardId: ReadonlyMap<string, CardBalanceSnapshot>,
  transactions: readonly Transaction[],
  referenceDate: CalendarDate,
  globalConfig: GlobalReminderConfig = DEFAULT_GLOBAL_REMINDER_CONFIG
): CardsReminderSummary {
  const activeCards = cards.filter((c) => !c.archived);
  const evaluations: CardReminderEvaluation[] = [];
  const upcomingEvents: CardReminderEvent[] = [];

  for (const card of activeCards) {
    const snapshot = balancesByCardId.get(card.id) ?? {
      cardId: card.id,
      debtHnlCents: card.initialDebtHnlCents,
      debtUsdCents: card.initialDebtUsdCents,
    };
    const ev = evaluateCardReminder(card, snapshot, transactions, referenceDate, globalConfig);
    evaluations.push(ev);
    upcomingEvents.push(...ev.events);
  }

  // Sort upcoming events by date ascending, then priority descending
  upcomingEvents.sort((a, b) => {
    const dCmp = compareDates(a.eventDate, b.eventDate);
    if (dCmp !== 0) return dCmp;
    return STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status];
  });

  const overdueCount = upcomingEvents.filter((e) => e.status === "VENCIDO").length;
  const dueTodayCount = upcomingEvents.filter((e) => e.status === "VENCE_HOY").length;
  const upcomingCount = upcomingEvents.filter(
    (e) => e.status === "PAGO_PROXIMO" || e.status === "CORTE_PROXIMO"
  ).length;

  return {
    evaluations,
    upcomingEvents,
    overdueCount,
    dueTodayCount,
    upcomingCount,
  };
}
