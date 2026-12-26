import type { TransactionType } from "../finance/transaction";
import { stripAccents } from "./text-normalizer";

export type VoiceOperationType = Extract<
  TransactionType,
  "GASTO" | "INGRESO" | "PAGO_TARJETA" | "TRANSFERENCIA"
>;

export interface OperationDetectionResult {
  readonly operationType: VoiceOperationType | null;
  readonly confidence: number;
  readonly isFutureContext: boolean;
  readonly isPastContext: boolean;
  readonly ambiguous: boolean;
  readonly candidates: readonly VoiceOperationType[];
  readonly matchedTrigger: string | null;
}

export interface OperationDetectionHints {
  readonly mentionsCardAsDestination?: boolean;
  readonly mentionsCard?: boolean;
  readonly mentionsTwoAccounts?: boolean;
  readonly hasPurchaseConcept?: boolean;
}

const FUTURE_INCOME_REGEX =
  /\b(voy a recibir|me pagan|me van a pagar|me depositan|me van a depositar|voy a cobrar|me entra|recibire|cobrare)\b/;
const FUTURE_EXPENSE_REGEX =
  /\b(voy a gastar|voy a pagar|tengo que pagar|pagare|me toca pagar|voy a comprar)\b/;

const PAST_INCOME_REGEX =
  /\b(recibi|acabo de recibir|me pagaron|me depositaron|cobre|acabo de cobrar|ingreso|entro|me transfirieron|me abonaron|gan[eo])\b/;
const PAST_EXPENSE_REGEX =
  /\b(gaste|acabo de gastar|compre|acabo de comprar|me costo|consumi|eche|inverti|hice un gasto|hice una compra)\b/;

const TRANSFER_REGEX = /\b(transferi|acabo de transferir|pase|movi|envie|traspase)\b/;
const CARD_PAYMENT_EXPLICIT_REGEX =
  /\b(abone\s+a\s+(?:la\s+)?tarjeta|pague\s+(?:la\s+|mi\s+)?tarjeta|acabo de pagar\s+(?:la\s+|mi\s+)?tarjeta|pago\s+de\s+(?:la\s+)?tarjeta|abone\s+(?:la\s+|a\s+la\s+)?(?:bac|fic|atl))\b/;
const PAY_VERB_REGEX = /\b(pague|acabo de pagar|abone)\b/;

