import {
  compareDates,
  eachDayInRange,
  isValidCalendarDate,
  type CalendarDate,
} from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { convertUsdToHnlCents } from "../shared/exchange-rate";
import { isCurrency, type Currency } from "../shared/money";
import { errList, ok, type Result } from "../shared/result";
import { expandRecurrenceOccurrences, type RecurrenceFrequency } from "./recurrence";
import {
  validateTransactionInput,
  type Transaction,
  type TransactionType,
} from "./transaction";

export type PlannedMovementType = Extract<
  TransactionType,
  "INGRESO" | "GASTO" | "PAGO_TARJETA" | "TRANSFERENCIA"
>;

export const PLANNED_MOVEMENT_TYPES: readonly PlannedMovementType[] = [
  "INGRESO",
  "GASTO",
  "PAGO_TARJETA",
  "TRANSFERENCIA",
] as const;

export type PlannedMovementStatus = "PENDIENTE" | "CONFIRMADO" | "CANCELADO";

export interface PlannedMovement {
  readonly id: string;
  readonly expectedDate: CalendarDate;
  readonly type: PlannedMovementType;
  readonly amountCents: number;
  readonly currency: Currency;
  readonly sourceAccountId: string | null;
  readonly sourceCardId: string | null;
  readonly destinationAccountId: string | null;
  readonly destinationCardId: string | null;
  readonly categoryId: string | null;
  readonly description: string;
  readonly includeInAvailable: boolean;
  readonly recurrence: RecurrenceFrequency;
  readonly status: PlannedMovementStatus;
  readonly confirmedTransactionId: string | null;
}

export interface CreatePlannedMovementInput {
  readonly id: string;
  readonly expectedDate: CalendarDate;
  readonly type: PlannedMovementType;
  readonly amountCents: number;
  readonly currency: Currency;
  readonly sourceAccountId?: string | null;
  readonly sourceCardId?: string | null;
  readonly destinationAccountId?: string | null;
  readonly destinationCardId?: string | null;
  readonly categoryId?: string | null;
  readonly description: string;
  readonly includeInAvailable?: boolean;
  readonly recurrence?: RecurrenceFrequency;
}

export function validatePlannedMovementInput(
  input: CreatePlannedMovementInput
): Result<PlannedMovement, DomainError[]> {
  const errors: DomainError[] = [];

  if (!isValidCalendarDate(input.expectedDate)) {
    errors.push(
      createDomainError(
        "INVALID_DATE",
        `Fecha esperada inválida: "${input.expectedDate}".`,
        "expectedDate"
      )
    );
  }
  if (!PLANNED_MOVEMENT_TYPES.includes(input.type)) {
    errors.push(
      createDomainError(
        "INVALID_PLANNED_MOVEMENT",
        `Tipo de proyectado inválido: ${String(input.type)}`,
        "type"
      )
    );
  }
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    errors.push(
      createDomainError(
        "NEGATIVE_OR_ZERO_AMOUNT",
        "El monto del movimiento proyectado debe ser mayor que cero.",
        "amountCents"
      )
    );
  }
  if (!isCurrency(input.currency)) {
    errors.push(
      createDomainError("INVALID_MONEY", `Moneda inválida: ${String(input.currency)}`, "currency")
    );
  }
  const description = input.description.trim();
  if (!description) {
    errors.push(
      createDomainError(
        "INVALID_PLANNED_MOVEMENT",
        "La descripción del movimiento proyectado es obligatoria.",
        "description"
      )
    );
  }

  if (input.type === "GASTO" && !input.categoryId) {
    errors.push(
      createDomainError(
        "MISSING_CATEGORY",
        "Un gasto proyectado requiere categoría.",
        "categoryId"
      )
    );
  }
  if (input.type === "INGRESO" && !input.categoryId) {
    errors.push(
      createDomainError(
        "MISSING_CATEGORY",
        "Un ingreso proyectado requiere categoría.",
        "categoryId"
      )
    );
  }
  if (input.type === "PAGO_TARJETA" && (!input.sourceAccountId || !input.destinationCardId)) {
    errors.push(
      createDomainError(
        "INVALID_PLANNED_MOVEMENT",
        "Un pago de tarjeta proyectado requiere cuenta origen y tarjeta destino.",
        "destinationCardId"
      )
    );
  }
  if (input.type === "TRANSFERENCIA") {
    if (!input.sourceAccountId || !input.destinationAccountId) {
      errors.push(
        createDomainError(
          "INVALID_PLANNED_MOVEMENT",
          "Una transferencia proyectada requiere cuenta origen y cuenta destino.",
          "destinationAccountId"
        )
      );
    } else if (input.sourceAccountId === input.destinationAccountId) {
      errors.push(
        createDomainError(
          "SAME_SOURCE_AND_DESTINATION",
          "La cuenta origen y destino no pueden ser iguales.",
          "destinationAccountId"
        )
      );
    }
  }

  if (errors.length > 0) return errList(errors);

  return ok({
    id: input.id,
    expectedDate: input.expectedDate,
    type: input.type,
    amountCents: input.amountCents,
    currency: input.currency,
    sourceAccountId: input.sourceAccountId ?? null,
    sourceCardId: input.sourceCardId ?? null,
    destinationAccountId: input.destinationAccountId ?? null,
    destinationCardId: input.destinationCardId ?? null,
    categoryId: input.categoryId ?? null,
    description,
    includeInAvailable: input.includeInAvailable ?? false,
    recurrence: input.recurrence ?? "NINGUNA",
    status: "PENDIENTE",
    confirmedTransactionId: null,
  });
}

