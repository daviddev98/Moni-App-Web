import type { AuditLogEntry, AuditLogFilter, AuditLogRepository } from "@/application/ports/audit-log";
import { FixedClock, SystemHondurasClock, type Clock } from "@/application/ports/clock";
import { CryptoIdGenerator, SequentialIdGenerator, type IdGenerator } from "@/application/ports/id-generator";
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
import type { VoiceCommandParserAdapter } from "@/application/ports/voice-command-parser";
import type { Account } from "@/domain/finance/account";
import type { CardFinancing } from "@/domain/finance/card-financing";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import type { PlannedMovement } from "@/domain/finance/projection";
import type { SavingsGoal } from "@/domain/finance/savings-goal";
import type { Transaction } from "@/domain/finance/transaction";
import type { CalendarDate } from "@/domain/shared/dates";
import type { ExchangeRateRecord } from "@/domain/shared/exchange-rate";
import { DeterministicSpanishVoiceParser } from "@/infrastructure/voice/deterministic-spanish-voice-parser";
import { LlmVoiceParserAdapter } from "@/infrastructure/voice/llm-voice-parser-adapter";
import { buildHondurasDemoSeedData } from "./demo-seed-data";

export class InMemoryAuditLogRepository implements AuditLogRepository {
  entries: AuditLogEntry[] = [];

  async getLatest(): Promise<AuditLogEntry | null> {
    if (this.entries.length === 0) return null;
    return this.entries[this.entries.length - 1] ?? null;
  }

  async append(entry: AuditLogEntry): Promise<AuditLogEntry> {
    this.entries.push(entry);
    return entry;
  }

  async list(filter?: AuditLogFilter): Promise<AuditLogEntry[]> {
    let result = [...this.entries].reverse();
    if (filter?.type) result = result.filter((e) => e.type === filter.type);
    if (filter?.fromDate) result = result.filter((e) => e.createdAt.slice(0, 10) >= filter.fromDate!);
    if (filter?.toDate) result = result.filter((e) => e.createdAt.slice(0, 10) <= filter.toDate!);
    if (filter?.limit) result = result.slice(0, filter.limit);
    return result;
  }

  async listAllOrdered(): Promise<AuditLogEntry[]> {
    return [...this.entries].sort((a, b) => a.sequence - b.sequence);
  }
}

