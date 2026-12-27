import { calculateAllCardBalances } from "@/domain/finance/balance-calculator";
import {
  evaluateAllCardReminders,
  type CardsReminderSummary,
  type GlobalReminderConfig,
} from "@/domain/finance/card-reminders";
import {
  validateCardReminderSettings,
  validateCreditCardInput,
  validateReminderDaysBefore,
  type CardReminderSettingsInput,
  type CreateCreditCardInput,
  type CreditCard,
} from "@/domain/finance/credit-card";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import { errList, ok, type Result } from "@/domain/shared/result";
import { appendAuditEvent } from "@/infrastructure/audit/audit-chain";
import type { AppSettings, MoniAppDeps } from "../ports/repositories";

export async function crearTarjeta(
  deps: MoniAppDeps,
  input: Omit<CreateCreditCardInput, "id">
): Promise<Result<CreditCard, DomainError[]>> {
  const id = deps.ids.nextId("card");
  const validated = validateCreditCardInput({ ...input, id });
  if (!validated.ok) return validated;

  const saved = await deps.cards.save(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "CARD_CREATED",
    entityType: "CreditCard",
    entityId: saved.id,
    payload: {
      name: saved.name,
      bank: saved.bank,
      description: saved.description,
      statementDay: saved.statementDay,
      paymentDueDay: saved.paymentDueDay,
      remindersEnabled: saved.remindersEnabled,
      reminderDaysBefore: saved.reminderDaysBefore,
    },
  });
  return ok(saved);
}

export async function actualizarTarjeta(
  deps: MoniAppDeps,
  id: string,
  patch: Partial<Omit<CreateCreditCardInput, "id">>
): Promise<Result<CreditCard, DomainError[]>> {
  const existing = await deps.cards.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Tarjeta "${id}" no encontrada.`, "id")]);
  }

  const merged = validateCreditCardInput({
    id: existing.id,
    name: patch.name ?? existing.name,
    bank: patch.bank ?? existing.bank,
    description: patch.description !== undefined ? patch.description : existing.description,
    initialDebtHnlCents: patch.initialDebtHnlCents ?? existing.initialDebtHnlCents,
    initialDebtUsdCents: patch.initialDebtUsdCents ?? existing.initialDebtUsdCents,
    initialBalanceDate: patch.initialBalanceDate ?? existing.initialBalanceDate,
    statementDay: patch.statementDay !== undefined ? patch.statementDay : existing.statementDay,
    paymentDueDay: patch.paymentDueDay !== undefined ? patch.paymentDueDay : existing.paymentDueDay,
    remindersEnabled: patch.remindersEnabled ?? existing.remindersEnabled,
    reminderDaysBefore:
      patch.reminderDaysBefore !== undefined
        ? patch.reminderDaysBefore
        : existing.reminderDaysBefore,
    reminderForStatement: patch.reminderForStatement ?? existing.reminderForStatement,
    reminderForPayment: patch.reminderForPayment ?? existing.reminderForPayment,
    creditLimitHnlCents:
      patch.creditLimitHnlCents !== undefined
        ? patch.creditLimitHnlCents
        : existing.creditLimitHnlCents,
    creditLimitUsdCents:
      patch.creditLimitUsdCents !== undefined
        ? patch.creditLimitUsdCents
        : existing.creditLimitUsdCents,
    color: patch.color ?? existing.color,
    cardStyle: patch.cardStyle ?? existing.cardStyle,
    cardNetwork: patch.cardNetwork !== undefined ? patch.cardNetwork : existing.cardNetwork,
    bankLogo: patch.bankLogo !== undefined ? patch.bankLogo : existing.bankLogo,
    archived: patch.archived ?? existing.archived,
    aliases: patch.aliases ?? existing.aliases,
  });
  if (!merged.ok) return merged;

  const updated = await deps.cards.update(merged.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "CARD_UPDATED",
    entityType: "CreditCard",
    entityId: updated.id,
    payload: {
      before: {
        name: existing.name,
        description: existing.description,
        statementDay: existing.statementDay,
        paymentDueDay: existing.paymentDueDay,
        remindersEnabled: existing.remindersEnabled,
        reminderDaysBefore: existing.reminderDaysBefore,
      },
      after: {
        name: updated.name,
        description: updated.description,
        statementDay: updated.statementDay,
        paymentDueDay: updated.paymentDueDay,
        remindersEnabled: updated.remindersEnabled,
        reminderDaysBefore: updated.reminderDaysBefore,
      },
    },
  });
  return ok(updated);
}

export async function archivarTarjeta(
  deps: MoniAppDeps,
  id: string
): Promise<Result<CreditCard, DomainError[]>> {
  const existing = await deps.cards.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Tarjeta "${id}" no encontrada.`, "id")]);
  }
  const updated = await deps.cards.update({ ...existing, archived: true });
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "CARD_ARCHIVED",
    entityType: "CreditCard",
    entityId: updated.id,
    payload: { name: updated.name },
  });
  return ok(updated);
}

export async function configurarRecordatoriosTarjeta(
  deps: MoniAppDeps,
  cardId: string,
  input: CardReminderSettingsInput
): Promise<Result<CreditCard, DomainError[]>> {
  const existing = await deps.cards.findById(cardId);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Tarjeta "${cardId}" no encontrada.`, "cardId")]);
  }

  const validated = validateCardReminderSettings(input);
  if (!validated.ok) return validated;

  const updated = await deps.cards.update({
    ...existing,
    remindersEnabled: validated.value.remindersEnabled,
    reminderDaysBefore: validated.value.reminderDaysBefore,
    reminderForStatement: validated.value.reminderForStatement,
    reminderForPayment: validated.value.reminderForPayment,
  });

  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "CARD_REMINDERS_UPDATED",
    entityType: "CreditCard",
    entityId: updated.id,
    payload: {
      cardName: updated.name,
      before: {
        remindersEnabled: existing.remindersEnabled,
        reminderDaysBefore: existing.reminderDaysBefore,
        reminderForStatement: existing.reminderForStatement,
        reminderForPayment: existing.reminderForPayment,
      },
      after: validated.value,
    },
  });

  return ok(updated);
}

export async function configurarRecordatoriosGlobales(
  deps: MoniAppDeps,
  config: GlobalReminderConfig
): Promise<Result<AppSettings, DomainError[]>> {
  const errors = validateReminderDaysBefore(config.reminderDaysBefore, "reminderDaysBefore");
  if (errors.length > 0) return errList(errors);

  const current = await deps.settings.getSettings();
  const normalizedGlobal: GlobalReminderConfig = {
    enabled: config.enabled,
    reminderDaysBefore: [...config.reminderDaysBefore].sort((a, b) => b - a),
    reminderForStatement: config.reminderForStatement,
    reminderForPayment: config.reminderForPayment,
  };

  const saved = await deps.settings.saveSettings({
    ...current,
    globalReminders: normalizedGlobal,
  });

  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "GLOBAL_REMINDERS_UPDATED",
    entityType: "AppSetting",
    entityId: "globalReminders",
    payload: {
      before: current.globalReminders,
      after: normalizedGlobal,
    },
  });

  return ok(saved);
}

export async function obtenerRecordatoriosTarjetas(
  deps: MoniAppDeps
): Promise<CardsReminderSummary> {
  const [cards, transactions, settings] = await Promise.all([
    deps.cards.list({ includeArchived: false }),
    deps.transactions.list(),
    deps.settings.getSettings(),
  ]);
  const today = deps.clock.today();
  const balances = calculateAllCardBalances(cards, transactions, today);
  return evaluateAllCardReminders(cards, balances, transactions, today, settings.globalReminders);
}
