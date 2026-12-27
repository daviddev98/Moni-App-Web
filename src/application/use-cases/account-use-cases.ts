import {
  validateAccountInput,
  type Account,
  type CreateAccountInput,
} from "@/domain/finance/account";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import { errList, ok, type Result } from "@/domain/shared/result";
import { appendAuditEvent } from "@/infrastructure/audit/audit-chain";
import type { MoniAppDeps } from "../ports/repositories";

export async function crearCuenta(
  deps: MoniAppDeps,
  input: Omit<CreateAccountInput, "id">
): Promise<Result<Account, DomainError[]>> {
  const id = deps.ids.nextId("acc");
  const validated = validateAccountInput({ ...input, id });
  if (!validated.ok) return validated;

  const saved = await deps.accounts.save(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "ACCOUNT_CREATED",
    entityType: "Account",
    entityId: saved.id,
    payload: {
      name: saved.name,
      type: saved.type,
      currency: saved.currency,
      initialBalanceCents: saved.initialBalanceCents,
      includeInLiquidity: saved.includeInLiquidity,
      aliases: saved.aliases,
    },
  });
  return ok(saved);
}

export async function actualizarCuenta(
  deps: MoniAppDeps,
  id: string,
  patch: Partial<Omit<CreateAccountInput, "id">>
): Promise<Result<Account, DomainError[]>> {
  const existing = await deps.accounts.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Cuenta "${id}" no encontrada.`, "id")]);
  }

  const merged = validateAccountInput({
    id: existing.id,
    name: patch.name ?? existing.name,
    type: patch.type ?? existing.type,
    institution: patch.institution !== undefined ? patch.institution : existing.institution,
    currency: patch.currency ?? existing.currency,
    initialBalanceCents: patch.initialBalanceCents ?? existing.initialBalanceCents,
    initialBalanceDate: patch.initialBalanceDate ?? existing.initialBalanceDate,
    includeInLiquidity: patch.includeInLiquidity ?? existing.includeInLiquidity,
    color: patch.color ?? existing.color,
    cardStyle: patch.cardStyle ?? existing.cardStyle,
    cardNetwork: patch.cardNetwork !== undefined ? patch.cardNetwork : existing.cardNetwork,
    bankLogo: patch.bankLogo !== undefined ? patch.bankLogo : existing.bankLogo,
    archived: patch.archived ?? existing.archived,
    aliases: patch.aliases ?? existing.aliases,
  });
  if (!merged.ok) return merged;

  const updated = await deps.accounts.update(merged.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "ACCOUNT_UPDATED",
    entityType: "Account",
    entityId: updated.id,
    payload: {
      before: { name: existing.name, includeInLiquidity: existing.includeInLiquidity, aliases: existing.aliases },
      after: { name: updated.name, includeInLiquidity: updated.includeInLiquidity, aliases: updated.aliases },
    },
  });
  return ok(updated);
}

export async function archivarCuenta(
  deps: MoniAppDeps,
  id: string
): Promise<Result<Account, DomainError[]>> {
  const existing = await deps.accounts.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Cuenta "${id}" no encontrada.`, "id")]);
  }
  const archived: Account = { ...existing, archived: true };
  const updated = await deps.accounts.update(archived);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "ACCOUNT_ARCHIVED",
    entityType: "Account",
    entityId: updated.id,
    payload: { name: updated.name },
  });
  return ok(updated);
}
