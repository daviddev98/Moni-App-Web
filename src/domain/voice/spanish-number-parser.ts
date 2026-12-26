import { decimalStringToCents } from "../shared/money";
import { stripAccents } from "./text-normalizer";

export interface SpanishNumberParseResult {
  readonly amountCents: number | null;
  readonly confidence: number;
  readonly matchedText: string | null;
  readonly warning?: string;
}

export interface SpanishNumberParseOptions {
  /** Substrings (like matched date text or card aliases) to mask out before looking for amounts */
  readonly excludePatterns?: readonly string[];
  readonly enableColloquialLucas?: boolean;
}

const UNITS: Readonly<Record<string, number>> = {
  cero: 0,
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiuno: 21,
  veintiuna: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
};

const TENS: Readonly<Record<string, number>> = {
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
};

const HUNDREDS: Readonly<Record<string, number>> = {
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
};

function isNumberWord(token: string): boolean {
  return (
    token in UNITS ||
    token in TENS ||
    token in HUNDREDS ||
    token === "mil" ||
    token === "millon" ||
    token === "millones" ||
    token === "medio" ||
    token === "media"
  );
}

/**
 * Parses a sequence of Spanish number words into an integer (e.g. ["mil", "doscientos", "cincuenta"] -> 1250).
 */
export function parseSpanishWordsToInt(tokens: readonly string[]): number | null {
  if (tokens.length === 0) return null;

  // Special case: "medio millon" -> 500,000
  if (tokens.length === 2 && (tokens[0] === "medio" || tokens[0] === "media") && tokens[1] === "millon") {
    return 500_000;
  }

  let total = 0;
  let current = 0;
  let consumedAny = false;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] ?? "";
    if (t === "y") {
      // Valid conjunction between tens and units
      continue;
    }
    if (t in HUNDREDS) {
      current += HUNDREDS[t] ?? 0;
      consumedAny = true;
    } else if (t in TENS) {
      current += TENS[t] ?? 0;
      consumedAny = true;
    } else if (t in UNITS) {
      current += UNITS[t] ?? 0;
      consumedAny = true;
    } else if (t === "mil") {
      const multiplier = current === 0 ? 1 : current;
      total += multiplier * 1000;
      current = 0;
      consumedAny = true;
    } else if (t === "millon" || t === "millones") {
      const multiplier = current === 0 ? 1 : current;
      total += multiplier * 1_000_000;
      current = 0;
      consumedAny = true;
    } else {
      return null;
    }
  }

  if (!consumedAny) return null;
  return total + current;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskExclusions(text: string, excludePatterns: readonly string[] | undefined): string {
  let working = text;

  // Mask explicit date patterns like "el 30 de diciembre", "6 de enero" even if caller didn't pass them
  working = working.replace(
    /\b(?:el\s+)?\d{1,2}\s+de\s+(?:enero|ene|febrero|feb|marzo|mar|abril|abr|mayo|may|junio|jun|julio|jul|agosto|ago|septiembre|setiembre|sep|octubre|oct|noviembre|nov|diciembre|dic)(?:\s+(?:de|del)\s+\d{4})?\b/g,
    " "
  );
  // Mask "el 15" / "el dia 15"
  working = working.replace(/\b(?:el\s+dia|el)\s+\d{1,2}\b/g, " ");

  // Mask card names with trailing digits or spoken digits: "bac1", "bac 1", "bac uno", "fic dos", "ficohsa 2"
  working = working.replace(
    /\b(?:bac|fic|ficohsa|atl|atlantida)\s*(?:1|2|3|4|uno|dos|tres|cuatro)\b/g,
    " "
  );

  if (excludePatterns) {
    for (const pat of excludePatterns) {
      const normPat = stripAccents(pat.toLowerCase()).trim();
      if (!normPat) continue;
      working = working.replace(new RegExp(escapeRegExp(normPat), "g"), " ");
    }
  }

  return working.replace(/\s+/g, " ").trim();
}

