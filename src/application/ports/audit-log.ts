import type { CalendarDate } from "@/domain/shared/dates";

export type AuditEventType =
  | "ACCOUNT_CREATED"
  | "ACCOUNT_UPDATED"
  | "ACCOUNT_ARCHIVED"
  | "CARD_CREATED"
  | "CARD_UPDATED"
  | "CARD_ARCHIVED"
  | "CARD_REMINDERS_UPDATED"
  | "GLOBAL_REMINDERS_UPDATED"
  | "TRANSACTION_CREATED"
  | "TRANSACTION_VOICE_CREATED"
  | "TRANSACTION_CORRECTED"
  | "TRANSACTION_VOIDED"
  | "PLANNED_CREATED"
  | "PLANNED_UPDATED"
  | "PLANNED_CONFIRMED"
  | "PLANNED_CANCELLED"
  | "CATEGORY_CREATED"
  | "CATEGORY_UPDATED"
  | "EXCHANGE_RATE_CREATED"
  | "SETTING_UPDATED";

export interface AuditLogEntry {
  readonly id: string;
  readonly sequence: number;
  readonly type: AuditEventType;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly previousHash: string;
  readonly hash: string;
  readonly createdAt: string;
}

export interface AuditLogFilter {
  readonly type?: AuditEventType;
  readonly fromDate?: CalendarDate;
  readonly toDate?: CalendarDate;
  readonly limit?: number;
}

export interface AuditLogRepository {
  getLatest(): Promise<AuditLogEntry | null>;
  append(entry: AuditLogEntry): Promise<AuditLogEntry>;
  list(filter?: AuditLogFilter): Promise<AuditLogEntry[]>;
  listAllOrdered(): Promise<AuditLogEntry[]>;
}
