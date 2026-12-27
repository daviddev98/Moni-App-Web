import {
  validateCardFinancingInput,
  type CardFinancing,
  type CreateCardFinancingInput,
} from "@/domain/finance/card-financing";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import { errList, ok, type Result } from "@/domain/shared/result";
import type { MoniAppDeps } from "../ports/repositories";

export async function crearFinanciamientoTarjeta(
  deps: MoniAppDeps,
  input: Omit<CreateCardFinancingInput, "id">
): Promise<Result<CardFinancing, DomainError[]>> {
  const card = await deps.cards.findById(input.cardId);
  if (!card) {
    return errList([
      createDomainError("NOT_FOUND", `Tarjeta "${input.cardId}" no encontrada.`, "cardId"),
    ]);
  }
  const id = deps.ids.nextId("fin");
  const validated = validateCardFinancingInput({ ...input, id });
  if (!validated.ok) return validated;

  const saved = await deps.cardFinancings.save(validated.value);
  return ok(saved);
}

export async function registrarCuotaFinanciamiento(
  deps: MoniAppDeps,
  id: string
): Promise<Result<CardFinancing, DomainError[]>> {
  const existing = await deps.cardFinancings.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Financiamiento "${id}" no encontrado.`, "id")]);
  }
  const nextPaid = Math.min(existing.totalInstallments, existing.paidInstallments + 1);
  const validated = validateCardFinancingInput({
    ...existing,
    paidInstallments: nextPaid,
    status: nextPaid >= existing.totalInstallments ? "PAGADO" : "ACTIVO",
  });
  if (!validated.ok) return validated;

  const updated = await deps.cardFinancings.update(validated.value);
  return ok(updated);
}

export async function eliminarFinanciamientoTarjeta(
  deps: MoniAppDeps,
  id: string
): Promise<Result<{ readonly id: string }, DomainError[]>> {
  const existing = await deps.cardFinancings.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Financiamiento "${id}" no encontrado.`, "id")]);
  }
  await deps.cardFinancings.delete(id);
  return ok({ id });
}
