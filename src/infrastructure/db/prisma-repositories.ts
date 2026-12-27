import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  AuditEventType,
  AuditLogEntry,
  AuditLogFilter,
  AuditLogRepository,
} from "@/application/ports/audit-log";
import { SystemHondurasClock } from "@/application/ports/clock";
import { CryptoIdGenerator } from "@/application/ports/id-generator";
import {
  DEFAULT_APP_SETTINGS,
  type AccountRepository,
  type AppSettings,
  type AppSettingsRepository,
  type CardFinancingRepository,
  type CategoryRepository,
  type CreditCardRepository,
  type ExchangeRateRepository,
  type MoniAppDeps,
  type PlannedMovementRepository,
  type SavingsGoalRepository,
  type TransactionFilter,
  type TransactionRepository,
} from "@/application/ports/repositories";
import {
  isCardNetwork,
  isCardStyle,
  normalizeAlias,
  type Account,
  type AccountType,
} from "@/domain/finance/account";
import type {
  CardFinancing,
  CardFinancingStatus,
  CardFinancingType,
} from "@/domain/finance/card-financing";
import type { Category, CategoryKind } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import type {
  PlannedMovement,
  PlannedMovementStatus,
  PlannedMovementType,
} from "@/domain/finance/projection";
import type { RecurrenceFrequency } from "@/domain/finance/recurrence";
import type { SavingsGoal, SavingsGoalStatus } from "@/domain/finance/savings-goal";
import type {
  AdjustmentDirection,
  Transaction,
  TransactionOrigin,
  TransactionStatus,
  TransactionType,
} from "@/domain/finance/transaction";
import type { ExchangeRateRecord } from "@/domain/shared/exchange-rate";
import type { Currency } from "@/domain/shared/money";
import { DeterministicSpanishVoiceParser } from "../voice/deterministic-spanish-voice-parser";
import { LlmVoiceParserAdapter } from "../voice/llm-voice-parser-adapter";
import { createSeededInMemoryMoniDeps } from "./in-memory-repositories";
import { getPrismaClient } from "./prisma";

type AccountRow = Prisma.AccountGetPayload<{ include: { aliases: true } }>;
type CardRow = Prisma.CreditCardGetPayload<{ include: { aliases: true } }>;
type CategoryRow = Prisma.CategoryGetPayload<{ include: { keywords: true } }>;
type TxRow = Prisma.TransactionGetPayload<Record<string, never>>;
type PlannedRow = Prisma.PlannedMovementGetPayload<Record<string, never>>;
type RateRow = Prisma.ExchangeRateGetPayload<Record<string, never>>;
type AuditRow = Prisma.AuditLogEntryGetPayload<Record<string, never>>;
type SavingsGoalRow = Prisma.SavingsGoalGetPayload<Record<string, never>>;
type CardFinancingRow = Prisma.CardFinancingGetPayload<Record<string, never>>;

function mapAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    type: row.type as AccountType,
    institution: row.institution,
    currency: row.currency as Currency,
    initialBalanceCents: row.initialBalanceCents,
    initialBalanceDate: row.initialBalanceDate,
    includeInLiquidity: row.includeInLiquidity,
    color: row.color,
    cardStyle: isCardStyle(row.cardStyle) ? row.cardStyle : "GLASS_DARK",
    cardNetwork: isCardNetwork(row.cardNetwork) ? row.cardNetwork : null,
    bankLogo: row.bankLogo ?? null,
    archived: row.archived,
    aliases: row.aliases.map((a) => a.alias),
  };
}