export function detectOperation(
  text: string,
  hints: OperationDetectionHints = {}
): OperationDetectionResult {
  const folded = stripAccents(text.toLowerCase());

  // 1. Future income ("Me pagan cuarenta y ocho mil el 6 de enero", "Voy a recibir...")
  const futInc = FUTURE_INCOME_REGEX.exec(folded);
  if (futInc) {
    return {
      operationType: "INGRESO",
      confidence: 0.94,
      isFutureContext: true,
      isPastContext: false,
      ambiguous: false,
      candidates: ["INGRESO"],
      matchedTrigger: futInc[0],
    };
  }

  // 2. Future expense / card payment ("Voy a pagar...")
  const futExp = FUTURE_EXPENSE_REGEX.exec(folded);
  if (futExp) {
    if (hints.mentionsCardAsDestination || /\btarjeta\b/.test(folded)) {
      return {
        operationType: "PAGO_TARJETA",
        confidence: 0.9,
        isFutureContext: true,
        isPastContext: false,
        ambiguous: false,
        candidates: ["PAGO_TARJETA"],
        matchedTrigger: futExp[0],
      };
    }
    return {
      operationType: "GASTO",
      confidence: 0.9,
      isFutureContext: true,
      isPastContext: false,
      ambiguous: false,
      candidates: ["GASTO"],
      matchedTrigger: futExp[0],
    };
  }

  // 3. Explicit card payment ("pagué la tarjeta", "aboné a la tarjeta")
  const explicitCardPay = CARD_PAYMENT_EXPLICIT_REGEX.exec(folded);
  if (explicitCardPay) {
    return {
      operationType: "PAGO_TARJETA",
      confidence: 0.96,
      isFutureContext: false,
      isPastContext: true,
      ambiguous: false,
      candidates: ["PAGO_TARJETA"],
      matchedTrigger: explicitCardPay[0],
    };
  }

  // 4. Transfer verbs ("transferí", "pasé", "moví")
  const transferMatch = TRANSFER_REGEX.exec(folded);
  if (transferMatch) {
    const targetsCard =
      Boolean(hints.mentionsCardAsDestination) ||
      /\ba\s+(?:la\s+)?tarjeta\b/.test(folded);
    if (targetsCard) {
      return {
        operationType: "PAGO_TARJETA",
        confidence: 0.96,
        isFutureContext: false,
        isPastContext: true,
        ambiguous: false,
        candidates: ["PAGO_TARJETA"],
        matchedTrigger: transferMatch[0],
      };
    }
    return {
      operationType: "TRANSFERENCIA",
      confidence: 0.93,
      isFutureContext: false,
      isPastContext: true,
      ambiguous: false,
      candidates: ["TRANSFERENCIA"],
      matchedTrigger: transferMatch[0],
    };
  }

  // 5. Past income ("recibí", "me pagaron", "cobré", "me depositaron")
  const pastInc = PAST_INCOME_REGEX.exec(folded);
  if (pastInc) {
    return {
      operationType: "INGRESO",
      confidence: 0.96,
      isFutureContext: false,
      isPastContext: true,
      ambiguous: false,
      candidates: ["INGRESO"],
      matchedTrigger: pastInc[0],
    };
  }

  // 6. Unambiguous expense verbs ("gasté", "compré", "me costó")
  const pastExp = PAST_EXPENSE_REGEX.exec(folded);
  if (pastExp) {
    return {
      operationType: "GASTO",
      confidence: 0.97,
      isFutureContext: false,
      isPastContext: true,
      ambiguous: false,
      candidates: ["GASTO"],
      matchedTrigger: pastExp[0],
    };
  }

  // 7. Ambiguous "pagué" / "aboné"
  const payMatch = PAY_VERB_REGEX.exec(folded);
  if (payMatch) {
    const hasPurchasePrep = /\ben\s+[a-z]{2,}/.test(folded) || Boolean(hints.hasPurchaseConcept);
    const hasToCard =
      Boolean(hints.mentionsCardAsDestination) ||
      /\b(?:pague|abone)\s+(?:la\s+|a\s+la\s+|a\s+)?(?:bac\s*[12]|bac\s*(?:uno|dos)|fic\s*[12]|fic\s*(?:uno|dos)|tarjeta)\b/.test(
        folded
      );

    if (hasPurchasePrep && !hasToCard) {
      // e.g. "Pagué 25 dólares en Spotify con BAC2" -> GASTO
      return {
        operationType: "GASTO",
        confidence: 0.93,
        isFutureContext: false,
        isPastContext: true,
        ambiguous: false,
        candidates: ["GASTO"],
        matchedTrigger: payMatch[0],
      };
    }

    if (hasToCard && !hasPurchasePrep) {
      // e.g. "Pagué la BAC1" -> PAGO_TARJETA
      return {
        operationType: "PAGO_TARJETA",
        confidence: 0.92,
        isFutureContext: false,
        isPastContext: true,
        ambiguous: false,
        candidates: ["PAGO_TARJETA"],
        matchedTrigger: payMatch[0],
      };
    }

    // Cannot decide cleanly -> mark ambiguity and offer both GASTO and PAGO_TARJETA
    return {
      operationType: "GASTO",
      confidence: 0.55,
      isFutureContext: false,
      isPastContext: true,
      ambiguous: true,
      candidates: ["GASTO", "PAGO_TARJETA"],
      matchedTrigger: payMatch[0],
    };
  }

  return {
    operationType: null,
    confidence: 0,
    isFutureContext: false,
    isPastContext: false,
    ambiguous: false,
    candidates: [],
    matchedTrigger: null,
  };
}
