import {
  validateSavingsGoalInput,
  type CreateSavingsGoalInput,
  type SavingsGoal,
} from "@/domain/finance/savings-goal";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import { errList, ok, type Result } from "@/domain/shared/result";
import type { MoniAppDeps } from "../ports/repositories";

export async function crearMetaAhorro(
  deps: MoniAppDeps,
  input: Omit<CreateSavingsGoalInput, "id">
): Promise<Result<SavingsGoal, DomainError[]>> {
  const id = deps.ids.nextId("goal");
  const validated = validateSavingsGoalInput({ ...input, id });
  if (!validated.ok) return validated;

  const saved = await deps.savingsGoals.save(validated.value);
  return ok(saved);
}

export async function actualizarMetaAhorro(
  deps: MoniAppDeps,
  id: string,
  patch: Partial<Omit<CreateSavingsGoalInput, "id">>
): Promise<Result<SavingsGoal, DomainError[]>> {
  const existing = await deps.savingsGoals.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Meta "${id}" no encontrada.`, "id")]);
  }

  const merged = validateSavingsGoalInput({
    id: existing.id,
    name: patch.name ?? existing.name,
    targetAmountCents: patch.targetAmountCents ?? existing.targetAmountCents,
    currentAmountCents: patch.currentAmountCents ?? existing.currentAmountCents,
    currency: patch.currency ?? existing.currency,
    targetDate: patch.targetDate !== undefined ? patch.targetDate : existing.targetDate,
    linkedAccountId:
      patch.linkedAccountId !== undefined ? patch.linkedAccountId : existing.linkedAccountId,
    color: patch.color ?? existing.color,
    notes: patch.notes !== undefined ? patch.notes : existing.notes,
    status: patch.status ?? existing.status,
  });
  if (!merged.ok) return merged;

  const updated = await deps.savingsGoals.update(merged.value);
  return ok(updated);
}

export async function abonarMetaAhorro(
  deps: MoniAppDeps,
  id: string,
  deltaCents: number
): Promise<Result<SavingsGoal, DomainError[]>> {
  if (!Number.isSafeInteger(deltaCents) || deltaCents === 0) {
    return errList([
      createDomainError("INVALID_MONEY", "El monto del abono o retiro no puede ser cero."),
    ]);
  }
  const existing = await deps.savingsGoals.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Meta "${id}" no encontrada.`, "id")]);
  }

  const nextCurrent = Math.max(0, existing.currentAmountCents + deltaCents);
  return actualizarMetaAhorro(deps, id, {
    currentAmountCents: nextCurrent,
    status: nextCurrent >= existing.targetAmountCents ? "COMPLETADA" : "ACTIVA",
  });
}

export async function eliminarMetaAhorro(
  deps: MoniAppDeps,
  id: string
): Promise<Result<{ readonly id: string }, DomainError[]>> {
  const existing = await deps.savingsGoals.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Meta "${id}" no encontrada.`, "id")]);
  }
  await deps.savingsGoals.delete(id);
  return ok({ id });
}
