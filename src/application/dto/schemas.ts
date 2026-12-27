import { z } from "zod";
import { MAX_CARD_DESCRIPTION_LENGTH } from "@/domain/finance/credit-card";

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato YYYY-MM-DD.");

const currencySchema = z.enum(["HNL", "USD"]);
const cardNetworkSchema = z.enum(["VISA", "MASTERCARD", "AMEX"]);
const cardStyleSchema = z.enum([
  "GLASS_DARK",
  "SOLID",
  "GRADIENT",
  "MINIMAL_LIGHT",
  "METALLIC",
  "WAVES",
]);
const bankLogoSchema = z.string().trim().max(150_000).nullable().optional();

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio.").max(80),
  type: z.enum(["AHORRO", "CORRIENTE", "EFECTIVO", "PUNTOS", "OTRO"]),
  institution: z.string().trim().max(80).nullable().optional(),
  currency: currencySchema,
  initialBalanceCents: z.number().int(),
  initialBalanceDate: calendarDateSchema,
  includeInLiquidity: z.boolean().default(true),
  color: z.string().trim().min(1).max(30).default("#0ea5e9"),
  cardStyle: cardStyleSchema.default("GLASS_DARK"),
  cardNetwork: cardNetworkSchema.nullable().optional(),
  bankLogo: bankLogoSchema,
  aliases: z.array(z.string().trim().min(1)).default([]),
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  id: z.string().min(1),
});

export const createCreditCardSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio.").max(60),
  bank: z.string().trim().min(1, "El banco es obligatorio.").max(60),
  description: z.string().trim().max(MAX_CARD_DESCRIPTION_LENGTH).nullable().optional(),
  initialDebtHnlCents: z.number().int(),
  initialDebtUsdCents: z.number().int(),
  initialBalanceDate: calendarDateSchema,
  statementDay: z.number().int().min(1).max(31).nullable().optional(),
  paymentDueDay: z.number().int().min(1).max(31).nullable().optional(),
  remindersEnabled: z.boolean().default(true),
  reminderDaysBefore: z.array(z.number().int().min(0).max(30)).nullable().optional(),
  reminderForStatement: z.boolean().default(false),
  reminderForPayment: z.boolean().default(true),
  creditLimitHnlCents: z.number().int().nonnegative().nullable().optional(),
  creditLimitUsdCents: z.number().int().nonnegative().nullable().optional(),
  color: z.string().trim().min(1).max(30).default("#dc2626"),
  cardStyle: cardStyleSchema.default("GLASS_DARK"),
  cardNetwork: cardNetworkSchema.nullable().optional(),
  bankLogo: bankLogoSchema,
  aliases: z.array(z.string().trim().min(1)).default([]),
});

export const updateCreditCardSchema = createCreditCardSchema.partial().extend({
  id: z.string().min(1),
});

export const configureCardRemindersSchema = z.object({
  cardId: z.string().min(1),
  remindersEnabled: z.boolean(),
  reminderDaysBefore: z.array(z.number().int().min(0).max(30)).nullable(),
  reminderForStatement: z.boolean(),
  reminderForPayment: z.boolean(),
});

export const configureGlobalRemindersSchema = z.object({
  enabled: z.boolean(),
  reminderDaysBefore: z.array(z.number().int().min(0).max(30)),
  reminderForStatement: z.boolean(),
  reminderForPayment: z.boolean(),
});

export const createExpenseSchema = z.object({
  date: calendarDateSchema,
  amountCents: z.number().int().positive("El monto debe ser mayor que cero."),
  currency: currencySchema,
  sourceAccountId: z.string().nullable().optional(),
  sourceCardId: z.string().nullable().optional(),
  categoryId: z.string().min(1, "Selecciona una categoría."),
  description: z.string().trim().min(1, "La descripción es obligatoria.").max(180),
  appliedExchangeRateScaled: z.number().int().positive().nullable().optional(),
  receiptImage: z.string().max(450_000).nullable().optional(),
});

export const createIncomeSchema = z.object({
  date: calendarDateSchema,
  amountCents: z.number().int().positive("El monto debe ser mayor que cero."),
  currency: currencySchema,
  destinationAccountId: z.string().nullable().optional(),
  destinationCardId: z.string().nullable().optional(),
  categoryId: z.string().min(1, "Selecciona una categoría."),
  description: z.string().trim().min(1, "La descripción es obligatoria.").max(180),
});

export const createTransferSchema = z.object({
  date: calendarDateSchema,
  amountCents: z.number().int().positive("El monto debe ser mayor que cero."),
  sourceAccountId: z.string().min(1, "Selecciona cuenta origen."),
  destinationAccountId: z.string().min(1, "Selecciona cuenta destino."),
  description: z.string().trim().max(180).optional(),
  appliedExchangeRateScaled: z.number().int().positive().nullable().optional(),
});

export const createCardPaymentSchema = z.object({
  date: calendarDateSchema,
  debtAmountCents: z.number().int().positive("El monto debe ser mayor que cero."),
  debtCurrency: currencySchema,
  sourceAccountId: z.string().min(1, "Selecciona cuenta origen."),
  destinationCardId: z.string().min(1, "Selecciona tarjeta destino."),
  description: z.string().trim().max(180).optional(),
  appliedExchangeRateScaled: z.number().int().positive().nullable().optional(),
  sourceDebitedCentsOverride: z.number().int().positive().nullable().optional(),
});

