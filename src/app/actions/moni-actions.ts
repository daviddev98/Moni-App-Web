"use server";

import { revalidatePath } from "next/cache";
import {
  configureCardRemindersSchema,
  configureGlobalRemindersSchema,
  confirmPlannedMovementSchema,
  confirmVoiceDraftSchema,
  contributeSavingsGoalSchema,
  createAccountSchema,
  createAdjustmentSchema,
  createCardFinancingSchema,
  createCardPaymentSchema,
  createCategorySchema,
  createCreditCardSchema,
  createExchangeRateSchema,
  createExpenseSchema,
  createIncomeSchema,
  createPlannedMovementSchema,
  createSavingsGoalSchema,
  createTransferSchema,
  updateAccountSchema,
  updateCategorySchema,
  updateCreditCardSchema,
  updateSavingsGoalSchema,
  voidTransactionSchema,
} from "@/application/dto/schemas";
import {
  actualizarCuenta,
  archivarCuenta,
  crearCuenta,
} from "@/application/use-cases/account-use-cases";
import { verificarBitacora } from "@/application/use-cases/audit-use-cases";
import {
  crearFinanciamientoTarjeta,
  eliminarFinanciamientoTarjeta,
  registrarCuotaFinanciamiento,
} from "@/application/use-cases/card-financing-use-cases";
import {
  actualizarTarjeta,
  archivarTarjeta,
  configurarRecordatoriosGlobales,
  configurarRecordatoriosTarjeta,
  crearTarjeta,
} from "@/application/use-cases/card-use-cases";
import {
  actualizarMovimientoProyectado,
  cancelarMovimientoProyectado,
  confirmarMovimientoProyectado,
  crearMovimientoProyectado,
} from "@/application/use-cases/planned-use-cases";
import {
  abonarMetaAhorro,
  actualizarMetaAhorro,
  crearMetaAhorro,
  eliminarMetaAhorro,
} from "@/application/use-cases/savings-goal-use-cases";
import {
  actualizarCategoria,
  actualizarConfiguracion,
  crearCategoria,
  registrarTasaCambio,
} from "@/application/use-cases/settings-use-cases";
import {
  anularMovimiento,
  corregirMovimiento,
  registrarAjuste,
  registrarGasto,
  registrarIngreso,
  registrarPagoTarjeta,
  registrarTransferencia,
} from "@/application/use-cases/transaction-use-cases";
import {
  confirmarMovimientoDesdeVoz,
  interpretarDictado,
} from "@/application/use-cases/voice-use-cases";
import type { DomainError } from "@/domain/shared/errors";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";
import type { z } from "zod";

export type ActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly errors: readonly { readonly field?: string; readonly message: string }[] };

function fromZodError(err: z.ZodError): ActionResult<never> {
  return {
    ok: false,
    errors: err.issues.map((issue) => ({
      field: issue.path.join(".") || undefined,
      message: issue.message,
    })),
  };
}

function fromDomainErrors(errors: readonly DomainError[]): ActionResult<never> {
  return {
    ok: false,
    errors: errors.map((e) => ({ field: e.field, message: e.message })),
  };
}

function refreshAllViews() {
  revalidatePath("/", "layout");
}

// --- ACCOUNTS ---

