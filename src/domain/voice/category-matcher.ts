import type { CategoryKind } from "../finance/category";
import { levenshteinDistance } from "./account-matcher";
import { stripAccents } from "./text-normalizer";

export interface CategoryRef {
  readonly id: string;
  readonly name: string;
  readonly kind: CategoryKind;
  readonly keywords: readonly string[];
}

export interface CategoryMatchResult {
  readonly categoryId: string | null;
  readonly categoryName: string | null;
  readonly suggestedFallbackId: string | null;
  readonly suggestedFallbackName: string | null;
  readonly confidence: number;
  readonly matchedKeyword: string | null;
}

export function matchCategory(
  text: string,
  categories: readonly CategoryRef[],
  expectedKind: CategoryKind | null,
  fuzzyThreshold = 0.82
): CategoryMatchResult {
  const folded = stripAccents(text.toLowerCase())
    .replace(/[.,;:!?¿¡"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const pool = expectedKind
    ? categories.filter((c) => c.kind === expectedKind)
    : categories;

  const fallback =
    pool.find((c) => stripAccents(c.name.toLowerCase()).startsWith("otros")) ??
    pool[pool.length - 1] ??
    null;

  if (!folded || pool.length === 0) {
    return {
      categoryId: null,
      categoryName: null,
      suggestedFallbackId: fallback?.id ?? null,
      suggestedFallbackName: fallback?.name ?? null,
      confidence: 0,
      matchedKeyword: null,
    };
  }

  const tokens = folded.split(" ").filter(Boolean);

  let best: {
    cat: CategoryRef;
    score: number;
    keyword: string;
    length: number;
  } | null = null;

  for (const cat of pool) {
    const terms = [cat.name, ...cat.keywords];
    for (const rawTerm of terms) {
      const term = stripAccents(rawTerm.toLowerCase()).trim();
      if (!term || term.length < 3) continue;

      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const exactRegex = new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`);
      let score = 0;

      if (exactRegex.test(folded)) {
        score = 0.96;
      } else if (!term.includes(" ") && term.length >= 5) {
        for (const tok of tokens) {
          if (tok.length < 4) continue;
          const maxLen = Math.max(tok.length, term.length);
          const sim = 1 - levenshteinDistance(tok, term) / maxLen;
          if (sim >= fuzzyThreshold && sim * 0.88 > score) {
            score = sim * 0.88;
          }
        }
      }

      if (
        score > 0 &&
        (!best || score > best.score || (score === best.score && term.length > best.length))
      ) {
        best = { cat, score, keyword: rawTerm, length: term.length };
      }
    }
  }

  if (!best) {
    return {
      categoryId: null,
      categoryName: null,
      suggestedFallbackId: fallback?.id ?? null,
      suggestedFallbackName: fallback?.name ?? null,
      confidence: 0.2,
      matchedKeyword: null,
    };
  }

  return {
    categoryId: best.cat.id,
    categoryName: best.cat.name,
    suggestedFallbackId: fallback?.id ?? null,
    suggestedFallbackName: fallback?.name ?? null,
    confidence: best.score,
    matchedKeyword: best.keyword,
  };
}
