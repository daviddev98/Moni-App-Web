import { isValidCalendarDate, toEpochDay, type CalendarDate } from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { isCurrency, type Currency } from "../shared/money";
import { errList, ok, type Result } from "../shared/result";

export type SavingsGoalStatus = "ACTIVA" | "COMPLETADA" | "ARCHIVADA";

export interface SavingsGoal {
  readonly id: string;
  readonly name: string;
  readonly targetAmountCents: number;
  readonly currentAmountCents: number;
  readonly currency: Currency;
  readonly targetDate: CalendarDate | null;
  readonly linkedAccountId: string | null;
  readonly color: string;
  readonly notes: string | null;
  readonly status: SavingsGoalStatus;
}

export interface CreateSavingsGoalInput {
  readonly id: string;
  readonly name: string;
  readonly targetAmountCents: number;
  readonly currentAmountCents?: number;
  readonly currency: Currency;
  readonly targetDate?: CalendarDate | null;
  readonly linkedAccountId?: string | null;
  readonly color?: string;
  readonly notes?: string | null;
  readonly status?: SavingsGoalStatus;
}

export interface SavingsGoalMetrics {
  readonly progressPercent: number;
  readonly remainingCents: number;
  readonly daysRemaining: number | null;
  readonly suggestedMonthlyCents: number | null;
  readonly isOverdue: boolean;
}

export function validateSavingsGoalInput(
  input: CreateSavingsGoalInput
): Result<SavingsGoal, DomainError[]> {
  const errors: DomainError[] = [];
  const name = input.name.trim();

  if (!name) {
    errors.push(
      createDomainError("INVALID_SAVINGS_GOAL", "El nombre de la meta es obligatorio.", "name")
    );
  } else if (name.length > 80) {
    errors.push(
      createDomainError(
        "INVALID_SAVINGS_GOAL",
        "El nombre de la meta no puede superar 80 caracteres.",
        "name"
      )
    );
  }

  if (!Number.isSafeInteger(input.targetAmountCents) || input.targetAmountCents <= 0) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El monto objetivo debe ser mayor que cero.",
        "targetAmountCents"
      )
    );
  }

  const currentAmountCents = input.currentAmountCents ?? 0;
  if (!Number.isSafeInteger(currentAmountCents) || currentAmountCents < 0) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El monto ahorrado debe ser mayor o igual a cero.",
        "currentAmountCents"
      )
    );
  }

  if (!isCurrency(input.currency)) {
    errors.push(
      createDomainError("INVALID_SAVINGS_GOAL", "Moneda inválida.", "currency")
    );
  }

  const targetDate = input.targetDate?.trim() || null;
  if (targetDate && !isValidCalendarDate(targetDate)) {
    errors.push(
      createDomainError("INVALID_DATE", `Fecha objetivo inválida: "${targetDate}".`, "targetDate")
    );
  }

  if (errors.length > 0) return errList(errors);

  const computedStatus: SavingsGoalStatus =
    input.status === "ARCHIVADA"
      ? "ARCHIVADA"
      : currentAmountCents >= input.targetAmountCents
        ? "COMPLETADA"
        : "ACTIVA";

  return ok({
    id: input.id,
    name,
    targetAmountCents: input.targetAmountCents,
    currentAmountCents,
    currency: input.currency,
    targetDate,
    linkedAccountId: input.linkedAccountId?.trim() || null,
    color: input.color?.trim() || "#0ea5e9",
    notes: input.notes?.trim() || null,
    status: computedStatus,
  });
}

export function calculateSavingsGoalMetrics(
  goal: SavingsGoal,
  today: CalendarDate
): SavingsGoalMetrics {
  const remainingCents = Math.max(0, goal.targetAmountCents - goal.currentAmountCents);
  const rawPercent =
    goal.targetAmountCents > 0
      ? (goal.currentAmountCents / goal.targetAmountCents) * 100
      : 0;
  const progressPercent = Math.min(100, Math.max(0, Math.round(rawPercent * 10) / 10));

  if (!goal.targetDate) {
    return {
      progressPercent,
      remainingCents,
      daysRemaining: null,
      suggestedMonthlyCents: null,
      isOverdue: false,
    };
  }

  const daysRemaining = toEpochDay(goal.targetDate) - toEpochDay(today);
  const isOverdue = remainingCents > 0 && daysRemaining < 0;

  let suggestedMonthlyCents: number | null = null;
  if (remainingCents > 0 && daysRemaining > 0) {
    const months = Math.max(1, daysRemaining / 30);
    suggestedMonthlyCents = Math.ceil(remainingCents / months);
  }

  return {
    progressPercent,
    remainingCents,
    daysRemaining,
    suggestedMonthlyCents,
    isOverdue,
  };
}
