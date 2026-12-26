import type { CalendarDate } from "../shared/dates";
import type { Currency } from "../shared/money";
import {
  matchAccountsAndCards,
  type AccountRef,
  type CardRef,
  type EntityCandidate,
} from "./account-matcher";
import { matchCategory, type CategoryRef } from "./category-matcher";
import {
  DEFAULT_CONFIDENCE_THRESHOLDS,
  evaluateVoiceConfidence,
  type ConfidenceLevel,
  type ConfidenceThresholds,
  type FieldConfidenceMap,
} from "./confidence";
import { detectCurrency } from "./currency-detector";
import { detectOperation, type VoiceOperationType } from "./operation-detector";
import { parseRelativeDate } from "./relative-date-parser";
import { parseSpanishAmount } from "./spanish-number-parser";
import { normalizeVoiceText, stripAccents } from "./text-normalizer";

export interface VoiceAmbiguity {
  readonly field: "operationType" | "source" | "destination" | "currency";
  readonly message: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

export interface VoiceParseInput {
  readonly transcript: string;
  readonly today: CalendarDate;
  readonly accounts: readonly AccountRef[];
  readonly cards: readonly CardRef[];
  readonly categories: readonly CategoryRef[];
  readonly defaultCurrency: Currency;
  readonly fuzzyThreshold?: number;
  readonly confidenceThresholds?: ConfidenceThresholds;
}

export interface ParsedVoiceCommand {
  readonly parserSource: "DETERMINISTIC" | "LLM";
  readonly originalTranscript: string;
  readonly normalizedText: string;
  readonly isPlannedSuggestion: boolean;
  readonly operationType: VoiceOperationType | null;
  readonly amountCents: number | null;
  readonly currency: Currency;
  readonly currencyInferred: boolean;
  readonly sourceAccountId: string | null;
  readonly sourceCardId: string | null;
  readonly destinationAccountId: string | null;
  readonly destinationCardId: string | null;
  readonly categoryId: string | null;
  readonly suggestedCategoryId: string | null;
  readonly date: CalendarDate;
  readonly dateExplicit: boolean;
  readonly description: string;
  readonly fieldConfidence: FieldConfidenceMap;
  readonly overallConfidence: number;
  readonly confidenceLevel: ConfidenceLevel;
  readonly missingFields: readonly string[];
  readonly ambiguities: readonly VoiceAmbiguity[];
  readonly warnings: readonly string[];
}

function extractDescription(
  original: string,
  operationType: VoiceOperationType | null,
  matchedCategoryKeyword: string | null,
  matchedDate: string | null,
  matchedAmount: string | null,
  matchedAccountNames: readonly string[]
): string {
  // Prefer explicit concept after "en " or "de " (e.g., "en gasolina", "en Spotify", "de salario")
  const enMatch = /\ben\s+([a-zA-ZáéíóúñÁÉÍÓÚÑ0-9\s]{2,35}?)(?=\s+(?:con|de|desde|a|el|hoy|ayer|anteayer|antier|manana|en)\b|$)/i.exec(
    original
  );
  if (enMatch && enMatch[1]) {
    const candidate = enMatch[1].trim();
    const normCand = stripAccents(candidate.toLowerCase());
    const isJustAccount = matchedAccountNames.some((n) => stripAccents(n.toLowerCase()) === normCand);
    if (!isJustAccount && normCand !== "efectivo" && normCand !== "cash") {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  const deMatch = /\bde\s+([a-zA-ZáéíóúñÁÉÍÓÚÑ0-9\s]{2,35}?)(?=\s+(?:en|con|a|el|hoy|ayer|para)\b|$)/i.exec(
    original
  );
  if (deMatch && deMatch[1] && operationType !== "TRANSFERENCIA" && operationType !== "PAGO_TARJETA") {
    const candidate = deMatch[1].trim();
    const normCand = stripAccents(candidate.toLowerCase());
    const isJustAccount = matchedAccountNames.some((n) => stripAccents(n.toLowerCase()) === normCand);
    if (!isJustAccount && !/^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)$/i.test(normCand)) {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  if (matchedCategoryKeyword) {
    return matchedCategoryKeyword.charAt(0).toUpperCase() + matchedCategoryKeyword.slice(1);
  }

  if (operationType === "PAGO_TARJETA") {
    const cardName = matchedAccountNames[matchedAccountNames.length - 1];
    return cardName ? `Pago de tarjeta ${cardName}` : "Pago de tarjeta";
  }
  if (operationType === "TRANSFERENCIA") {
    return "Transferencia entre cuentas";
  }
  if (operationType === "INGRESO") {
    return "Ingreso";
  }

  // Fallback: strip matched amount/date and trim
  let fallback = original.trim();
  if (matchedDate) fallback = fallback.replace(new RegExp(matchedDate, "i"), "");
  if (matchedAmount) fallback = fallback.replace(new RegExp(matchedAmount, "i"), "");
  fallback = fallback.replace(/\s+/g, " ").trim();
  return fallback.slice(0, 80);
}

function candidateToOption(c: EntityCandidate): { value: string; label: string } {
  return {
    value: `${c.kind}:${c.id}`,
    label: `${c.kind === "CARD" ? "Tarjeta" : "Cuenta"} ${c.name}`,
  };
}

/**
 * Pure deterministic Spanish voice command parser. Never throws on empty or unrecognized input.
 */
export function parseSpanishVoiceCommand(input: VoiceParseInput): ParsedVoiceCommand {
  const norm = normalizeVoiceText(input.transcript);
  const warnings: string[] = [];
  const ambiguities: VoiceAmbiguity[] = [];
  const missingFields: string[] = [];

  if (!norm.folded) {
    return {
      parserSource: "DETERMINISTIC",
      originalTranscript: input.transcript,
      normalizedText: "",
      isPlannedSuggestion: false,
      operationType: null,
      amountCents: null,
      currency: input.defaultCurrency,
      currencyInferred: true,
      sourceAccountId: null,
      sourceCardId: null,
      destinationAccountId: null,
      destinationCardId: null,
      categoryId: null,
      suggestedCategoryId: null,
      date: input.today,
      dateExplicit: false,
      description: "",
      fieldConfidence: {
        operationType: 0,
        amount: 0,
        currency: 0,
        source: 0,
        destination: 0,
        category: 0,
        date: 0.85,
      },
      overallConfidence: 0,
      confidenceLevel: "BAJA",
      missingFields: ["operationType", "amountCents", "source", "categoryId"],
      ambiguities: [],
      warnings: ["No se detectó texto en el dictado."],
    };
  }

  const fuzzyThreshold = input.fuzzyThreshold ?? 0.78;

  // 1. Match accounts & cards first so operation detector knows if destination is a card
  const routing = matchAccountsAndCards(norm.folded, input.accounts, input.cards, fuzzyThreshold);

  // 2. Preliminary category check (helps disambiguate "pagué 25 dólares en Spotify")
  const prelimExpenseCat = matchCategory(norm.folded, input.categories, "GASTO", fuzzyThreshold);

  // 3. Detect operation type & tense
  const op = detectOperation(norm.folded, {
    mentionsCardAsDestination: routing.destinationIsCard,
    mentionsCard: routing.anyCardMentioned,
    hasPurchaseConcept: prelimExpenseCat.categoryId !== null,
  });

  if (op.ambiguous) {
    ambiguities.push({
      field: "operationType",
      message: 'El verbo "pagué" puede ser un gasto o un pago de tarjeta. Confirma el tipo.',
      options: op.candidates.map((c) => ({
        value: c,
        label: c === "PAGO_TARJETA" ? "Pago de tarjeta" : "Gasto",
      })),
    });
  }

  // 4. Parse relative or explicit date (with tense context!)
  const dateRes = parseRelativeDate(norm.folded, input.today, {
    isPastContext: op.isPastContext,
    isFutureContext: op.isFutureContext,
  });

  const isPlannedSuggestion = op.isFutureContext || (dateRes.isFutureDate && !op.isPastContext);

  // 5. Parse amount (excluding matched date text and card names so "30 de diciembre" or "BAC1" aren't parsed as amounts!)
  const excludePatterns: string[] = [];
  if (dateRes.matchedText) excludePatterns.push(dateRes.matchedText);
  for (const c of input.cards) {
    excludePatterns.push(c.name, ...c.aliases);
  }

  const amountRes = parseSpanishAmount(norm.folded, { excludePatterns });
  if (amountRes.warning) warnings.push(amountRes.warning);

  // 6. Assign source & destination according to operation type
  let sourceAccountId: string | null = null;
  let sourceCardId: string | null = null;
  let destinationAccountId: string | null = null;
  let destinationCardId: string | null = null;
  let sourceConf = 0;
  let destConf = 0;
  const matchedEntityNames: string[] = [];

  if (op.operationType === "GASTO") {
    const src = routing.source;
    if (src.best) {
      matchedEntityNames.push(src.best.name);
      sourceConf = src.confidence;
      if (src.best.kind === "ACCOUNT") sourceAccountId = src.best.id;
      else sourceCardId = src.best.id;
      if (src.ambiguous) {
        ambiguities.push({
          field: "source",
          message: "Hay más de una cuenta o tarjeta posible. Elige la correcta.",
          options: src.candidates.map(candidateToOption),
        });
      }
    }
  } else if (op.operationType === "INGRESO") {
    const dst = routing.destination;
    if (dst.best) {
      matchedEntityNames.push(dst.best.name);
      destConf = dst.confidence;
      if (dst.best.kind === "ACCOUNT") destinationAccountId = dst.best.id;
      else destinationCardId = dst.best.id;
      if (dst.ambiguous) {
        ambiguities.push({
          field: "destination",
          message: "Hay más de una cuenta destino posible. Elige la correcta.",
          options: dst.candidates.map(candidateToOption),
        });
      }
    }
  } else if (op.operationType === "PAGO_TARJETA") {
    const src = routing.source;
    const dst = routing.destination;
    if (src.best && src.best.kind === "ACCOUNT") {
      sourceAccountId = src.best.id;
      sourceConf = src.confidence;
      matchedEntityNames.push(src.best.name);
    }
    if (dst.best && dst.best.kind === "CARD") {
      destinationCardId = dst.best.id;
      destConf = dst.confidence;
      matchedEntityNames.push(dst.best.name);
    }
    if (src.ambiguous) {
      ambiguities.push({
        field: "source",
        message: "Confirma la cuenta origen del pago de tarjeta.",
        options: src.candidates.map(candidateToOption),
      });
    }
    if (dst.ambiguous) {
      ambiguities.push({
        field: "destination",
        message: "Confirma la tarjeta destino.",
        options: dst.candidates.map(candidateToOption),
      });
    }
  } else if (op.operationType === "TRANSFERENCIA") {
    const src = routing.source;
    const dst = routing.destination;
    if (src.best && src.best.kind === "ACCOUNT") {
      sourceAccountId = src.best.id;
      sourceConf = src.confidence;
      matchedEntityNames.push(src.best.name);
    }
    if (dst.best && dst.best.kind === "ACCOUNT" && dst.best.id !== sourceAccountId) {
      destinationAccountId = dst.best.id;
      destConf = dst.confidence;
      matchedEntityNames.push(dst.best.name);
    }
  }

  // 7. Detect currency (fallback to matched account currency or defaultCurrency)
  const matchedAccount =
    input.accounts.find((a) => a.id === sourceAccountId || a.id === destinationAccountId) ?? null;
  const fallbackCurrency = matchedAccount?.currency ?? input.defaultCurrency;
  const currRes = detectCurrency(norm.cleaned, fallbackCurrency);

  if (!currRes.explicit) {
    warnings.push(`Moneda inferida (${currRes.currency}); confirma si es correcta.`);
  } else if (
    matchedAccount &&
    matchedAccount.currency !== currRes.currency &&
    op.operationType !== "PAGO_TARJETA" &&
    op.operationType !== "TRANSFERENCIA"
  ) {
    warnings.push(
      `La moneda dictada (${currRes.currency}) difiere de la moneda de "${matchedAccount.name}" (${matchedAccount.currency}).`
    );
  }

  // 8. Category matching (only for GASTO / INGRESO)
  let categoryId: string | null = null;
  let suggestedCategoryId: string | null = null;
  let categoryConf = 1;
  let matchedCatKeyword: string | null = null;

  if (op.operationType === "GASTO" || op.operationType === "INGRESO") {
    const catRes = matchCategory(norm.folded, input.categories, op.operationType, fuzzyThreshold);
    categoryId = catRes.categoryId;
    suggestedCategoryId = catRes.suggestedFallbackId;
    categoryConf = catRes.confidence;
    matchedCatKeyword = catRes.matchedKeyword;
  }

  // 9. Missing fields list
  if (!op.operationType) missingFields.push("operationType");
  if (amountRes.amountCents === null) missingFields.push("amountCents");

  const requiredFields: (keyof FieldConfidenceMap)[] = [
    "operationType",
    "amount",
    "currency",
    "date",
  ];

  if (op.operationType === "GASTO") {
    requiredFields.push("source", "category");
    if (!sourceAccountId && !sourceCardId) missingFields.push("source");
    if (!categoryId) missingFields.push("categoryId");
  } else if (op.operationType === "INGRESO") {
    requiredFields.push("destination", "category");
    if (!destinationAccountId && !destinationCardId) missingFields.push("destination");
    if (!categoryId) missingFields.push("categoryId");
  } else if (op.operationType === "PAGO_TARJETA") {
    requiredFields.push("source", "destination");
    if (!sourceAccountId) missingFields.push("source");
    if (!destinationCardId) missingFields.push("destination");
  } else if (op.operationType === "TRANSFERENCIA") {
    requiredFields.push("source", "destination");
    if (!sourceAccountId) missingFields.push("source");
    if (!destinationAccountId) missingFields.push("destination");
  }

  const fieldConfidence: FieldConfidenceMap = {
    operationType: op.confidence,
    amount: amountRes.confidence,
    currency: currRes.confidence,
    source: sourceConf,
    destination: destConf,
    category: categoryConf,
    date: dateRes.confidence,
  };

  const confEval = evaluateVoiceConfidence({
    fields: fieldConfidence,
    requiredFields,
    missingFields,
    hasAmbiguity: ambiguities.length > 0,
    thresholds: input.confidenceThresholds ?? DEFAULT_CONFIDENCE_THRESHOLDS,
  });

  const description = extractDescription(
    input.transcript,
    op.operationType,
    matchedCatKeyword,
    dateRes.matchedText,
    amountRes.matchedText,
    matchedEntityNames
  );

  return {
    parserSource: "DETERMINISTIC",
    originalTranscript: input.transcript,
    normalizedText: norm.cleaned,
    isPlannedSuggestion,
    operationType: op.operationType,
    amountCents: amountRes.amountCents,
    currency: currRes.currency,
    currencyInferred: !currRes.explicit,
    sourceAccountId,
    sourceCardId,
    destinationAccountId,
    destinationCardId,
    categoryId,
    suggestedCategoryId,
    date: dateRes.date,
    dateExplicit: dateRes.explicit,
    description,
    fieldConfidence,
    overallConfidence: confEval.overallConfidence,
    confidenceLevel: confEval.level,
    missingFields: confEval.missingFields,
    ambiguities,
    warnings,
  };
}
