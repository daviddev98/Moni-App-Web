import {
  validateCategoryInput,
  type Category,
  type CreateCategoryInput,
} from "@/domain/finance/category";
import type { CalendarDate } from "@/domain/shared/dates";
import { createDomainError, type DomainError } from "@/domain/shared/errors";
import {
  createExchangeRateRecord,
  getEffectiveExchangeRate,
  type ExchangeRateRecord,
} from "@/domain/shared/exchange-rate";
import { errList, ok, type Result } from "@/domain/shared/result";
import { appendAuditEvent } from "@/infrastructure/audit/audit-chain";
import type { AppSettings, MoniAppDeps } from "../ports/repositories";

export async function crearCategoria(
  deps: MoniAppDeps,
  input: Omit<CreateCategoryInput, "id">
): Promise<Result<Category, DomainError[]>> {
  const validated = validateCategoryInput({ ...input, id: deps.ids.nextId("cat") });
  if (!validated.ok) return validated;

  const saved = await deps.categories.save(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "CATEGORY_CREATED",
    entityType: "Category",
    entityId: saved.id,
    payload: { name: saved.name, kind: saved.kind, keywords: saved.keywords },
  });
  return ok(saved);
}

export async function actualizarCategoria(
  deps: MoniAppDeps,
  id: string,
  patch: Partial<Omit<CreateCategoryInput, "id">>
): Promise<Result<Category, DomainError[]>> {
  const existing = await deps.categories.findById(id);
  if (!existing) {
    return errList([createDomainError("NOT_FOUND", `Categoría "${id}" no encontrada.`, "id")]);
  }
  const validated = validateCategoryInput({
    id: existing.id,
    name: patch.name ?? existing.name,
    kind: patch.kind ?? existing.kind,
    icon: patch.icon ?? existing.icon,
    color: patch.color ?? existing.color,
    keywords: patch.keywords ?? existing.keywords,
  });
  if (!validated.ok) return validated;

  const updated = await deps.categories.update(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "CATEGORY_UPDATED",
    entityType: "Category",
    entityId: updated.id,
    payload: { name: updated.name, keywords: updated.keywords },
  });
  return ok(updated);
}

export async function registrarTasaCambio(
  deps: MoniAppDeps,
  input: { readonly rateScaled: number; readonly effectiveDate: CalendarDate; readonly source?: string }
): Promise<Result<ExchangeRateRecord, DomainError[]>> {
  const validated = createExchangeRateRecord({
    id: deps.ids.nextId("fx"),
    rateScaled: input.rateScaled,
    effectiveDate: input.effectiveDate,
    source: input.source ?? "MANUAL",
    createdAt: deps.clock.nowIso(),
  });
  if (!validated.ok) return validated;

  const saved = await deps.exchangeRates.save(validated.value);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "EXCHANGE_RATE_CREATED",
    entityType: "ExchangeRate",
    entityId: saved.id,
    payload: {
      rateScaled: saved.rateScaled,
      effectiveDate: saved.effectiveDate,
      source: saved.source,
    },
  });
  return ok(saved);
}

export async function obtenerTasaVigente(
  deps: MoniAppDeps,
  date?: CalendarDate
): Promise<Result<ExchangeRateRecord, DomainError[]>> {
  const rates = await deps.exchangeRates.list();
  return getEffectiveExchangeRate(rates, date ?? deps.clock.today());
}

export async function actualizarConfiguracion(
  deps: MoniAppDeps,
  patch: Partial<AppSettings>
): Promise<Result<AppSettings, DomainError[]>> {
  const current = await deps.settings.getSettings();
  const next: AppSettings = {
    defaultCurrency: patch.defaultCurrency ?? current.defaultCurrency,
    includePointsInLiquidity: patch.includePointsInLiquidity ?? current.includePointsInLiquidity,
    voiceHighConfidence: patch.voiceHighConfidence ?? current.voiceHighConfidence,
    voiceMediumConfidence: patch.voiceMediumConfidence ?? current.voiceMediumConfidence,
    voiceFuzzyThreshold: patch.voiceFuzzyThreshold ?? current.voiceFuzzyThreshold,
    globalReminders: patch.globalReminders ?? current.globalReminders,
  };

  if (next.voiceMediumConfidence >= next.voiceHighConfidence) {
    return errList([
      createDomainError(
        "INVALID_TRANSACTION",
        "El umbral de confianza media debe ser menor que el de confianza alta.",
        "voiceMediumConfidence"
      ),
    ]);
  }

  const saved = await deps.settings.saveSettings(next);
  await appendAuditEvent(deps.audit, deps.clock, deps.ids, {
    type: "SETTING_UPDATED",
    entityType: "AppSetting",
    entityId: "appSettings",
    payload: { before: current, after: saved },
  });
  return ok(saved);
}