export interface ConfirmPlannedOptions {
  readonly transactionId: string;
  readonly actualDate?: CalendarDate;
  readonly actualAmountCents?: number;
  readonly appliedExchangeRateScaled?: number | null;
  readonly sourceDebitedCents?: number | null;
  readonly sourceCurrency?: Currency | null;
  readonly destinationAmountCents?: number | null;
  readonly destinationCurrency?: Currency | null;
}

export interface ConfirmPlannedResult {
  readonly updatedPlanned: PlannedMovement;
  readonly createdTransaction: Transaction;
}

export function confirmPlannedMovement(
  planned: PlannedMovement,
  options: ConfirmPlannedOptions
): Result<ConfirmPlannedResult, DomainError[]> {
  if (planned.status === "CONFIRMADO") {
    return errList([
      createDomainError(
        "PLANNED_ALREADY_CONFIRMED",
        "Este movimiento proyectado ya fue confirmado y no puede confirmarse dos veces.",
        "status"
      ),
    ]);
  }
  if (planned.status === "CANCELADO") {
    return errList([
      createDomainError(
        "PLANNED_CANCELLED",
        "No se puede confirmar un movimiento proyectado cancelado.",
        "status"
      ),
    ]);
  }

  const txResult = validateTransactionInput({
    id: options.transactionId,
    date: options.actualDate ?? planned.expectedDate,
    type: planned.type,
    amountCents: options.actualAmountCents ?? planned.amountCents,
    currency: planned.currency,
    sourceAccountId: planned.sourceAccountId,
    sourceCardId: planned.sourceCardId,
    destinationAccountId: planned.destinationAccountId,
    destinationCardId: planned.destinationCardId,
    sourceDebitedCents: options.sourceDebitedCents ?? null,
    sourceCurrency: options.sourceCurrency ?? null,
    destinationAmountCents: options.destinationAmountCents ?? null,
    destinationCurrency: options.destinationCurrency ?? null,
    appliedExchangeRateScaled: options.appliedExchangeRateScaled ?? null,
    categoryId: planned.categoryId,
    description: planned.description,
    origin: "PROYECTADO_CONFIRMADO",
    plannedMovementId: planned.id,
  });

  if (!txResult.ok) return txResult;

  return ok({
    updatedPlanned: {
      ...planned,
      status: "CONFIRMADO",
      confirmedTransactionId: txResult.value.id,
    },
    createdTransaction: txResult.value,
  });
}

export function cancelPlannedMovement(
  planned: PlannedMovement
): Result<PlannedMovement, DomainError[]> {
  if (planned.status === "CONFIRMADO") {
    return errList([
      createDomainError(
        "PLANNED_ALREADY_CONFIRMED",
        "No se puede cancelar un proyectado que ya fue confirmado.",
        "status"
      ),
    ]);
  }
  if (planned.status === "CANCELADO") {
    return errList([
      createDomainError("PLANNED_CANCELLED", "El proyectado ya está cancelado.", "status"),
    ]);
  }
  return ok({ ...planned, status: "CANCELADO" });
}

