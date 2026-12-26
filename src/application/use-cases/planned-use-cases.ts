import {
  cancelPlannedMovement,
  confirmPlannedMovement,
  validatePlannedMovementInput,
  type ConfirmPlannedResult,
  type CreatePlannedMovementInput,
  type PlannedMovement,
} from "@/domain/finance/projection";
import type { CalendarDate } from "@/domain/shared/dates";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import { convertMoney, getEffectiveExchangeRate } from "@/domain/shared/exchange-rate";
import type { Currency } from "@/domain/shared/money";
import { errList, ok, type Result } from "@/domain/shared/result";
import { appendAuditEvent } from "@/infrastructure/audit/audit-chain";
import type { MoniAppDeps } from "../ports/repositories";

export async function crearMovimientoProyectado(
  deps: MoniAppDeps,
  input: Omit<CreatePlannedMovementInput, "id">
): Promise<Result<PlannedMovement, DomainError[]>> {
  const validated = validatePlannedMovementInput({
    ...input,
    id: deps.ids.nextId("pm"),
  });
  if (!validated.ok) return validated;

  const saved = await deps.planned.save(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "PLANNED_CREATED",
    entityType: "PlannedMovement",
    entityId: saved.id,
    payload: {
      expectedDate: saved.expectedDate,
      type: saved.type,
      amountCents: saved.amountCents,
      currency: saved.currency,
      description: saved.description,
      includeInAvailable: saved.includeInAvailable,
      recurrence: saved.recurrence,
    },
  });
  return ok(saved);
}

export async function actualizarMovimientoProyectado(
  deps: MoniAppDeps,
  id: string,
  patch: Partial<Omit<CreatePlannedMovementInput, "id">>
): Promise<Result<PlannedMovement, DomainError[]>> {
  const existing = await deps.planned.findById(id);
  if (!existing) {
    return errList([
      createDomainError("NOT_FOUND", `Proyectado "${id}" no encontrado.`, "id"),
    ]);
  }
  if (existing.status !== "PENDIENTE") {
    return errList([
      createDomainError(
        "INVALID_PLANNED_MOVEMENT",
        "Solo se pueden editar movimientos proyectados en estado PENDIENTE."
      ),
    ]);
  }

  const validated = validatePlannedMovementInput({
    id: existing.id,
    expectedDate: patch.expectedDate ?? existing.expectedDate,
    type: patch.type ?? existing.type,
    amountCents: patch.amountCents ?? existing.amountCents,
    currency: patch.currency ?? existing.currency,
    sourceAccountId:
      patch.sourceAccountId !== undefined ? patch.sourceAccountId : existing.sourceAccountId,
    sourceCardId: patch.sourceCardId !== undefined ? patch.sourceCardId : existing.sourceCardId,
    destinationAccountId:
      patch.destinationAccountId !== undefined
        ? patch.destinationAccountId
        : existing.destinationAccountId,
    destinationCardId:
      patch.destinationCardId !== undefined ? patch.destinationCardId : existing.destinationCardId,
    categoryId: patch.categoryId !== undefined ? patch.categoryId : existing.categoryId,
    description: patch.description ?? existing.description,
    includeInAvailable: patch.includeInAvailable ?? existing.includeInAvailable,
    recurrence: patch.recurrence ?? existing.recurrence,
  });
  if (!validated.ok) return validated;

  const updated = await deps.planned.update(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "PLANNED_UPDATED",
    entityType: "PlannedMovement",
    entityId: updated.id,
    payload: {
      before: {
        expectedDate: existing.expectedDate,
        amountCents: existing.amountCents,
        includeInAvailable: existing.includeInAvailable,
      },
      after: {
        expectedDate: updated.expectedDate,
        amountCents: updated.amountCents,
        includeInAvailable: updated.includeInAvailable,
      },
    },
  });
  return ok(updated);
}

export async function confirmarMovimientoProyectado(
  deps: MoniAppDeps,
  input: {
    readonly plannedMovementId: string;
    readonly actualDate?: CalendarDate;
    readonly actualAmountCents?: number;
    readonly appliedExchangeRateScaled?: number | null;
  }
): Promise<Result<ConfirmPlannedResult, DomainError[]>> {
  const existing = await deps.planned.findById(input.plannedMovementId);
  if (!existing) {
    return errList([
      createDomainError("NOT_FOUND", "Movimiento proyectado no encontrado.", "plannedMovementId"),
    ]);
  }

  const actualDate = input.actualDate ?? existing.expectedDate;
  const actualAmountCents = input.actualAmountCents ?? existing.amountCents;
  let sourceDebitedCents: number | null = null;
  let sourceCurrency: Currency | null = null;
  let appliedRate = input.appliedExchangeRateScaled ?? null;

  // Handle cross-currency conversion when confirming a card payment or expense from an account in another currency
  if (existing.sourceAccountId) {
    const srcAcc = await deps.accounts.findById(existing.sourceAccountId);
    if (srcAcc && srcAcc.currency !== existing.currency) {
      if (appliedRate === null) {
        const rates = await deps.exchangeRates.list();
        const r = getEffectiveExchangeRate(rates, actualDate);
        if (r.ok) appliedRate = r.value.rateScaled;
      }
      if (appliedRate === null) {
        return errList([
          createDomainError(
            "EXCHANGE_RATE_REQUIRED",
            `Confirmar movimiento en ${existing.currency} desde cuenta ${srcAcc.currency} requiere tasa de cambio.`
          ),
        ]);
      }
      const conv = convertMoney(
        { amountCents: actualAmountCents, currency: existing.currency },
        srcAcc.currency,
        appliedRate
      );
      if (!conv.ok) return conv;
      sourceDebitedCents = conv.value.amountCents;
      sourceCurrency = srcAcc.currency;
    }
  }

  const confRes = confirmPlannedMovement(existing, {
    transactionId: deps.ids.nextId("tx"),
    actualDate,
    actualAmountCents,
    appliedExchangeRateScaled: appliedRate,
    sourceDebitedCents,
    sourceCurrency,
  });
  if (!confRes.ok) return confRes;

  await deps.planned.confirmAtomically(
    confRes.value.updatedPlanned,
    confRes.value.createdTransaction
  );

  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "PLANNED_CONFIRMED",
    entityType: "PlannedMovement",
    entityId: existing.id,
    payload: {
      transactionId: confRes.value.createdTransaction.id,
      expectedDate: existing.expectedDate,
      actualDate,
      expectedAmountCents: existing.amountCents,
      actualAmountCents,
    },
  });

  return confRes;
}

export async function cancelarMovimientoProyectado(
  deps: MoniAppDeps,
  plannedMovementId: string
): Promise<Result<PlannedMovement, DomainError[]>> {
  const existing = await deps.planned.findById(plannedMovementId);
  if (!existing) {
    return errList([
      createDomainError("NOT_FOUND", "Movimiento proyectado no encontrado.", "plannedMovementId"),
    ]);
  }
  const cancelled = cancelPlannedMovement(existing);
  if (!cancelled.ok) return cancelled;

  const updated = await deps.planned.update(cancelled.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "PLANNED_CANCELLED",
    entityType: "PlannedMovement",
    entityId: updated.id,
    payload: { description: updated.description, expectedDate: updated.expectedDate },
  });
  return ok(updated);
}
