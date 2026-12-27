import { isValidCalendarDate, type CalendarDate } from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { isCurrency, type Currency } from "../shared/money";
import { errList, ok, type Result } from "../shared/result";

export type CardFinancingType = "INTRAFINANCIAMIENTO" | "EXTRAFINANCIAMIENTO";
export type CardFinancingStatus = "ACTIVO" | "PAGADO" | "CANCELADO";

export const CARD_FINANCING_TYPE_LABELS: Record<CardFinancingType, string> = {
  INTRAFINANCIAMIENTO: "Intrafinanciamiento",
  EXTRAFINANCIAMIENTO: "Extrafinanciamiento",
};

export interface CardFinancing {
  readonly id: string;
  readonly cardId: string;
  readonly type: CardFinancingType;
  readonly description: string;
  readonly currency: Currency;
  readonly principalCents: number;
  readonly commissionCents: number;
  readonly installmentCents: number;
  readonly totalInstallments: number;
  readonly paidInstallments: number;
  readonly startDate: CalendarDate;
  readonly status: CardFinancingStatus;
}

export interface CreateCardFinancingInput {
  readonly id: string;
  readonly cardId: string;
  readonly type: CardFinancingType;
  readonly description: string;
  readonly currency: Currency;
  readonly principalCents: number;
  readonly commissionCents?: number;
  readonly installmentCents: number;
  readonly totalInstallments: number;
  readonly paidInstallments?: number;
  readonly startDate: CalendarDate;
  readonly status?: CardFinancingStatus;
}

export interface CardFinancingMetrics {
  readonly remainingInstallments: number;
  readonly progressPercent: number;
  readonly totalPayableCents: number;
  readonly remainingBalanceCents: number;
  /** Amount currently blocking the card's regular credit limit (0 for EXTRAFINANCIAMIENTO). */
  readonly blockedLimitCents: number;
}

export interface CardLimitImpactSummary {
  readonly intraBlockedHnlCents: number;
  readonly intraBlockedUsdCents: number;
  readonly extraRemainingHnlCents: number;
  readonly extraRemainingUsdCents: number;
  readonly availableLimitHnlCents: number | null;
  readonly availableLimitUsdCents: number | null;
}

export function validateCardFinancingInput(
  input: CreateCardFinancingInput
): Result<CardFinancing, DomainError[]> {
  const errors: DomainError[] = [];
  const description = input.description.trim();

  if (!input.cardId.trim()) {
    errors.push(
      createDomainError("INVALID_FINANCING", "La tarjeta es obligatoria.", "cardId")
    );
  }
  if (input.type !== "INTRAFINANCIAMIENTO" && input.type !== "EXTRAFINANCIAMIENTO") {
    errors.push(
      createDomainError("INVALID_FINANCING", "Tipo de financiamiento inválido.", "type")
    );
  }
  if (!description) {
    errors.push(
      createDomainError("INVALID_FINANCING", "La descripción es obligatoria.", "description")
    );
  } else if (description.length > 160) {
    errors.push(
      createDomainError(
        "INVALID_FINANCING",
        "La descripción no puede superar 160 caracteres.",
        "description"
      )
    );
  }
  if (!isCurrency(input.currency)) {
    errors.push(createDomainError("INVALID_FINANCING", "Moneda inválida.", "currency"));
  }
  if (!Number.isSafeInteger(input.principalCents) || input.principalCents <= 0) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El monto a financiar debe ser mayor que cero.",
        "principalCents"
      )
    );
  }
  const commissionCents = input.commissionCents ?? 0;
  if (!Number.isSafeInteger(commissionCents) || commissionCents < 0) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "Las comisiones deben ser mayores o iguales a cero.",
        "commissionCents"
      )
    );
  }
  if (!Number.isSafeInteger(input.installmentCents) || input.installmentCents <= 0) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El valor de la cuota debe ser mayor que cero.",
        "installmentCents"
      )
    );
  }
  if (
    !Number.isInteger(input.totalInstallments) ||
    input.totalInstallments < 1 ||
    input.totalInstallments > 120
  ) {
    errors.push(
      createDomainError(
        "INVALID_FINANCING",
        "El número de cuotas debe estar entre 1 y 120.",
        "totalInstallments"
      )
    );
  }
  const paidInstallments = input.paidInstallments ?? 0;
  if (
    !Number.isInteger(paidInstallments) ||
    paidInstallments < 0 ||
    paidInstallments > input.totalInstallments
  ) {
    errors.push(
      createDomainError(
        "INVALID_FINANCING",
        "Las cuotas pagadas no pueden ser negativas ni mayores al total de cuotas.",
        "paidInstallments"
      )
    );
  }
  if (!isValidCalendarDate(input.startDate)) {
    errors.push(
      createDomainError("INVALID_DATE", `Fecha de inicio inválida: "${input.startDate}".`, "startDate")
    );
  }

  if (errors.length > 0) return errList(errors);

  const status: CardFinancingStatus =
    input.status === "CANCELADO"
      ? "CANCELADO"
      : paidInstallments >= input.totalInstallments
        ? "PAGADO"
        : "ACTIVO";

  return ok({
    id: input.id,
    cardId: input.cardId,
    type: input.type,
    description,
    currency: input.currency,
    principalCents: input.principalCents,
    commissionCents,
    installmentCents: input.installmentCents,
    totalInstallments: input.totalInstallments,
    paidInstallments,
    startDate: input.startDate,
    status,
  });
}

