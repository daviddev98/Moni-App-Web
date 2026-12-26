import type { Currency } from "../shared/money";
import { stripAccents } from "./text-normalizer";

export interface CurrencyDetectionResult {
  readonly currency: Currency;
  readonly explicit: boolean;
  readonly confidence: number;
  readonly matchedToken: string | null;
}

export function detectCurrency(
  text: string,
  fallbackCurrency: Currency = "HNL"
): CurrencyDetectionResult {
  const folded = stripAccents(text.toLowerCase());

  // USD patterns: $, usd, dolares, dolar
  const usdMatch = /(\$\s*\d|\$|\busd\b|\bdolares\b|\bdolar\b)/.exec(folded);
  if (usdMatch) {
    return {
      currency: "USD",
      explicit: true,
      confidence: 0.98,
      matchedToken: usdMatch[0].trim(),
    };
  }

  // HNL patterns: lempiras, lempira, lps, hnl, "L 500", "L. 500", "500 L"
  const hnlWordMatch = /(\blempiras\b|\blempira\b|\blps\.?\b|\bhnl\b)/.exec(folded);
  if (hnlWordMatch) {
    return {
      currency: "HNL",
      explicit: true,
      confidence: 0.98,
      matchedToken: hnlWordMatch[0].trim(),
    };
  }

  const hnlSymbolMatch = /(?:^|\s)(l\.?\s*\d+|\d+(?:[.,]\d+)?\s*l)(?=\s|$)/.exec(folded);
  if (hnlSymbolMatch) {
    return {
      currency: "HNL",
      explicit: true,
      confidence: 0.95,
      matchedToken: "L",
    };
  }

  return {
    currency: fallbackCurrency,
    explicit: false,
    confidence: 0.62,
    matchedToken: null,
  };
}