export function createInMemoryMoniDeps(options?: {
  today?: CalendarDate;
  clock?: Clock;
  ids?: IdGenerator;
  llmVoiceParser?: VoiceCommandParserAdapter;
}): MoniAppDeps & { auditStore: InMemoryAuditLogRepository } {
  const accountsMap = new Map<string, Account>();
  const cardsMap = new Map<string, CreditCard>();
  const categoriesMap = new Map<string, Category>();
  const transactionsMap = new Map<string, Transaction>();
  const plannedMap = new Map<string, PlannedMovement>();
  const savingsGoalsMap = new Map<string, SavingsGoal>();
  const financingsMap = new Map<string, CardFinancing>();
  const ratesList: ExchangeRateRecord[] = [];
  let appSettings: AppSettings = { ...DEFAULT_APP_SETTINGS };
  const auditStore = new InMemoryAuditLogRepository();

  const accounts: AccountRepository = {
    async list(opts) {
      const all = Array.from(accountsMap.values());
      return opts?.includeArchived ? all : all.filter((a) => !a.archived);
    },
    async findById(id) {
      return accountsMap.get(id) ?? null;
    },
    async save(account) {
      accountsMap.set(account.id, account);
      return account;
    },
    async update(account) {
      accountsMap.set(account.id, account);
      return account;
    },
  };

  const cards: CreditCardRepository = {
    async list(opts) {
      const all = Array.from(cardsMap.values());
      return opts?.includeArchived ? all : all.filter((c) => !c.archived);
    },
    async findById(id) {
      return cardsMap.get(id) ?? null;
    },
    async save(card) {
      cardsMap.set(card.id, card);
      return card;
    },
    async update(card) {
      cardsMap.set(card.id, card);
      return card;
    },
  };

  const categories: CategoryRepository = {
    async list() {
      return Array.from(categoriesMap.values());
    },
    async findById(id) {
      return categoriesMap.get(id) ?? null;
    },
    async save(cat) {
      categoriesMap.set(cat.id, cat);
      return cat;
    },
    async update(cat) {
      categoriesMap.set(cat.id, cat);
      return cat;
    },
  };

  const transactions: TransactionRepository = {
    async list(filter?: TransactionFilter) {
      let all = Array.from(transactionsMap.values());
      if (filter?.fromDate) all = all.filter((t) => t.date >= filter.fromDate!);
      if (filter?.toDate) all = all.filter((t) => t.date <= filter.toDate!);
      if (filter?.type) all = all.filter((t) => t.type === filter.type);
      if (filter?.accountId) {
        all = all.filter(
          (t) => t.sourceAccountId === filter.accountId || t.destinationAccountId === filter.accountId
        );
      }
      if (filter?.cardId) {
        all = all.filter(
          (t) => t.sourceCardId === filter.cardId || t.destinationCardId === filter.cardId
        );
      }
      if (filter?.categoryId) all = all.filter((t) => t.categoryId === filter.categoryId);
      if (filter?.currency) all = all.filter((t) => t.currency === filter.currency);
      if (filter?.origin) all = all.filter((t) => t.origin === filter.origin);
      if (filter?.status) all = all.filter((t) => t.status === filter.status);
      if (filter?.search) {
        const q = filter.search.toLowerCase();
        all = all.filter((t) => t.description.toLowerCase().includes(q));
      }
      return all.sort((a, b) => b.date.localeCompare(a.date));
    },
    async findById(id) {
      return transactionsMap.get(id) ?? null;
    },
    async save(tx) {
      transactionsMap.set(tx.id, tx);
      return tx;
    },
    async update(tx) {
      transactionsMap.set(tx.id, tx);
      return tx;
    },
  };

  const planned: PlannedMovementRepository = {
    async list() {
      return Array.from(plannedMap.values());
    },
    async findById(id) {
      return plannedMap.get(id) ?? null;
    },
    async save(pm) {
      plannedMap.set(pm.id, pm);
      return pm;
    },
    async update(pm) {
      plannedMap.set(pm.id, pm);
      return pm;
    },
    async confirmAtomically(pm, tx) {
      plannedMap.set(pm.id, pm);
      transactionsMap.set(tx.id, tx);
    },
  };

  const exchangeRates: ExchangeRateRepository = {
    async list() {
      return [...ratesList];
    },
    async save(rate) {
      ratesList.push(rate);
      return rate;
    },
  };

  const settings: AppSettingsRepository = {
    async getSettings() {
      return appSettings;
    },
    async saveSettings(next) {
      appSettings = next;
      return appSettings;
    },
  };

  const savingsGoals: SavingsGoalRepository = {
    async list() {
      return Array.from(savingsGoalsMap.values());
    },
    async findById(id) {
      return savingsGoalsMap.get(id) ?? null;
    },
    async save(goal) {
      savingsGoalsMap.set(goal.id, goal);
      return goal;
    },
    async update(goal) {
      savingsGoalsMap.set(goal.id, goal);
      return goal;
    },
    async delete(id) {
      savingsGoalsMap.delete(id);
    },
  };

  const cardFinancings: CardFinancingRepository = {
    async listByCard(cardId) {
      return Array.from(financingsMap.values()).filter((f) => f.cardId === cardId);
    },
    async listAll() {
      return Array.from(financingsMap.values());
    },
    async findById(id) {
      return financingsMap.get(id) ?? null;
    },
    async save(financing) {
      financingsMap.set(financing.id, financing);
      return financing;
    },
    async update(financing) {
      financingsMap.set(financing.id, financing);
      return financing;
    },
    async delete(id) {
      financingsMap.delete(id);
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
    audit: auditStore,
    auditStore,
    clock: options?.clock ?? new FixedClock(options?.today ?? "2026-12-26"),
    ids: options?.ids ?? new SequentialIdGenerator(),
    voiceParser: new DeterministicSpanishVoiceParser(),
    llmVoiceParser: options?.llmVoiceParser ?? new LlmVoiceParserAdapter(),
  };
}

/**
 * Creates an in-memory MoniAppDeps instance pre-populated with the realistic Honduras demo dataset.
 * Used automatically on serverless environments (like Vercel) where a writable SQLite filesystem
 * is unavailable, allowing zero-config demos while local development continues using SQLite.
 */
export function createSeededInMemoryMoniDeps(options?: {
  clock?: Clock;
  ids?: IdGenerator;
}): MoniAppDeps {
  const clock = options?.clock ?? new SystemHondurasClock();
  const ids = options?.ids ?? new CryptoIdGenerator();
  const deps = createInMemoryMoniDeps({ clock, ids });
  const seed = buildHondurasDemoSeedData(clock.today());

  void deps.settings.saveSettings(seed.settings);
  for (const r of seed.exchangeRates) void deps.exchangeRates.save(r);
  for (const a of seed.accounts) void deps.accounts.save(a);
  for (const c of seed.cards) void deps.cards.save(c);
  for (const cat of seed.categories) void deps.categories.save(cat);
  for (const tx of seed.transactions) void deps.transactions.save(tx);
  for (const pm of seed.planned) void deps.planned.save(pm);
  for (const goal of seed.savingsGoals) void deps.savingsGoals.save(goal);
  for (const fin of seed.cardFinancings) void deps.cardFinancings.save(fin);
  for (const aud of seed.auditEntries) deps.auditStore.entries.push(aud);

  return deps;
}