function parseReminderDaysJson(json: string | null): number[] | null {
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    if (Array.isArray(parsed) && parsed.every((n) => typeof n === "number" && Number.isInteger(n))) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function mapCard(row: CardRow): CreditCard {
  return {
    id: row.id,
    name: row.name,
    bank: row.bank,
    description: row.description,
    initialDebtHnlCents: row.initialDebtHnlCents,
    initialDebtUsdCents: row.initialDebtUsdCents,
    initialBalanceDate: row.initialBalanceDate,
    statementDay: row.statementDay,
    paymentDueDay: row.paymentDueDay,
    remindersEnabled: row.remindersEnabled,
    reminderDaysBefore: parseReminderDaysJson(row.reminderDaysBeforeJson),
    reminderForStatement: row.reminderForStatement,
    reminderForPayment: row.reminderForPayment,
    creditLimitHnlCents: row.creditLimitHnlCents,
    creditLimitUsdCents: row.creditLimitUsdCents,
    color: row.color,
    cardStyle: isCardStyle(row.cardStyle) ? row.cardStyle : "GLASS_DARK",
    cardNetwork: isCardNetwork(row.cardNetwork) ? row.cardNetwork : null,
    bankLogo: row.bankLogo ?? null,
    archived: row.archived,
    aliases: row.aliases.map((a) => a.alias),
  };
}

function mapCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as CategoryKind,
    icon: row.icon,
    color: row.color,
    keywords: row.keywords.map((k) => k.keyword),
  };
}

function mapTransaction(row: TxRow): Transaction {
  return {
    id: row.id,
    date: row.date,
    type: row.type as TransactionType,
    amountCents: row.amountCents,
    currency: row.currency as Currency,
    sourceAccountId: row.sourceAccountId,
    sourceCardId: row.sourceCardId,
    destinationAccountId: row.destinationAccountId,
    destinationCardId: row.destinationCardId,
    destinationAmountCents: row.destinationAmountCents,
    destinationCurrency: (row.destinationCurrency as Currency | null) ?? null,
    sourceDebitedCents: row.sourceDebitedCents,
    sourceCurrency: (row.sourceCurrency as Currency | null) ?? null,
    appliedExchangeRateScaled: row.appliedExchangeRateScaled,
    categoryId: row.categoryId,
    description: row.description,
    origin: row.origin as TransactionOrigin,
    originalTranscript: row.originalTranscript,
    parserUsed: row.parserUsed,
    confidence: row.confidence,
    status: row.status as TransactionStatus,
    voidReason: row.voidReason,
    plannedMovementId: row.plannedMovementId,
    adjustmentDirection: (row.adjustmentDirection as AdjustmentDirection | null) ?? null,
    countAdjustmentInReports: row.countAdjustmentInReports,
    receiptImage: row.receiptImage ?? null,
  };
}

function mapPlanned(row: PlannedRow): PlannedMovement {
  return {
    id: row.id,
    expectedDate: row.expectedDate,
    type: row.type as PlannedMovementType,
    amountCents: row.amountCents,
    currency: row.currency as Currency,
    sourceAccountId: row.sourceAccountId,
    sourceCardId: row.sourceCardId,
    destinationAccountId: row.destinationAccountId,
    destinationCardId: row.destinationCardId,
    categoryId: row.categoryId,
    description: row.description,
    includeInAvailable: row.includeInAvailable,
    recurrence: row.recurrence as RecurrenceFrequency,
    status: row.status as PlannedMovementStatus,
    confirmedTransactionId: row.confirmedTransactionId,
  };
}

