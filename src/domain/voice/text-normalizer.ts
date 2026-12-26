export interface NormalizedVoiceText {
  readonly original: string;
  readonly cleaned: string;
  readonly folded: string;
}

export function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Normalizes Spanish voice transcripts while preserving original text for audit,
 * preserving "$" and "L" currency markers and numeric separators, and normalizing "lps".
 */
export function normalizeVoiceText(raw: string): NormalizedVoiceText {
  const original = raw;

  let working = raw.trim().toLowerCase();

  // Normalize "lps." / "lps" -> "lempiras"
  working = working.replace(/\blps\.?\b/g, "lempiras");

  // Normalize "l." before number -> "l " (preserve L marker)
  working = working.replace(/\bl\.\s*(?=\d)/g, "l ");

  // Preserve decimal dots and thousands commas ONLY when between digits;
  // replace other punctuation (except $ and letters/digits/spaces) with space
  working = working.replace(/(?<!\d)[.,](?!\d)/g, " ");
  working = working.replace(/[¿?¡!;:"'()[\]{}]/g, " ");

  // Collapse multiple spaces
  const cleaned = working.replace(/\s+/g, " ").trim();
  const folded = stripAccents(cleaned);

  return {
    original,
    cleaned,
    folded,
  };
}
