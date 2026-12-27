import type { Account } from "@/domain/finance/account";
import type { CardFinancing } from "@/domain/finance/card-financing";
import type { GlobalReminderConfig } from "@/domain/finance/card-reminders";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import type { PlannedMovement } from "@/domain/finance/projection";
import type { SavingsGoal } from "@/domain/finance/savings-goal";
import type {
  Transaction,
  TransactionOrigin,
  TransactionStatus,
  TransactionType,
} from "@/domain/finance/transaction";
import type { CalendarDate } from "@/domain/shared/dates";
import type { ExchangeRateRecord } from "@/domain/shared/exchange-rate";
import type { Currency } from "@/domain/shared/money";
import type { AuditLogRepository } from "./audit-log";
import type { Clock } from "./clock";
import type { IdGenerator } from "./id-generator";
import type { VoiceCommandParserAdapter } from "./voice-command-parser";

export interface AppSettings {
  readonly defaultCurrency: Currency;
  readonly includePointsInLiquidity: boolean;
  readonly voiceHighConfidence: number;
  readonly voiceMediumConfidence: number;
  readonly voiceFuzzyThreshold: number;
  readonly globalReminders: GlobalReminderConfig;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultCurrency: "HNL",
  includePointsInLiquidity: true,
  voiceHighConfidence: 0.85,
  voiceMediumConfidence: 0.6,
  voiceFuzzyThreshold: 0.78,
  globalReminders: {
    enabled: true,
    reminderDaysBefore: [5, 3, 1],
    reminderForStatement: false,
    reminderForPayment: true,
  },
};

export interface AccountRepository {
  list(options?: { includeArchived?: boolean }): Promise<Account[]>;
  findById(id: string): Promise<Account | null>;
  save(account: Account): Promise<Account>;
  update(account: Account): Promise<Account>;
}

export interface CreditCardRepository {
  list(options?: { includeArchived?: boolean }): Promise<CreditCard[]>;
  findById(id: string): Promise<CreditCard | null>;
  save(card: CreditCard): Promise<CreditCard>;
  update(card: CreditCard): Promise<CreditCard>;
}

export interface CategoryRepository {
  list(): Promise<Category[]>;
  findById(id: string): Promise<Category | null>;
  save(category: Category): Promise<Category>;
  update(category: Category): Promise<Category>;
}

export interface TransactionFilter {
  readonly fromDate?: CalendarDate;
  readonly toDate?: CalendarDate;
  readonly type?: TransactionType;
  readonly accountId?: string;
  readonly cardId?: string;
  readonly categoryId?: string;
  readonly currency?: Currency;
  readonly origin?: TransactionOrigin;
  readonly status?: TransactionStatus;
  readonly search?: string;
}

export interface TransactionRepository {
  list(filter?: TransactionFilter): Promise<Transaction[]>;
  findById(id: string): Promise<Transaction | null>;
  save(transaction: Transaction): Promise<Transaction>;
  update(transaction: Transaction): Promise<Transaction>;
}

export interface PlannedMovementRepository {
  list(): Promise<PlannedMovement[]>;
  findById(id: string): Promise<PlannedMovement | null>;
  save(planned: PlannedMovement): Promise<PlannedMovement>;
  update(planned: PlannedMovement): Promise<PlannedMovement>;
  /**
   * Atomically marks the planned movement as CONFIRMADO and saves the generated real Transaction.
   */
  confirmAtomically(planned: PlannedMovement, transaction: Transaction): Promise<void>;
}

export interface ExchangeRateRepository {
  list(): Promise<ExchangeRateRecord[]>;
  save(rate: ExchangeRateRecord): Promise<ExchangeRateRecord>;
}

export interface AppSettingsRepository {
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<AppSettings>;
}

export interface SavingsGoalRepository {
  list(): Promise<SavingsGoal[]>;
  findById(id: string): Promise<SavingsGoal | null>;
  save(goal: SavingsGoal): Promise<SavingsGoal>;
  update(goal: SavingsGoal): Promise<SavingsGoal>;
  delete(id: string): Promise<void>;
}

export interface CardFinancingRepository {
  listByCard(cardId: string): Promise<CardFinancing[]>;
  listAll(): Promise<CardFinancing[]>;
  findById(id: string): Promise<CardFinancing | null>;
  save(financing: CardFinancing): Promise<CardFinancing>;
  update(financing: CardFinancing): Promise<CardFinancing>;
  delete(id: string): Promise<void>;
}

export interface MoniAppDeps {
  readonly accounts: AccountRepository;
  readonly cards: CreditCardRepository;
  readonly categories: CategoryRepository;
  readonly transactions: TransactionRepository;
  readonly planned: PlannedMovementRepository;
  readonly savingsGoals: SavingsGoalRepository;
  readonly cardFinancings: CardFinancingRepository;
  readonly exchangeRates: ExchangeRateRepository;
  readonly settings: AppSettingsRepository;
  readonly audit: AuditLogRepository;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly voiceParser: VoiceCommandParserAdapter;
  readonly llmVoiceParser?: VoiceCommandParserAdapter;
}