function mapRate(row: RateRow): ExchangeRateRecord {
  return {
    id: row.id,
    rateScaled: row.rateScaled,
    effectiveDate: row.effectiveDate,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapAudit(row: AuditRow): AuditLogEntry {
  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(row.payloadJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = { raw: row.payloadJson };
  }
  return {
    id: row.id,
    sequence: row.sequence,
    type: row.type as AuditEventType,
    entityType: row.entityType,
    entityId: row.entityId,
    payload,
    previousHash: row.previousHash,
    hash: row.hash,
    createdAt: row.createdAt,
  };
}

function mapSavingsGoal(row: SavingsGoalRow): SavingsGoal {
  return {
    id: row.id,
    name: row.name,
    targetAmountCents: row.targetAmountCents,
    currentAmountCents: row.currentAmountCents,
    currency: row.currency as Currency,
    targetDate: row.targetDate,
    linkedAccountId: row.linkedAccountId,
    color: row.color,
    notes: row.notes,
    status: row.status as SavingsGoalStatus,
  };
}

function mapCardFinancing(row: CardFinancingRow): CardFinancing {
  return {
    id: row.id,
    cardId: row.cardId,
    type: row.type as CardFinancingType,
    description: row.description,
    currency: row.currency as Currency,
    principalCents: row.principalCents,
    commissionCents: row.commissionCents,
    installmentCents: row.installmentCents,
    totalInstallments: row.totalInstallments,
    paidInstallments: row.paidInstallments,
    startDate: row.startDate,
    status: row.status as CardFinancingStatus,
  };
}

export function createPrismaMoniDeps(client: PrismaClient = getPrismaClient()): MoniAppDeps {
  const accounts: AccountRepository = {
    async list(opts) {
      const rows = await client.account.findMany({
        where: opts?.includeArchived ? undefined : { archived: false },
        include: { aliases: true },
        orderBy: [{ archived: "asc" }, { name: "asc" }],
      });
      return rows.map(mapAccount);
    },
    async findById(id) {
      const row = await client.account.findUnique({
        where: { id },
        include: { aliases: true },
      });
      return row ? mapAccount(row) : null;
    },
    async save(account) {
      const row = await client.account.create({
        data: {
          id: account.id,
          name: account.name,
          type: account.type,
          institution: account.institution,
          currency: account.currency,
          initialBalanceCents: account.initialBalanceCents,
          initialBalanceDate: account.initialBalanceDate,
          includeInLiquidity: account.includeInLiquidity,
          color: account.color,
          cardStyle: account.cardStyle ?? "GLASS_DARK",
          cardNetwork: account.cardNetwork ?? null,
          bankLogo: account.bankLogo ?? null,
          archived: account.archived,
          aliases: {
            create: account.aliases.map((alias) => ({
              alias,
              normalizedAlias: normalizeAlias(alias),
            })),
          },
        },
        include: { aliases: true },
      });
      return mapAccount(row);
    },
    async update(account) {
      const row = await client.$transaction(async (tx) => {
        await tx.accountAlias.deleteMany({ where: { accountId: account.id } });
        return tx.account.update({
          where: { id: account.id },
          data: {
            name: account.name,
            type: account.type,
            institution: account.institution,
            currency: account.currency,
            initialBalanceCents: account.initialBalanceCents,
            initialBalanceDate: account.initialBalanceDate,
            includeInLiquidity: account.includeInLiquidity,
            color: account.color,
            cardStyle: account.cardStyle ?? "GLASS_DARK",
            cardNetwork: account.cardNetwork ?? null,
            bankLogo: account.bankLogo ?? null,
            archived: account.archived,
            aliases: {
              create: account.aliases.map((alias) => ({
                alias,
                normalizedAlias: normalizeAlias(alias),
              })),
            },
          },
          include: { aliases: true },
        });
      });
      return mapAccount(row);
    },
  };

  const cards: CreditCardRepository = {
    async list(opts) {
      const rows = await client.creditCard.findMany({
        where: opts?.includeArchived ? undefined : { archived: false },
        include: { aliases: true },
        orderBy: [{ archived: "asc" }, { name: "asc" }],
      });
      return rows.map(mapCard);
    },
    async findById(id) {
      const row = await client.creditCard.findUnique({
        where: { id },
        include: { aliases: true },
      });
      return row ? mapCard(row) : null;
    },
    async save(card) {
      const row = await client.creditCard.create({
        data: {
          id: card.id,
          name: card.name,
          bank: card.bank,
          description: card.description,
          initialDebtHnlCents: card.initialDebtHnlCents,
          initialDebtUsdCents: card.initialDebtUsdCents,
          initialBalanceDate: card.initialBalanceDate,
          statementDay: card.statementDay,
          paymentDueDay: card.paymentDueDay,
          remindersEnabled: card.remindersEnabled,
          reminderDaysBeforeJson:
            card.reminderDaysBefore !== null ? JSON.stringify(card.reminderDaysBefore) : null,
          reminderForStatement: card.reminderForStatement,
          reminderForPayment: card.reminderForPayment,
          creditLimitHnlCents: card.creditLimitHnlCents,
          creditLimitUsdCents: card.creditLimitUsdCents,
          color: card.color ?? "#dc2626",
          cardStyle: card.cardStyle ?? "GLASS_DARK",
          cardNetwork: card.cardNetwork ?? null,
          bankLogo: card.bankLogo ?? null,
          archived: card.archived,
          aliases: {
            create: card.aliases.map((alias) => ({
              alias,
              normalizedAlias: normalizeAlias(alias),
            })),
          },
        },
        include: { aliases: true },
      });
      return mapCard(row);
    },
    async update(card) {
      const row = await client.$transaction(async (tx) => {
        await tx.creditCardAlias.deleteMany({ where: { cardId: card.id } });
        return tx.creditCard.update({
          where: { id: card.id },
          data: {
            name: card.name,
            bank: card.bank,
            description: card.description,
            initialDebtHnlCents: card.initialDebtHnlCents,
            initialDebtUsdCents: card.initialDebtUsdCents,
            initialBalanceDate: card.initialBalanceDate,
            statementDay: card.statementDay,
            paymentDueDay: card.paymentDueDay,
            remindersEnabled: card.remindersEnabled,
            reminderDaysBeforeJson:
              card.reminderDaysBefore !== null ? JSON.stringify(card.reminderDaysBefore) : null,
            reminderForStatement: card.reminderForStatement,
            reminderForPayment: card.reminderForPayment,
            creditLimitHnlCents: card.creditLimitHnlCents,
            creditLimitUsdCents: card.creditLimitUsdCents,
            color: card.color ?? "#dc2626",
            cardStyle: card.cardStyle ?? "GLASS_DARK",
            cardNetwork: card.cardNetwork ?? null,
            bankLogo: card.bankLogo ?? null,
            archived: card.archived,
            aliases: {
              create: card.aliases.map((alias) => ({
                alias,
                normalizedAlias: normalizeAlias(alias),
              })),
            },
          },
          include: { aliases: true },
        });
      });
      return mapCard(row);
    },
  };

  const categories: CategoryRepository = {
    async list() {
      const rows = await client.category.findMany({
        include: { keywords: true },
        orderBy: [{ kind: "asc" }, { name: "asc" }],
      });
      return rows.map(mapCategory);
    },
    async findById(id) {
      const row = await client.category.findUnique({
        where: { id },
        include: { keywords: true },
      });
      return row ? mapCategory(row) : null;
    },
    async save(category) {
      const row = await client.category.create({
        data: {
          id: category.id,
          name: category.name,
          kind: category.kind,
          icon: category.icon,
          color: category.color,
          keywords: {
            create: category.keywords.map((keyword) => ({
              keyword,
              normalizedKeyword: normalizeAlias(keyword),
            })),
          },
        },
        include: { keywords: true },
      });
      return mapCategory(row);
    },
    async update(category) {
      const row = await client.$transaction(async (tx) => {
        await tx.categoryKeyword.deleteMany({ where: { categoryId: category.id } });
        return tx.category.update({
          where: { id: category.id },
          data: {
            name: category.name,
            kind: category.kind,
            icon: category.icon,
            color: category.color,
            keywords: {
              create: category.keywords.map((keyword) => ({
                keyword,
                normalizedKeyword: normalizeAlias(keyword),
              })),
            },
          },
          include: { keywords: true },
        });
      });
      return mapCategory(row);
    },
  };

  const transactions: TransactionRepository = {
    async list(filter?: TransactionFilter) {
      const where: Prisma.TransactionWhereInput = {};
      if (filter?.fromDate || filter?.toDate) {
        where.date = {
          ...(filter.fromDate ? { gte: filter.fromDate } : {}),
          ...(filter.toDate ? { lte: filter.toDate } : {}),
        };
      }
      if (filter?.type) where.type = filter.type;
      if (filter?.categoryId) where.categoryId = filter.categoryId;
      if (filter?.currency) where.currency = filter.currency;
      if (filter?.origin) where.origin = filter.origin;
      if (filter?.status) where.status = filter.status;
      if (filter?.accountId) {
        where.OR = [
          { sourceAccountId: filter.accountId },
          { destinationAccountId: filter.accountId },
        ];
      }
      if (filter?.cardId) {
        where.OR = [{ sourceCardId: filter.cardId }, { destinationCardId: filter.cardId }];
      }
      if (filter?.search) {
        where.description = { contains: filter.search };
      }

      const rows = await client.transaction.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });
      return rows.map(mapTransaction);
    },
    async findById(id) {
      const row = await client.transaction.findUnique({ where: { id } });
      return row ? mapTransaction(row) : null;
    },
    async save(tx) {
      const row = await client.transaction.create({
        data: {
          id: tx.id,
          date: tx.date,
          type: tx.type,
          amountCents: tx.amountCents,
          currency: tx.currency,
          sourceAccountId: tx.sourceAccountId,
          sourceCardId: tx.sourceCardId,
          destinationAccountId: tx.destinationAccountId,
          destinationCardId: tx.destinationCardId,
          destinationAmountCents: tx.destinationAmountCents,
          destinationCurrency: tx.destinationCurrency,
          sourceDebitedCents: tx.sourceDebitedCents,
          sourceCurrency: tx.sourceCurrency,
          appliedExchangeRateScaled: tx.appliedExchangeRateScaled,
          categoryId: tx.categoryId,
          description: tx.description,
          origin: tx.origin,
          originalTranscript: tx.originalTranscript,
          parserUsed: tx.parserUsed,
          confidence: tx.confidence,
          status: tx.status,
          voidReason: tx.voidReason,
          plannedMovementId: tx.plannedMovementId,
          adjustmentDirection: tx.adjustmentDirection,
          countAdjustmentInReports: tx.countAdjustmentInReports,
          receiptImage: tx.receiptImage ?? null,
        },
      });
      return mapTransaction(row);
    },
    async update(tx) {
      const row = await client.transaction.update({
        where: { id: tx.id },
        data: {
          type: tx.type,
          date: tx.date,
          amountCents: tx.amountCents,
          currency: tx.currency,
          sourceAccountId: tx.sourceAccountId,
          sourceCardId: tx.sourceCardId,
          destinationAccountId: tx.destinationAccountId,
          destinationCardId: tx.destinationCardId,
          categoryId: tx.categoryId,
          adjustmentDirection: tx.adjustmentDirection,
          description: tx.description,
          receiptImage: tx.receiptImage ?? null,
          status: tx.status,
          voidReason: tx.voidReason,
        },
      });
      return mapTransaction(row);
    },
  };

  const planned: PlannedMovementRepository = {
    async list() {
      const rows = await client.plannedMovement.findMany({
        orderBy: [{ expectedDate: "asc" }, { createdAt: "asc" }],
      });
      return rows.map(mapPlanned);
    },
    async findById(id) {
      const row = await client.plannedMovement.findUnique({ where: { id } });
      return row ? mapPlanned(row) : null;
    },
    async save(pm) {
      const row = await client.plannedMovement.create({
        data: {
          id: pm.id,
          expectedDate: pm.expectedDate,
          type: pm.type,
          amountCents: pm.amountCents,
          currency: pm.currency,
          sourceAccountId: pm.sourceAccountId,
          sourceCardId: pm.sourceCardId,
          destinationAccountId: pm.destinationAccountId,
          destinationCardId: pm.destinationCardId,
          categoryId: pm.categoryId,
          description: pm.description,
          includeInAvailable: pm.includeInAvailable,
          recurrence: pm.recurrence,
          status: pm.status,
          confirmedTransactionId: pm.confirmedTransactionId,
        },
      });
      return mapPlanned(row);
    },
    async update(pm) {
      const row = await client.plannedMovement.update({
        where: { id: pm.id },
        data: {
          expectedDate: pm.expectedDate,
          type: pm.type,
          amountCents: pm.amountCents,
          currency: pm.currency,
          sourceAccountId: pm.sourceAccountId,
          sourceCardId: pm.sourceCardId,
          destinationAccountId: pm.destinationAccountId,
          destinationCardId: pm.destinationCardId,
          categoryId: pm.categoryId,
          description: pm.description,
          includeInAvailable: pm.includeInAvailable,
          recurrence: pm.recurrence,
          status: pm.status,
          confirmedTransactionId: pm.confirmedTransactionId,
        },
      });
      return mapPlanned(row);
    },
    async confirmAtomically(pm, tx) {
      await client.$transaction(async (trx) => {
        const current = await trx.plannedMovement.findUnique({ where: { id: pm.id } });
        if (!current || current.status !== "PENDIENTE") {
          throw new Error("El movimiento proyectado ya no está pendiente.");
        }
        await trx.transaction.create({
          data: {
            id: tx.id,
            date: tx.date,
            type: tx.type,
            amountCents: tx.amountCents,
            currency: tx.currency,
            sourceAccountId: tx.sourceAccountId,
            sourceCardId: tx.sourceCardId,
            destinationAccountId: tx.destinationAccountId,
            destinationCardId: tx.destinationCardId,
            destinationAmountCents: tx.destinationAmountCents,
            destinationCurrency: tx.destinationCurrency,
            sourceDebitedCents: tx.sourceDebitedCents,
            sourceCurrency: tx.sourceCurrency,
            appliedExchangeRateScaled: tx.appliedExchangeRateScaled,
            categoryId: tx.categoryId,
            description: tx.description,
            origin: tx.origin,
            originalTranscript: tx.originalTranscript,
            parserUsed: tx.parserUsed,
            confidence: tx.confidence,
            status: tx.status,
            voidReason: tx.voidReason,
            plannedMovementId: tx.plannedMovementId,
            adjustmentDirection: tx.adjustmentDirection,
            countAdjustmentInReports: tx.countAdjustmentInReports,
          },
        });
        await trx.plannedMovement.update({
          where: { id: pm.id },
          data: {
            status: "CONFIRMADO",
            confirmedTransactionId: tx.id,
          },
        });
      });
    },
  };

  const exchangeRates: ExchangeRateRepository = {
    async list() {
      const rows = await client.exchangeRate.findMany({
        orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
      });
      return rows.map(mapRate);
    },
    async save(rate) {
      const row = await client.exchangeRate.create({
        data: {
          id: rate.id,
          rateScaled: rate.rateScaled,
          effectiveDate: rate.effectiveDate,
          source: rate.source,
        },
      });
      return mapRate(row);
    },
  };

  const settings: AppSettingsRepository = {
    async getSettings() {
      const row = await client.appSetting.findUnique({ where: { key: "appSettings" } });
      if (!row) return DEFAULT_APP_SETTINGS;
      try {
        const parsed = JSON.parse(row.value) as Partial<AppSettings>;
        return {
          ...DEFAULT_APP_SETTINGS,
          ...parsed,
          globalReminders: {
            ...DEFAULT_APP_SETTINGS.globalReminders,
            ...(parsed.globalReminders ?? {}),
          },
        };
      } catch {
        return DEFAULT_APP_SETTINGS;
      }
    },
    async saveSettings(next) {
      await client.appSetting.upsert({
        where: { key: "appSettings" },
        create: { key: "appSettings", value: JSON.stringify(next) },
        update: { value: JSON.stringify(next) },
      });
      return next;
    },
  };

  const audit: AuditLogRepository = {
    async getLatest() {
      const row = await client.auditLogEntry.findFirst({ orderBy: { sequence: "desc" } });
      return row ? mapAudit(row) : null;
    },
    async append(entry) {
      const row = await client.auditLogEntry.create({
        data: {
          id: entry.id,
          sequence: entry.sequence,
          type: entry.type,
          entityType: entry.entityType,
          entityId: entry.entityId,
          payloadJson: JSON.stringify(entry.payload),
          previousHash: entry.previousHash,
          hash: entry.hash,
          createdAt: entry.createdAt,
        },
      });
      return mapAudit(row);
    },
    async list(filter?: AuditLogFilter) {
      const where: Prisma.AuditLogEntryWhereInput = {};
      if (filter?.type) where.type = filter.type;
      if (filter?.fromDate || filter?.toDate) {
        where.createdAt = {
          ...(filter.fromDate ? { gte: `${filter.fromDate}T00:00:00.000Z` } : {}),
          ...(filter.toDate ? { lte: `${filter.toDate}T23:59:59.999Z` } : {}),
        };
      }
      const rows = await client.auditLogEntry.findMany({
        where,
        orderBy: { sequence: "desc" },
        take: filter?.limit ?? 200,
      });
      return rows.map(mapAudit);
    },
    async listAllOrdered() {
      const rows = await client.auditLogEntry.findMany({ orderBy: { sequence: "asc" } });
      return rows.map(mapAudit);
    },
  };

  const savingsGoals: SavingsGoalRepository = {
    async list() {
      const rows = await client.savingsGoal.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      });
      return rows.map(mapSavingsGoal);
    },
    async findById(id) {
      const row = await client.savingsGoal.findUnique({ where: { id } });
      return row ? mapSavingsGoal(row) : null;
    },
    async save(goal) {
      const row = await client.savingsGoal.create({
        data: {
          id: goal.id,
          name: goal.name,
          targetAmountCents: goal.targetAmountCents,
          currentAmountCents: goal.currentAmountCents,
          currency: goal.currency,
          targetDate: goal.targetDate,
          linkedAccountId: goal.linkedAccountId,
          color: goal.color,
          notes: goal.notes,
          status: goal.status,
        },
      });
      return mapSavingsGoal(row);
    },
    async update(goal) {
      const row = await client.savingsGoal.update({
        where: { id: goal.id },
        data: {
          name: goal.name,
          targetAmountCents: goal.targetAmountCents,
          currentAmountCents: goal.currentAmountCents,
          currency: goal.currency,
          targetDate: goal.targetDate,
          linkedAccountId: goal.linkedAccountId,
          color: goal.color,
          notes: goal.notes,
          status: goal.status,
        },
      });
      return mapSavingsGoal(row);
    },
    async delete(id) {
      await client.savingsGoal.delete({ where: { id } });
    },
  };

  const cardFinancings: CardFinancingRepository = {
    async listByCard(cardId) {
      const rows = await client.cardFinancing.findMany({
        where: { cardId },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      });
      return rows.map(mapCardFinancing);
    },
    async listAll() {
      const rows = await client.cardFinancing.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      });
      return rows.map(mapCardFinancing);
    },
    async findById(id) {
      const row = await client.cardFinancing.findUnique({ where: { id } });
      return row ? mapCardFinancing(row) : null;
    },
    async save(f) {
      const row = await client.cardFinancing.create({
        data: {
          id: f.id,
          cardId: f.cardId,
          type: f.type,
          description: f.description,
          currency: f.currency,
          principalCents: f.principalCents,
          commissionCents: f.commissionCents,
          installmentCents: f.installmentCents,
          totalInstallments: f.totalInstallments,
          paidInstallments: f.paidInstallments,
          startDate: f.startDate,
          status: f.status,
        },
      });
      return mapCardFinancing(row);
    },
    async update(f) {
      const row = await client.cardFinancing.update({
        where: { id: f.id },
        data: {
          type: f.type,
          description: f.description,
          currency: f.currency,
          principalCents: f.principalCents,
          commissionCents: f.commissionCents,
          installmentCents: f.installmentCents,
          totalInstallments: f.totalInstallments,
          paidInstallments: f.paidInstallments,
          startDate: f.startDate,
          status: f.status,
        },
      });
      return mapCardFinancing(row);
    },
    async delete(id) {
      await client.cardFinancing.delete({ where: { id } });
    },
  };

  return {
    accounts,
    cards,
    categories,
    transactions,
    planned,
    savingsGoals,
    cardFinancings,
    exchangeRates,
    settings,
    audit,
    clock: new SystemHondurasClock(),
    ids: new CryptoIdGenerator(),
    voiceParser: new DeterministicSpanishVoiceParser(),
    llmVoiceParser: new LlmVoiceParserAdapter({ apiKey: process.env.MONI_LLM_API_KEY }),
  };
}

const globalForMoni = globalThis as unknown as {
  moniDeps: MoniAppDeps | undefined;
};

export function shouldUseInMemoryDemoMode(): boolean {
  const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";
  const forceDemo = process.env.MONI_DEMO_IN_MEMORY === "true";
  const dbUrl = process.env.DATABASE_URL?.trim() ?? "";
  return isVercel || forceDemo || !dbUrl.startsWith("file:");
}

export function getMoniDeps(): MoniAppDeps {
  if (!globalForMoni.moniDeps) {
    globalForMoni.moniDeps = shouldUseInMemoryDemoMode()
      ? createSeededInMemoryMoniDeps()
      : createPrismaMoniDeps(getPrismaClient());
  }
  return globalForMoni.moniDeps;
}