export async function createAccountAction(input: unknown) {
  const parsed = createAccountSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await crearCuenta(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateAccountAction(input: unknown) {
  const parsed = updateAccountSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, ...patch } = parsed.data;
  const res = await actualizarCuenta(getMoniDeps(), id, patch);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function archiveAccountAction(accountId: string) {
  const res = await archivarCuenta(getMoniDeps(), accountId);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

// --- CREDIT CARDS ---

export async function createCardAction(input: unknown) {
  const parsed = createCreditCardSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await crearTarjeta(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateCardAction(input: unknown) {
  const parsed = updateCreditCardSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, ...patch } = parsed.data;
  const res = await actualizarTarjeta(getMoniDeps(), id, patch);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function archiveCardAction(cardId: string) {
  const res = await archivarTarjeta(getMoniDeps(), cardId);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateCardRemindersAction(input: unknown) {
  const parsed = configureCardRemindersSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { cardId, ...settings } = parsed.data;
  const res = await configurarRecordatoriosTarjeta(getMoniDeps(), cardId, settings);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateGlobalRemindersAction(input: unknown) {
  const parsed = configureGlobalRemindersSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await configurarRecordatoriosGlobales(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

// --- TRANSACTIONS ---

export async function createExpenseAction(input: unknown) {
  const parsed = createExpenseSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await registrarGasto(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function createIncomeAction(input: unknown) {
  const parsed = createIncomeSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await registrarIngreso(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function createTransferAction(input: unknown) {
  const parsed = createTransferSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await registrarTransferencia(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function createCardPaymentAction(input: unknown) {
  const parsed = createCardPaymentSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await registrarPagoTarjeta(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function createAdjustmentAction(input: unknown) {
  const parsed = createAdjustmentSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await registrarAjuste(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function voidTransactionAction(input: unknown) {
  const parsed = voidTransactionSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await anularMovimiento(getMoniDeps(), parsed.data.transactionId, parsed.data.reason);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function correctTransactionAction(input: {
  transactionId: string;
  type?: "GASTO" | "INGRESO" | "TRANSFERENCIA" | "PAGO_TARJETA" | "AJUSTE" | "RETIRO_EFECTIVO";
  date?: string;
  amountCents?: number;
  currency?: "HNL" | "USD";
  sourceAccountId?: string | null;
  sourceCardId?: string | null;
  destinationAccountId?: string | null;
  destinationCardId?: string | null;
  categoryId?: string | null;
  adjustmentDirection?: "INCREASE" | "DECREASE" | null;
  description?: string;
  receiptImage?: string | null;
  reason: string;
}) {
  const res = await corregirMovimiento(getMoniDeps(), input.transactionId, input);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

// --- PLANNED MOVEMENTS ---

export async function createPlannedAction(input: unknown) {
  const parsed = createPlannedMovementSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await crearMovimientoProyectado(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updatePlannedAction(
  id: string,
  patch: { expectedDate?: string; amountCents?: number; description?: string; includeInAvailable?: boolean }
) {
  const res = await actualizarMovimientoProyectado(getMoniDeps(), id, patch);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function confirmPlannedAction(input: unknown) {
  const parsed = confirmPlannedMovementSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await confirmarMovimientoProyectado(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function cancelPlannedAction(plannedMovementId: string) {
  const res = await cancelarMovimientoProyectado(getMoniDeps(), plannedMovementId);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

// --- VOICE ---

export async function parseVoiceTranscriptAction(transcript: string) {
  const result = await interpretarDictado(getMoniDeps(), transcript);
  return { ok: true as const, data: result };
}

export async function confirmVoiceDraftAction(input: unknown) {
  const parsed = confirmVoiceDraftSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await confirmarMovimientoDesdeVoz(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

// --- CATEGORIES, FX, SETTINGS & AUDIT ---

export async function createCategoryAction(input: unknown) {
  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await crearCategoria(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateCategoryAction(input: unknown) {
  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, ...patch } = parsed.data;
  const res = await actualizarCategoria(getMoniDeps(), id, patch);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function createExchangeRateAction(input: unknown) {
  const parsed = createExchangeRateSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await registrarTasaCambio(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateAppSettingsAction(patch: {
  defaultCurrency?: "HNL" | "USD";
  includePointsInLiquidity?: boolean;
  voiceHighConfidence?: number;
  voiceMediumConfidence?: number;
  voiceFuzzyThreshold?: number;
}) {
  const res = await actualizarConfiguracion(getMoniDeps(), patch);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function verifyAuditAction() {
  const result = await verificarBitacora(getMoniDeps());
  return { ok: true as const, data: result };
}

// --- SAVINGS GOALS ---

export async function createSavingsGoalAction(input: unknown) {
  const parsed = createSavingsGoalSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await crearMetaAhorro(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function updateSavingsGoalAction(input: unknown) {
  const parsed = updateSavingsGoalSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, ...patch } = parsed.data;
  const res = await actualizarMetaAhorro(getMoniDeps(), id, patch);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function contributeSavingsGoalAction(input: unknown) {
  const parsed = contributeSavingsGoalSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await abonarMetaAhorro(getMoniDeps(), parsed.data.id, parsed.data.deltaCents);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function deleteSavingsGoalAction(id: string) {
  const res = await eliminarMetaAhorro(getMoniDeps(), id);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

// --- CARD FINANCINGS (INTRA / EXTRA) ---

export async function createCardFinancingAction(input: unknown) {
  const parsed = createCardFinancingSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const res = await crearFinanciamientoTarjeta(getMoniDeps(), parsed.data);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function payCardFinancingInstallmentAction(id: string) {
  const res = await registrarCuotaFinanciamiento(getMoniDeps(), id);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}

export async function deleteCardFinancingAction(id: string) {
  const res = await eliminarFinanciamientoTarjeta(getMoniDeps(), id);
  if (!res.ok) return fromDomainErrors(res.error);
  refreshAllViews();
  return { ok: true as const, data: res.value };
}
