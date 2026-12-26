import { formatDateShortHN, type CalendarDate } from "../shared/dates";
import { formatCents } from "../shared/money";
import type { AccountRef, CardRef } from "./account-matcher";
import type { CategoryRef } from "./category-matcher";
import type { ParsedVoiceCommand } from "./voice-command";
import { stripAccents } from "./text-normalizer";

export type VoiceAgentFollowUpIntent = "CONFIRM" | "MODIFY" | "CANCEL" | "CLARIFY";

export interface VoiceAgentCatalog {
  readonly accounts: readonly AccountRef[];
  readonly cards: readonly CardRef[];
  readonly categories: readonly CategoryRef[];
  readonly today: CalendarDate;
}

const OP_LABELS_NATURAL: Record<string, string> = {
  GASTO: "un gasto",
  INGRESO: "un ingreso",
  PAGO_TARJETA: "un pago de tarjeta",
  TRANSFERENCIA: "una transferencia",
};

function findAccountName(id: string | null, accounts: readonly AccountRef[]): string | null {
  if (!id) return null;
  return accounts.find((a) => a.id === id)?.name ?? null;
}

function findCardName(id: string | null, cards: readonly CardRef[]): string | null {
  if (!id) return null;
  return cards.find((c) => c.id === id)?.name ?? null;
}

function findCategoryName(id: string | null, categories: readonly CategoryRef[]): string | null {
  if (!id) return null;
  return categories.find((c) => c.id === id)?.name ?? null;
}

function formatDateNatural(date: CalendarDate, today: CalendarDate): string {
  if (date === today) return "para hoy";
  return `para el ${formatDateShortHN(date)}`;
}

/**
 * Generates a natural, friendly Spanish confirmation message for Moni's voice agent,
 * explicitly stating what was understood and whether any field is missing or ambiguous
 * before saving. Pure and deterministic — usable both offline and as fallback for Gemini.
 */
export function buildVoiceAgentMessage(
  draft: ParsedVoiceCommand,
  catalog: VoiceAgentCatalog
): string {
  const parts: string[] = [];

  if (!draft.operationType && draft.amountCents === null) {
    return "No logré identificar el tipo de movimiento ni el monto. ¿Puedes repetirlo o indicarme los datos, por ejemplo: gasté 500 lempiras en gasolina con BAC1?";
  }

  const opText = draft.operationType ? OP_LABELS_NATURAL[draft.operationType] ?? "un movimiento" : "un movimiento";
  const plannedPrefix = draft.isPlannedSuggestion ? "proyectado " : "";
  const amountText =
    draft.amountCents !== null ? `de ${formatCents(draft.amountCents, draft.currency)}` : "sin monto definido";

  let summary = `Entendí ${opText} ${plannedPrefix}${amountText}`;

  if (draft.description && draft.description.trim().length > 0 && draft.operationType !== "PAGO_TARJETA" && draft.operationType !== "TRANSFERENCIA") {
    summary += ` en ${draft.description.trim().toLowerCase()}`;
  }

  const srcCard = findCardName(draft.sourceCardId, catalog.cards);
  const srcAcc = findAccountName(draft.sourceAccountId, catalog.accounts);
  const dstCard = findCardName(draft.destinationCardId, catalog.cards);
  const dstAcc = findAccountName(draft.destinationAccountId, catalog.accounts);

  if (draft.operationType === "GASTO") {
    if (srcCard) summary += ` con la tarjeta ${srcCard}`;
    else if (srcAcc) summary += ` desde ${srcAcc}`;
  } else if (draft.operationType === "INGRESO") {
    if (dstAcc) summary += ` en tu cuenta ${dstAcc}`;
    else if (dstCard) summary += ` abonado a la tarjeta ${dstCard}`;
  } else if (draft.operationType === "PAGO_TARJETA") {
    if (srcAcc) summary += ` desde ${srcAcc}`;
    if (dstCard) summary += ` hacia la tarjeta ${dstCard}`;
  } else if (draft.operationType === "TRANSFERENCIA") {
    if (srcAcc) summary += ` desde ${srcAcc}`;
    if (dstAcc) summary += ` hacia ${dstAcc}`;
  }

  const catName = findCategoryName(draft.categoryId, catalog.categories);
  if (catName) {
    summary += `, categoría ${catName}`;
  }

  summary += ` ${formatDateNatural(draft.date, catalog.today)}.`;
  parts.push(summary);

  // Explain ambiguities or missing fields clearly
  const firstAmbiguity = draft.ambiguities[0];
  if (firstAmbiguity && firstAmbiguity.options.length > 0) {
    const labels = firstAmbiguity.options.map((o) => o.label).join(" o ");
    parts.push(`Tengo una duda: podría ser ${labels}. ¿Cuál prefieres usar?`);
    return parts.join(" ");
  }

  const missingLabels: string[] = [];
  if (draft.missingFields.includes("operationType")) missingLabels.push("el tipo de movimiento");
  if (draft.missingFields.includes("amountCents")) missingLabels.push("el monto");
  if (draft.missingFields.includes("source")) {
    missingLabels.push(draft.operationType === "GASTO" ? "la cuenta o tarjeta" : "la cuenta origen");
  }
  if (draft.missingFields.includes("destination")) {
    missingLabels.push(draft.operationType === "PAGO_TARJETA" ? "la tarjeta destino" : "la cuenta destino");
  }
  if (draft.missingFields.includes("categoryId") && !draft.suggestedCategoryId) {
    missingLabels.push("la categoría");
  }

  if (missingLabels.length > 0) {
    parts.push(
      `Antes de guardar me falta ${missingLabels.join(" y ")}. Dime qué dato agrego o corrige en pantalla.`
    );
    return parts.join(" ");
  }

  parts.push("¿Los datos están correctos o quieres modificar algo antes de guardar?");
  return parts.join(" ");
}

const CONFIRM_INTENT_REGEX =
  /\b(si|sí|correcto|todo bien|esta bien|está bien|perfecto|guarda|guardalo|guárdalo|guardar|confirma|confirmar|confirmalo|confírmalo|dale|listo|adelante|ok|okay)\b/;
const CANCEL_INTENT_REGEX =
  /\b(cancela|cancelar|cancelalo|descarta|descartar|descartalo|no lo guardes|olvidalo|olvídalo|salir|borrar)\b/;
const MODIFY_CUE_REGEX =
  /\b(cambia|cambiar|modifica|modificar|pon|ponle|ponlo|usa|usar|mejor|en vez|no,|pero|tarjeta|cuenta|efectivo|dolares|dólares|lempiras|ayer|hoy|manana|mañana|proyectado|monto|categoria|categoría)\b/;

/**
 * Deterministic classifier for user's conversational reply on the confirmation screen.
 * Used as zero-key fallback when Gemini is not configured.
 */
export function classifyFollowUpIntentDeterministic(
  replyText: string,
  hasMissingRequiredFields: boolean
): VoiceAgentFollowUpIntent {
  const folded = stripAccents(replyText.toLowerCase()).trim();
  if (!folded) return "CLARIFY";

  if (CANCEL_INTENT_REGEX.test(folded)) {
    return "CANCEL";
  }

  if (MODIFY_CUE_REGEX.test(folded)) {
    return "MODIFY";
  }

  if (CONFIRM_INTENT_REGEX.test(folded)) {
    return hasMissingRequiredFields ? "CLARIFY" : "CONFIRM";
  }

  return "MODIFY";
}