export function calculateFinancingMetrics(f: CardFinancing): CardFinancingMetrics {
  const remainingInstallments =
    f.status === "CANCELADO" ? 0 : Math.max(0, f.totalInstallments - f.paidInstallments);
  const progressPercent =
    f.totalInstallments > 0
      ? Math.min(100, Math.round((f.paidInstallments / f.totalInstallments) * 100))
      : 0;
  const totalPayableCents = f.installmentCents * f.totalInstallments + f.commissionCents;
  const remainingBalanceCents =
    f.status === "ACTIVO" ? remainingInstallments * f.installmentCents : 0;

  // Only INTRAFINANCIAMIENTO consumes the regular credit card limit
  const blockedLimitCents =
    f.status === "ACTIVO" && f.type === "INTRAFINANCIAMIENTO"
      ? Math.round((f.principalCents * remainingInstallments) / f.totalInstallments)
      : 0;

  return {
    remainingInstallments,
    progressPercent,
    totalPayableCents,
    remainingBalanceCents,
    blockedLimitCents,
  };
}

export function calculateCardLimitImpact(params: {
  readonly creditLimitHnlCents: number | null;
  readonly creditLimitUsdCents: number | null;
  readonly debtHnlCents: number;
  readonly debtUsdCents: number;
  readonly financings: readonly CardFinancing[];
}): CardLimitImpactSummary {
  let intraBlockedHnlCents = 0;
  let intraBlockedUsdCents = 0;
  let extraRemainingHnlCents = 0;
  let extraRemainingUsdCents = 0;

  for (const f of params.financings) {
    if (f.status !== "ACTIVO") continue;
    const m = calculateFinancingMetrics(f);
    if (f.type === "INTRAFINANCIAMIENTO") {
      if (f.currency === "HNL") intraBlockedHnlCents += m.blockedLimitCents;
      else intraBlockedUsdCents += m.blockedLimitCents;
    } else {
      if (f.currency === "HNL") extraRemainingHnlCents += m.remainingBalanceCents;
      else extraRemainingUsdCents += m.remainingBalanceCents;
    }
  }

  const availableLimitHnlCents =
    params.creditLimitHnlCents !== null
      ? Math.max(
          0,
          params.creditLimitHnlCents - Math.max(0, params.debtHnlCents) - intraBlockedHnlCents
        )
      : null;

  const availableLimitUsdCents =
    params.creditLimitUsdCents !== null
      ? Math.max(
          0,
          params.creditLimitUsdCents - Math.max(0, params.debtUsdCents) - intraBlockedUsdCents
        )
      : null;

  return {
    intraBlockedHnlCents,
    intraBlockedUsdCents,
    extraRemainingHnlCents,
    extraRemainingUsdCents,
    availableLimitHnlCents,
    availableLimitUsdCents,
  };
}
