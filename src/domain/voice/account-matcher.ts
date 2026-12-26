import type { Currency } from "../shared/money";
import { stripAccents } from "./text-normalizer";

export interface AccountRef {
  readonly id: string;
  readonly name: string;
  readonly currency: Currency;
  readonly aliases: readonly string[];
}

export interface CardRef {
  readonly id: string;
  readonly name: string;
  readonly bank?: string;
  readonly aliases: readonly string[];
}

export interface EntityCandidate {
  readonly kind: "ACCOUNT" | "CARD";
  readonly id: string;
  readonly name: string;
  readonly score: number;
  readonly matchedAlias: string;
}

export interface EntityMatchResult {
  readonly best: EntityCandidate | null;
  readonly candidates: readonly EntityCandidate[];
  readonly ambiguous: boolean;
  readonly confidence: number;
}

export interface AccountCardRoutingResult {
  readonly source: EntityMatchResult;
  readonly destination: EntityMatchResult;
  readonly anyCardMentioned: boolean;
  readonly destinationIsCard: boolean;
}

const DEFAULT_FUZZY_THRESHOLD = 0.78;
const AMBIGUITY_MARGIN = 0.08;

function normalizeSpokenNumbers(text: string): string {
  return text
    .replace(/\b(bac|fic|ficohsa)\s+uno\b/g, "$11")
    .replace(/\b(bac|fic|ficohsa)\s+1\b/g, "$11")
    .replace(/\b(bac|fic|ficohsa)\s+dos\b/g, "$12")
    .replace(/\b(bac|fic|ficohsa)\s+2\b/g, "$12")
    .replace(/\b(bac|fic|ficohsa)\s+tres\b/g, "$13")
    .replace(/\b(bac|fic|ficohsa)\s+3\b/g, "$13");
}

function prepText(text: string): string {
  return normalizeSpokenNumbers(
    stripAccents(text.toLowerCase())
      .replace(/[.,;:!?¿¡"']/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a[i - 1];
    for (let j = 1; j <= n; j++) {
      const cost = chA === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost
      );
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j] ?? 0;
  }
  return prev[n] ?? 0;
}

function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

function scoreAliasInText(
  normalizedText: string,
  textTokens: readonly string[],
  rawAlias: string,
  fuzzyThreshold: number
): number {
  const alias = prepText(rawAlias);
  if (!alias) return 0;

  // 1. Exact phrase match on word boundaries
  const exactRegex = new RegExp(`(?:^|\\s)${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`);
  if (exactRegex.test(normalizedText)) {
    return 1.0;
  }

  // 2. Multi-word alias sliding window fuzzy match
  const aliasTokens = alias.split(" ").filter(Boolean);
  const windowSize = aliasTokens.length;

  let bestFuzzy = 0;
  if (windowSize === 1 && alias.length >= 4) {
    for (const tok of textTokens) {
      if (tok.length < 3) continue;
      // Avoid matching short generic stop words
      const sim = similarity(tok, alias);
      if (sim >= fuzzyThreshold && sim > bestFuzzy) {
        bestFuzzy = sim * 0.92; // slight discount for fuzzy vs exact
      }
    }
  } else if (windowSize > 1 && textTokens.length >= windowSize) {
    for (let i = 0; i <= textTokens.length - windowSize; i++) {
      const phrase = textTokens.slice(i, i + windowSize).join(" ");
      const sim = similarity(phrase, alias);
      if (sim >= fuzzyThreshold && sim > bestFuzzy) {
        bestFuzzy = sim * 0.92;
      }
    }
  }

  return bestFuzzy;
}

function matchEntitiesInFragment(
  fragment: string,
  accounts: readonly AccountRef[],
  cards: readonly CardRef[],
  fuzzyThreshold: number
): EntityMatchResult {
  const norm = prepText(fragment);
  if (!norm) {
    return { best: null, candidates: [], ambiguous: false, confidence: 0 };
  }

  const tokens = norm.split(" ").filter(Boolean);
  const explicitlyCard = /\btarjeta\b/.test(norm);
  const explicitlyAccount = /\b(cuenta|ahorro|corriente)\b/.test(norm);

  const scored: EntityCandidate[] = [];

  for (const acc of accounts) {
    const allAliases = [acc.name, ...acc.aliases];
    let bestScore = 0;
    let bestAlias = acc.name;
    for (const alias of allAliases) {
      const s = scoreAliasInText(norm, tokens, alias, fuzzyThreshold);
      if (s > bestScore) {
        bestScore = s;
        bestAlias = alias;
      }
    }
    if (bestScore >= fuzzyThreshold * 0.9) {
      let adjusted = bestScore;
      if (explicitlyAccount) adjusted = Math.min(1, adjusted + 0.12);
      if (explicitlyCard) adjusted = Math.max(0, adjusted - 0.25);
      scored.push({
        kind: "ACCOUNT",
        id: acc.id,
        name: acc.name,
        score: adjusted,
        matchedAlias: bestAlias,
      });
    }
  }

  for (const card of cards) {
    const allAliases = [card.name, ...(card.bank ? [card.bank] : []), ...card.aliases];
    let bestScore = 0;
    let bestAlias = card.name;
    for (const alias of allAliases) {
      const s = scoreAliasInText(norm, tokens, alias, fuzzyThreshold);
      if (s > bestScore) {
        bestScore = s;
        bestAlias = alias;
      }
    }
    if (bestScore >= fuzzyThreshold * 0.9) {
      let adjusted = bestScore;
      if (explicitlyCard) adjusted = Math.min(1, adjusted + 0.15);
      if (explicitlyAccount) adjusted = Math.max(0, adjusted - 0.25);
      scored.push({
        kind: "CARD",
        id: card.id,
        name: card.name,
        score: adjusted,
        matchedAlias: bestAlias,
      });
    }
  }

  // Filter out candidates dropped below threshold after penalty
  const viable = scored
    .filter((c) => c.score >= fuzzyThreshold * 0.85)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Prefer longer matched alias (e.g. "bac1" over "bac", "tarjeta atlantida" over "atlantida")
      return prepText(b.matchedAlias).length - prepText(a.matchedAlias).length;
    });

  const first = viable[0] ?? null;
  if (!first) {
    return { best: null, candidates: [], ambiguous: false, confidence: 0 };
  }

  // Ambiguity if top-2 have close scores AND same alias specificity (e.g. "atlantida" matches account Atlántida and card ATL)
  const second = viable[1];
  const isAmbiguous =
    second !== undefined &&
    Math.abs(first.score - second.score) <= AMBIGUITY_MARGIN &&
    // Don't treat "bac1" vs "bac" as ambiguous when "bac1" matched explicitly (longer alias)
    !(
      first.score === 1 &&
      second.score < 1
    ) &&
    !(
      prepText(first.matchedAlias).length > prepText(second.matchedAlias).length &&
      prepText(first.matchedAlias).includes(prepText(second.matchedAlias))
    );

  return {
    best: first,
    candidates: viable.slice(0, 4),
    ambiguous: isAmbiguous,
    confidence: isAmbiguous ? Math.min(0.55, first.score * 0.6) : Math.min(0.98, first.score),
  };
}