export const createAdjustmentSchema = z.object({
  date: calendarDateSchema,
  amountCents: z.number().int().positive(),
  currency: currencySchema,
  accountId: z.string().nullable().optional(),
  cardId: z.string().nullable().optional(),
  adjustmentDirection: z.enum(["INCREASE", "DECREASE"]),
  countAdjustmentInReports: z.boolean().default(false),
  description: z.string().trim().min(1).max(180),
});

export const voidTransactionSchema = z.object({
  transactionId: z.string().min(1),
  reason: z.string().trim().min(1, "Debes indicar el motivo de anulación.").max(200),
});

export const createPlannedMovementSchema = z.object({
  expectedDate: calendarDateSchema,
  type: z.enum(["INGRESO", "GASTO", "PAGO_TARJETA", "TRANSFERENCIA"]),
  amountCents: z.number().int().positive(),
  currency: currencySchema,
  sourceAccountId: z.string().nullable().optional(),
  sourceCardId: z.string().nullable().optional(),
  destinationAccountId: z.string().nullable().optional(),
  destinationCardId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  description: z.string().trim().min(1).max(180),
  includeInAvailable: z.boolean().default(false),
  recurrence: z.enum(["NINGUNA", "MENSUAL", "QUINCENAL"]).default("NINGUNA"),
});

export const confirmPlannedMovementSchema = z.object({
  plannedMovementId: z.string().min(1),
  actualDate: calendarDateSchema.optional(),
  actualAmountCents: z.number().int().positive().optional(),
  appliedExchangeRateScaled: z.number().int().positive().nullable().optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(["GASTO", "INGRESO"]),
  icon: z.string().trim().min(1).max(40).default("Tag"),
  color: z.string().trim().min(1).max(30).default("#64748b"),
  keywords: z.array(z.string().trim().min(1)).default([]),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  id: z.string().min(1),
});

export const createExchangeRateSchema = z.object({
  rateScaled: z.number().int().positive(),
  effectiveDate: calendarDateSchema,
  source: z.string().trim().min(1).max(40).default("MANUAL"),
});

export const confirmVoiceDraftSchema = z.object({
  saveAsPlanned: z.boolean().default(false),
  operationType: z.enum(["GASTO", "INGRESO", "PAGO_TARJETA", "TRANSFERENCIA"]),
  amountCents: z.number().int().positive("Ingresa un monto mayor que cero."),
  currency: currencySchema,
  sourceAccountId: z.string().nullable().optional(),
  sourceCardId: z.string().nullable().optional(),
  destinationAccountId: z.string().nullable().optional(),
  destinationCardId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  date: calendarDateSchema,
  description: z.string().trim().min(1, "La descripción es obligatoria.").max(180),
  originalTranscript: z.string(),
  parserUsed: z.enum(["DETERMINISTIC", "LLM"]).default("DETERMINISTIC"),
  confidence: z.number().min(0).max(1).nullable().optional(),
  appliedExchangeRateScaled: z.number().int().positive().nullable().optional(),
  receiptImage: z.string().max(450_000).nullable().optional(),
  includeInAvailable: z.boolean().default(false),
  recurrence: z.enum(["NINGUNA", "MENSUAL", "QUINCENAL"]).default("NINGUNA"),
});

export const createSavingsGoalSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio.").max(80),
  targetAmountCents: z.number().int().positive("El monto objetivo debe ser mayor que cero."),
  currentAmountCents: z.number().int().nonnegative().default(0),
  currency: currencySchema,
  targetDate: calendarDateSchema.nullable().optional(),
  linkedAccountId: z.string().nullable().optional(),
  color: z.string().trim().min(1).max(30).default("#0ea5e9"),
  notes: z.string().trim().max(240).nullable().optional(),
  status: z.enum(["ACTIVA", "COMPLETADA", "ARCHIVADA"]).optional(),
});

export const updateSavingsGoalSchema = createSavingsGoalSchema.partial().extend({
  id: z.string().min(1),
});

export const contributeSavingsGoalSchema = z.object({
  id: z.string().min(1),
  deltaCents: z.number().int().refine((n) => n !== 0, "Ingresa un monto distinto de cero."),
});

export const createCardFinancingSchema = z.object({
  cardId: z.string().min(1),
  type: z.enum(["INTRAFINANCIAMIENTO", "EXTRAFINANCIAMIENTO"]),
  description: z.string().trim().min(1, "La descripción es obligatoria.").max(160),
  currency: currencySchema,
  principalCents: z.number().int().positive("El monto a financiar debe ser mayor que cero."),
  commissionCents: z.number().int().nonnegative().default(0),
  installmentCents: z.number().int().positive("El valor de cuota debe ser mayor que cero."),
  totalInstallments: z.number().int().min(1).max(120),
  paidInstallments: z.number().int().min(0).max(120).default(0),
  startDate: calendarDateSchema,
});
