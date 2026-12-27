export type DomainErrorCode =
  | "INVALID_MONEY"
  | "NEGATIVE_OR_ZERO_AMOUNT"
  | "CURRENCY_MISMATCH"
  | "INVALID_EXCHANGE_RATE"
  | "EXCHANGE_RATE_REQUIRED"
  | "INVALID_DATE"
  | "INVALID_DATE_RANGE"
  | "DATE_RANGE_TOO_LARGE"
  | "INVALID_ACCOUNT"
  | "ACCOUNT_ARCHIVED"
  | "INVALID_CREDIT_CARD"
  | "INVALID_DAY_OF_MONTH"
  | "INVALID_REMINDER_DAYS"
  | "DESCRIPTION_TOO_LONG"
  | "INVALID_CATEGORY"
  | "INVALID_TRANSACTION"
  | "MISSING_CATEGORY"
  | "MISSING_SOURCE"
  | "MISSING_DESTINATION"
  | "SAME_SOURCE_AND_DESTINATION"
  | "ALREADY_VOIDED"
  | "VOID_REASON_REQUIRED"
  | "INVALID_PLANNED_MOVEMENT"
  | "INVALID_SAVINGS_GOAL"
  | "INVALID_FINANCING"
  | "PLANNED_ALREADY_CONFIRMED"
  | "PLANNED_CANCELLED"
  | "VOICE_DRAFT_INCOMPLETE"
  | "LLM_NOT_CONFIGURED"
  | "NOT_FOUND"
  | "AUDIT_INTEGRITY_ERROR";

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: string;
  readonly field?: string;
}

export function createDomainError(
  code: DomainErrorCode,
  message: string,
  field?: string
): DomainError {
  return field !== undefined ? { code, message, field } : { code, message };
}