/**
 * Matches source and destination accounts/cards from Spanish transcript using prepositions
 * ("de X a Y", "con la tarjeta X", "en efectivo", "a la tarjeta Y") and fuzzy alias matching.
 */
export function matchAccountsAndCards(
  text: string,
  accounts: readonly AccountRef[],
  cards: readonly CardRef[],
  fuzzyThreshold: number = DEFAULT_FUZZY_THRESHOLD
): AccountCardRoutingResult {
  const norm = prepText(text);

  // 1. Check "de/desde <SRC> a/hacia/para <DST>" pattern for transfers & card payments
  const fromToMatch = /\b(?:de|desde)\s+(.+?)\s+(?:a|hacia|para)\s+(.+)$/.exec(norm);
  if (fromToMatch) {
    const srcFrag = fromToMatch[1] ?? "";
    const dstFrag = fromToMatch[2] ?? "";
    const srcMatch = matchEntitiesInFragment(srcFrag, accounts, cards, fuzzyThreshold);
    const dstMatch = matchEntitiesInFragment(dstFrag, accounts, cards, fuzzyThreshold);

    if (srcMatch.best || dstMatch.best) {
      return {
        source: srcMatch,
        destination: dstMatch,
        anyCardMentioned: srcMatch.best?.kind === "CARD" || dstMatch.best?.kind === "CARD",
        destinationIsCard: dstMatch.best?.kind === "CARD",
      };
    }
  }

  // 2. Check explicit card payment / destination phrases without source: "a la tarjeta X", "pague la BAC1"
  const toCardMatch = /\b(?:a\s+(?:la\s+)?tarjeta|pague\s+(?:la\s+)?tarjeta|abone\s+(?:a\s+)?(?:la\s+)?tarjeta)\s+(.+)$/.exec(
    norm
  );
  if (toCardMatch) {
    const dstMatch = matchEntitiesInFragment(`tarjeta ${toCardMatch[1] ?? ""}`, accounts, cards, fuzzyThreshold);
    return {
      source: { best: null, candidates: [], ambiguous: false, confidence: 0 },
      destination: dstMatch,
      anyCardMentioned: dstMatch.best?.kind === "CARD",
      destinationIsCard: dstMatch.best?.kind === "CARD",
    };
  }

  // 3. Single entity phrase ("con la tarjeta BAC1", "en efectivo", "en Banpaís", "con BAC2")
  const singleMatch = matchEntitiesInFragment(norm, accounts, cards, fuzzyThreshold);
  const usedAsInstrument = /\bcon\s+(?:la\s+|mi\s+)?(?:tarjeta\s+)?/.test(norm);
  const usedAsCardDestination =
    singleMatch.best?.kind === "CARD" &&
    !usedAsInstrument &&
    /\b(?:a\s+(?:la\s+)?|pague\s+(?:la\s+|mi\s+)?|abone\s+(?:a\s+)?(?:la\s+)?)/.test(norm);
  return {
    source: singleMatch,
    destination: singleMatch,
    anyCardMentioned: singleMatch.best?.kind === "CARD",
    destinationIsCard: usedAsCardDestination,
  };
}
