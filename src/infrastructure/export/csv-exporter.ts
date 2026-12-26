import type { Account } from "@/domain/finance/account";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import { TRANSACTION_TYPE_LABELS, type Transaction } from "@/domain/finance/transaction";
import { formatDateHN } from "@/domain/shared/dates";
import { formatExchangeRate } from "@/domain/shared/exchange-rate";
import { centsToEditableDecimal } from "@/domain/shared/money";

export interface CsvExportLookup {
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly categories: readonly Category[];
}

function escapeCsvCell(value: string | null | undefined): string {
  const text = value ?? "";
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Generates a UTF-8 CSV with BOM (\uFEFF) so Microsoft Excel opens Spanish accents cleanly.
 */
export function exportTransactionsToCsv(
  transactions: readonly Transaction[],
  lookup: CsvExportLookup
): string {
  const accMap = new Map(lookup.accounts.map((a) => [a.id, a.name]));
  const cardMap = new Map(lookup.cards.map((c) => [c.id, `Tarjeta ${c.name}`]));
  const catMap = new Map(lookup.categories.map((c) => [c.id, c.name]));

  const headers = [
    "Fecha",
    "Tipo",
    "Descripción",
    "Monto",
    "Moneda",
    "Origen",
    "Destino",
    "Categoría",
    "Tasa aplicada",
    "Origen registro",
    "Estado",
    "Motivo anulación",
    "Texto dictado",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const tx of transactions) {
    const sourceName =
      (tx.sourceAccountId && accMap.get(tx.sourceAccountId)) ||
      (tx.sourceCardId && cardMap.get(tx.sourceCardId)) ||
      "";
    const destName =
      (tx.destinationAccountId && accMap.get(tx.destinationAccountId)) ||
      (tx.destinationCardId && cardMap.get(tx.destinationCardId)) ||
      "";
    const catName = (tx.categoryId && catMap.get(tx.categoryId)) || "";

    const row = [
      formatDateHN(tx.date),
      TRANSACTION_TYPE_LABELS[tx.type],
      tx.description,
      centsToEditableDecimal(tx.amountCents),
      tx.currency,
      sourceName,
      destName,
      catName,
      tx.appliedExchangeRateScaled ? formatExchangeRate(tx.appliedExchangeRateScaled) : "",
      tx.origin,
      tx.status,
      tx.voidReason ?? "",
      tx.originalTranscript ?? "",
    ];
    rows.push(row.map(escapeCsvCell).join(","));
  }

  return `\uFEFF${rows.join("\r\n")}`;
}