function extractFractionCents(tokens: readonly string[], startIndex: number): {
  cents: number;
  consumedTokens: number;
} | null {
  const connector = tokens[startIndex];
  if (connector !== "con" && connector !== "punto") return null;

  let idx = startIndex + 1;
  const first = tokens[idx];
  if (!first) return null;

  // Digit fraction: "con 50" or "con 99"
  if (/^\d{1,2}$/.test(first)) {
    const val = first.length === 1 ? Number(first) * 10 : Number(first);
    idx += 1;
    if (tokens[idx] === "centavos" || tokens[idx] === "centavo") idx += 1;
    return { cents: val, consumedTokens: idx - startIndex };
  }

  // Word fraction: "con cincuenta", "con noventa y nueve centavos"
  const fracWords: string[] = [];
  while (idx < tokens.length) {
    const w = tokens[idx] ?? "";
    if (w in UNITS || w in TENS || (w === "y" && fracWords.length > 0)) {
      fracWords.push(w);
      idx += 1;
    } else {
      break;
    }
  }
  if (fracWords.length === 0) return null;
  const fracInt = parseSpanishWordsToInt(fracWords);
  if (fracInt === null || fracInt < 0 || fracInt > 99) return null;

  if (tokens[idx] === "centavos" || tokens[idx] === "centavo") idx += 1;
  return { cents: fracInt, consumedTokens: idx - startIndex };
}

