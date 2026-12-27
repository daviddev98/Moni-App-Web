import { isValidCalendarDate, type CalendarDate } from "../shared/dates";
import { createDomainError, type DomainError } from "../shared/errors";
import { isCurrency, type Currency } from "../shared/money";
import { errList, ok, type Result } from "../shared/result";

export type AccountType = "AHORRO" | "CORRIENTE" | "EFECTIVO" | "PUNTOS" | "OTRO";

export type CardNetwork = "VISA" | "MASTERCARD" | "AMEX";

export const CARD_NETWORKS: readonly CardNetwork[] = ["VISA", "MASTERCARD", "AMEX"] as const;

export const CARD_NETWORK_LABELS: Record<CardNetwork, string> = {
  VISA: "Visa",
  MASTERCARD: "Mastercard",
  AMEX: "American Express",
};

export function isCardNetwork(val: unknown): val is CardNetwork {
  return val === "VISA" || val === "MASTERCARD" || val === "AMEX";
}

export type CardStyle =
  | "GLASS_DARK"
  | "SOLID"
  | "GRADIENT"
  | "MINIMAL_LIGHT"
  | "METALLIC"
  | "WAVES";

export const CARD_STYLES: readonly CardStyle[] = [
  "GLASS_DARK",
  "SOLID",
  "GRADIENT",
  "MINIMAL_LIGHT",
  "METALLIC",
  "WAVES",
] as const;

export const CARD_STYLE_LABELS: Record<CardStyle, string> = {
  GLASS_DARK: "Oscuro Glass",
  SOLID: "Fondo sólido",
  GRADIENT: "Degradado",
  MINIMAL_LIGHT: "Claro minimal",
  METALLIC: "Metálico",
  WAVES: "Ondas",
};

export function isCardStyle(val: unknown): val is CardStyle {
  return (
    val === "GLASS_DARK" ||
    val === "SOLID" ||
    val === "GRADIENT" ||
    val === "MINIMAL_LIGHT" ||
    val === "METALLIC" ||
    val === "WAVES"
  );
}

export const ACCOUNT_TYPES: readonly AccountType[] = [
  "AHORRO",
  "CORRIENTE",
  "EFECTIVO",
  "PUNTOS",
  "OTRO",
] as const;

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  AHORRO: "Cuenta de ahorro",
  CORRIENTE: "Cuenta corriente",
  EFECTIVO: "Efectivo",
  PUNTOS: "Puntos bancarios",
  OTRO: "Otro",
};

export interface Account {
  readonly id: string;
  readonly name: string;
  readonly type: AccountType;
  readonly institution: string | null;
  readonly currency: Currency;
  readonly initialBalanceCents: number;
  readonly initialBalanceDate: CalendarDate;
  readonly includeInLiquidity: boolean;
  readonly color: string;
  readonly cardStyle?: CardStyle;
  readonly cardNetwork?: CardNetwork | null;
  readonly bankLogo?: string | null;
  readonly archived: boolean;
  readonly aliases: readonly string[];
}

export interface CreateAccountInput {
  readonly id: string;
  readonly name: string;
  readonly type: AccountType;
  readonly institution?: string | null;
  readonly currency: Currency;
  readonly initialBalanceCents: number;
  readonly initialBalanceDate: CalendarDate;
  readonly includeInLiquidity?: boolean;
  readonly color?: string;
  readonly cardStyle?: CardStyle;
  readonly cardNetwork?: CardNetwork | null;
  readonly bankLogo?: string | null;
  readonly archived?: boolean;
  readonly aliases?: readonly string[];
}

export function normalizeAlias(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function deduplicateAliases(aliases: readonly string[] | undefined): string[] {
  if (!aliases) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const alias of aliases) {
    const trimmed = alias.trim();
    if (!trimmed) continue;
    const norm = normalizeAlias(trimmed);
    if (!seen.has(norm)) {
      seen.add(norm);
      result.push(trimmed);
    }
  }
  return result;
}

export function validateAccountInput(input: CreateAccountInput): Result<Account, DomainError[]> {
  const errors: DomainError[] = [];
  const name = input.name.trim();

  if (!name) {
    errors.push(
      createDomainError("INVALID_ACCOUNT", "El nombre de la cuenta es obligatorio.", "name")
    );
  } else if (name.length > 80) {
    errors.push(
      createDomainError(
        "INVALID_ACCOUNT",
        "El nombre de la cuenta no puede superar 80 caracteres.",
        "name"
      )
    );
  }

  if (!ACCOUNT_TYPES.includes(input.type)) {
    errors.push(
      createDomainError("INVALID_ACCOUNT", `Tipo de cuenta inválido: ${String(input.type)}`, "type")
    );
  }

  if (!isCurrency(input.currency)) {
    errors.push(
      createDomainError(
        "INVALID_ACCOUNT",
        `Moneda de cuenta inválida: ${String(input.currency)}`,
        "currency"
      )
    );
  }

  if (!Number.isSafeInteger(input.initialBalanceCents)) {
    errors.push(
      createDomainError(
        "INVALID_MONEY",
        "El saldo inicial debe ser un entero en centavos.",
        "initialBalanceCents"
      )
    );
  }

  if (!isValidCalendarDate(input.initialBalanceDate)) {
    errors.push(
      createDomainError(
        "INVALID_DATE",
        `Fecha de saldo inicial inválida: "${input.initialBalanceDate}".`,
        "initialBalanceDate"
      )
    );
  }

  if (errors.length > 0) return errList(errors);

  const isCash = input.type === "EFECTIVO";

  return ok({
    id: input.id,
    name,
    type: input.type,
    institution: input.institution?.trim() || null,
    currency: input.currency,
    initialBalanceCents: input.initialBalanceCents,
    initialBalanceDate: input.initialBalanceDate,
    includeInLiquidity: input.includeInLiquidity ?? true,
    color: input.color?.trim() || "#0ea5e9",
    cardStyle: isCardStyle(input.cardStyle) ? input.cardStyle : "GLASS_DARK",
    cardNetwork: !isCash && isCardNetwork(input.cardNetwork) ? input.cardNetwork : null,
    bankLogo: !isCash && input.bankLogo?.trim() ? input.bankLogo.trim() : null,
    archived: input.archived ?? false,
    aliases: deduplicateAliases(input.aliases),
  });
}

export function isAccountIncludedInLiquidity(
  account: Account,
  options?: { includePoints?: boolean }
): boolean {
  if (account.archived) return false;
  if (account.type === "PUNTOS") {
    if (options?.includePoints !== undefined) {
      return options.includePoints && account.includeInLiquidity;
    }
    return account.includeInLiquidity;
  }
  return account.includeInLiquidity;
}