export interface ProjectedItem {
  readonly id: string;
  readonly sourcePlannedId: string;
  readonly date: CalendarDate;
  readonly type: PlannedMovementType;
  readonly description: string;
  readonly originalAmountCents: number;
  readonly currency: Currency;
  readonly netPositionDeltaHnlCents: number; // + for INGRESO, - for GASTO, 0 for PAGO_TARJETA/TRANSFERENCIA
  readonly includeInAvailable: boolean;
  readonly isRecurrenceOccurrence: boolean;
  readonly isOverdue: boolean;
}

export interface ProjectionTimelinePoint {
  readonly date: CalendarDate;
  readonly projectedNetPositionHnlCents: number;
  readonly dailyDeltaHnlCents: number;
  readonly items: readonly ProjectedItem[];
  readonly isNegative: boolean;
}

export interface CashFlowProjection {
  readonly referenceDate: CalendarDate;
  readonly targetDate: CalendarDate;
  readonly currentNetPositionHnlCents: number;
  readonly includedInAvailableHnlCents: number;
  readonly effectiveStartingNetPositionHnlCents: number;
  readonly projectedNetPositionHnlCents: number;
  readonly includedItemsInAvailable: readonly ProjectedItem[];
  readonly projectedFutureItems: readonly ProjectedItem[];
  readonly overdueUnconfirmedItems: readonly ProjectedItem[];
  readonly timeline: readonly ProjectionTimelinePoint[];
  readonly lowestPoint: ProjectionTimelinePoint;
  readonly everNegative: boolean;
}

export interface ProjectionOptions {
  readonly referenceDate: CalendarDate;
  readonly targetDate: CalendarDate;
  readonly currentNetPositionHnlCents: number;
  readonly exchangeRateScaled: number;
  /**
   * Whether overdue unconfirmed items (expectedDate < referenceDate, not marked includeInAvailable)
   * should be excluded from future projection and reported separately (default: true).
   */
  readonly includeOverdueInProjection?: boolean;
  readonly confirmedDatesByPlannedId?: ReadonlyMap<string, ReadonlySet<CalendarDate>>;
}

function computeNetPositionDeltaHnl(
  type: PlannedMovementType,
  amountCents: number,
  currency: Currency,
  exchangeRateScaled: number
): Result<number, DomainError[]> {
  if (type === "PAGO_TARJETA" || type === "TRANSFERENCIA") {
    return ok(0);
  }
  let hnlCents = amountCents;
  if (currency === "USD") {
    const conv = convertUsdToHnlCents(amountCents, exchangeRateScaled);
    if (!conv.ok) return conv;
    hnlCents = conv.value;
  }
  return ok(type === "INGRESO" ? hnlCents : -hnlCents);
}

/**
 * Projects net position from `referenceDate` up to `targetDate` (inclusive), expanding recurring
 * planned movements, avoiding double-counting items already included in current available liquidity,
 * separating overdue unconfirmed items, and building a daily timeline with lowest-point detection.
 */