export function parseSpanishAmount(
  text: string,
  options: SpanishNumberParseOptions = {}
): SpanishNumberParseResult {
  const folded = stripAccents(text.toLowerCase());
  const masked = maskExclusions(folded, options.excludePatterns);

  if (!masked) {
    return { amountCents: null, confidence: 0, matchedText: null };
  }

  // Guard: "quinientos cincuenta centavos" (a number >= 100 immediately followed by "centavos" with no "con")
  const tokens = masked.split(/\s+/).filter(Boolean);

  // 1. Check colloquial "luca" / "lucas" (configurable, enabled by default)
  if (options.enableColloquialLucas !== false) {
    const lucaIdx = tokens.findIndex((t) => t === "luca" || t === "lucas");
    if (lucaIdx >= 0) {
      let multiplier = 1;
      let matched = tokens[lucaIdx] ?? "lucas";
      if (lucaIdx > 0) {
        const prev = tokens[lucaIdx - 1] ?? "";
        if (/^\d+$/.test(prev)) {
          multiplier = Number(prev);
          matched = `${prev} ${matched}`;
        } else {
          // Look back for up to 3 number words
          const prevWords: string[] = [];
          for (let j = lucaIdx - 1; j >= 0 && j >= lucaIdx - 3; j--) {
            const w = tokens[j] ?? "";
            if (isNumberWord(w) || w === "y") prevWords.unshift(w);
            else break;
          }
          const parsedPrev = parseSpanishWordsToInt(prevWords);
          if (parsedPrev !== null && parsedPrev > 0) {
            multiplier = parsedPrev;
            matched = `${prevWords.join(" ")} ${matched}`;
          }
        }
      }
      return {
        amountCents: multiplier * 1000 * 100,
        confidence: 0.72,
        matchedText: matched,
        warning: 'Se interpretó "luca(s)" como miles de lempiras; verifica el monto.',
      };
    }
  }

  // 2. Numeric digits (e.g. "500", "1,250", "500.50", "$25", "l 500", "10,500")
  const digitRegex = /(?:^|\s)(?:\$|l\.?\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?=\s|$|[^\d.,])/g;
  const digitMatch = digitRegex.exec(masked);
  if (digitMatch) {
    const intPart = digitMatch[1] ?? "";
    const fracPart = digitMatch[2];
    const rawNum = fracPart !== undefined ? `${intPart}.${fracPart}` : intPart;

    // Check if followed by "con <cents>" when there was no decimal dot
    const matchEnd = digitMatch.index + digitMatch[0].length;
    const afterMatch = masked.slice(matchEnd).trim();
    const afterTokens = afterMatch.split(/\s+/).filter(Boolean);

    // Check for ambiguous "<digits >= 100> centavos"
    if (afterTokens[0] === "centavos" || afterTokens[0] === "centavo") {
      const parsedInt = Number(intPart.replace(/,/g, ""));
      if (parsedInt >= 100) {
        return {
          amountCents: null,
          confidence: 0.2,
          matchedText: `${rawNum} ${afterTokens[0]}`,
          warning: "Expresión ambigua en centavos; confirma el monto manualmente.",
        };
      }
      return {
        amountCents: parsedInt,
        confidence: 0.9,
        matchedText: `${rawNum} ${afterTokens[0]}`,
      };
    }

    const baseRes = decimalStringToCents(rawNum);
    if (baseRes.ok && baseRes.value > 0) {
      let amountCents = baseRes.value;
      let matchedText = digitMatch[0].trim();

      if (fracPart === undefined) {
        // Optional currency word between number and "con <cents>"
        let fracStart = 0;
        const currencySkip = afterTokens[0];
        if (
          currencySkip === "lempiras" ||
          currencySkip === "lempira" ||
          currencySkip === "dolares" ||
          currencySkip === "dolar"
        ) {
          fracStart = 1;
        }
        const frac = extractFractionCents(afterTokens, fracStart);
        if (frac) {
          amountCents += frac.cents;
          matchedText = `${matchedText} ${afterTokens.slice(0, fracStart + frac.consumedTokens).join(" ")}`;
        }
      }

      return {
        amountCents,
        confidence: 0.98,
        matchedText,
      };
    }
  }

  // 3. Spoken Spanish number words
  for (let i = 0; i < tokens.length; i++) {
    const startToken = tokens[i] ?? "";
    if (!isNumberWord(startToken)) continue;
    // Skip lone "un"/"una" when NOT followed by scale/number (e.g., "compré una camisa", "un café")
    if (
      (startToken === "un" || startToken === "una") &&
      tokens[i + 1] !== "mil" &&
      tokens[i + 1] !== "millon" &&
      tokens[i + 1] !== "lempira" &&
      tokens[i + 1] !== "dolar"
    ) {
      continue;
    }

    const wordSpan: string[] = [];
    let j = i;
    while (j < tokens.length) {
      const w = tokens[j] ?? "";
      if (isNumberWord(w)) {
        wordSpan.push(w);
        j++;
      } else if (w === "y" && wordSpan.length > 0 && j + 1 < tokens.length && isNumberWord(tokens[j + 1] ?? "")) {
        wordSpan.push(w);
        j++;
      } else {
        break;
      }
    }

    const wholeInt = parseSpanishWordsToInt(wordSpan);
    if (wholeInt === null || wholeInt <= 0) continue;

    // Guard against "quinientos cincuenta centavos"
    const nextToken = tokens[j];
    if (nextToken === "centavos" || nextToken === "centavo") {
      if (wholeInt >= 100) {
        return {
          amountCents: null,
          confidence: 0.2,
          matchedText: [...wordSpan, nextToken].join(" "),
          warning: "Expresión ambigua en centavos; confirma el monto manualmente.",
        };
      }
      return {
        amountCents: wholeInt,
        confidence: 0.85,
        matchedText: [...wordSpan, nextToken].join(" "),
      };
    }

    let cents = wholeInt * 100;
    let endIdx = j;

    // Allow currency word between whole part and "con <fraction>":
    // e.g. "veinte dolares con noventa y nueve centavos"
    let fracStart = j;
    if (
      tokens[fracStart] === "lempiras" ||
      tokens[fracStart] === "lempira" ||
      tokens[fracStart] === "dolares" ||
      tokens[fracStart] === "dolar"
    ) {
      fracStart += 1;
    }

    const frac = extractFractionCents(tokens, fracStart);
    if (frac) {
      cents += frac.cents;
      endIdx = fracStart + frac.consumedTokens;
    }

    return {
      amountCents: cents,
      confidence: 0.92,
      matchedText: tokens.slice(i, endIdx).join(" "),
    };
  }

  return { amountCents: null, confidence: 0, matchedText: null };
}