export function calculateCashFlowProjection(
  plannedMovements: readonly PlannedMovement[],
  options: ProjectionOptions
): Result<CashFlowProjection, DomainError[]> {
  if (!isValidCalendarDate(options.referenceDate) || !isValidCalendarDate(options.targetDate)) {
    return errList([
      createDomainError("INVALID_DATE", "Las fechas de referencia y objetivo deben ser válidas."),
    ]);
  }
  if (compareDates(options.targetDate, options.referenceDate) < 0) {
    return errList([
      createDomainError(
        "INVALID_DATE_RANGE",
        "La fecha objetivo de proyección no puede ser anterior a hoy.",
        "targetDate"
      ),
    ]);
  }

  const includedInAvailable: ProjectedItem[] = [];
  const projectedFutureItems: ProjectedItem[] = [];
  const overdueUnconfirmedItems: ProjectedItem[] = [];

  for (const pm of plannedMovements) {
    if (pm.status === "CANCELADO") continue;

    const confirmedDates = options.confirmedDatesByPlannedId?.get(pm.id) ?? new Set<CalendarDate>();
    const occurrences = expandRecurrenceOccurrences(pm, options.targetDate, confirmedDates);

    for (const occ of occurrences) {
      const deltaRes = computeNetPositionDeltaHnl(
        pm.type,
        pm.amountCents,
        pm.currency,
        options.exchangeRateScaled
      );
      if (!deltaRes.ok) return errList(deltaRes.error);

      const isOverdue = compareDates(occ.occurrenceDate, options.referenceDate) < 0;
      const markedAsAvailable = pm.includeInAvailable && occ.isOriginal;

      const item: ProjectedItem = {
        id: occ.isOriginal ? pm.id : `${pm.id}::${occ.occurrenceDate}`,
        sourcePlannedId: pm.id,
        date: occ.occurrenceDate,
        type: pm.type,
        description: pm.description,
        originalAmountCents: pm.amountCents,
        currency: pm.currency,
        netPositionDeltaHnlCents: deltaRes.value,
        includeInAvailable: markedAsAvailable,
        isRecurrenceOccurrence: !occ.isOriginal,
        isOverdue,
      };

      if (markedAsAvailable) {
        // Already counted in available / starting position -> never double-counted in future delta!
        includedInAvailable.push(item);
      } else if (isOverdue) {
        overdueUnconfirmedItems.push(item);
        if (options.includeOverdueInProjection) {
          projectedFutureItems.push(item);
        }
      } else {
        projectedFutureItems.push(item);
      }
    }
  }

  includedInAvailable.sort((a, b) => compareDates(a.date, b.date));
  projectedFutureItems.sort((a, b) => compareDates(a.date, b.date));
  overdueUnconfirmedItems.sort((a, b) => compareDates(a.date, b.date));

  let includedAvailableSum = 0n;
  for (const item of includedInAvailable) {
    includedAvailableSum += BigInt(item.netPositionDeltaHnlCents);
  }

  const effectiveStartingNet =
    BigInt(options.currentNetPositionHnlCents) + includedAvailableSum;

  // Group future items by date (items with date < referenceDate when includeOverdueInProjection=true attach to referenceDate)
  const itemsByDate = new Map<CalendarDate, ProjectedItem[]>();
  for (const item of projectedFutureItems) {
    const bucketDate =
      compareDates(item.date, options.referenceDate) < 0 ? options.referenceDate : item.date;
    const list = itemsByDate.get(bucketDate) ?? [];
    list.push(item);
    itemsByDate.set(bucketDate, list);
  }

  const days = eachDayInRange(options.referenceDate, options.targetDate);
  const timeline: ProjectionTimelinePoint[] = [];
  let runningNet = effectiveStartingNet;
  let lowestPoint: ProjectionTimelinePoint | null = null;
  let everNegative = false;

  for (const day of days) {
    const dayItems = itemsByDate.get(day) ?? [];
    let dailyDelta = 0n;
    for (const it of dayItems) {
      dailyDelta += BigInt(it.netPositionDeltaHnlCents);
    }
    runningNet += dailyDelta;
    const runningNum = Number(runningNet);
    const point: ProjectionTimelinePoint = {
      date: day,
      projectedNetPositionHnlCents: runningNum,
      dailyDeltaHnlCents: Number(dailyDelta),
      items: dayItems,
      isNegative: runningNum < 0,
    };
    timeline.push(point);

    if (point.isNegative) {
      everNegative = true;
    }
    if (!lowestPoint || point.projectedNetPositionHnlCents < lowestPoint.projectedNetPositionHnlCents) {
      lowestPoint = point;
    }
  }

  const fallbackPoint: ProjectionTimelinePoint = {
    date: options.referenceDate,
    projectedNetPositionHnlCents: Number(effectiveStartingNet),
    dailyDeltaHnlCents: 0,
    items: [],
    isNegative: Number(effectiveStartingNet) < 0,
  };

  return ok({
    referenceDate: options.referenceDate,
    targetDate: options.targetDate,
    currentNetPositionHnlCents: options.currentNetPositionHnlCents,
    includedInAvailableHnlCents: Number(includedAvailableSum),
    effectiveStartingNetPositionHnlCents: Number(effectiveStartingNet),
    projectedNetPositionHnlCents: Number(runningNet),
    includedItemsInAvailable: includedInAvailable,
    projectedFutureItems,
    overdueUnconfirmedItems,
    timeline,
    lowestPoint: lowestPoint ?? fallbackPoint,
    everNegative,
  });
}
