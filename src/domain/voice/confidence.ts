export type ConfidenceLevel = "ALTA" | "MEDIA" | "BAJA";

export interface ConfidenceThresholds {
  readonly high: number; // default 0.85
  readonly medium: number; // default 0.60
}

export const DEFAULT_CONFIDENCE_THRESHOLDS: ConfidenceThresholds = {
  high: 0.85,
  medium: 0.6,
};

export interface FieldConfidenceMap {
  readonly operationType: number;
  readonly amount: number;
  readonly currency: number;
  readonly source: number;
  readonly destination: number;
  readonly category: number;
  readonly date: number;
}

export interface ConfidenceEvaluation {
  readonly overallConfidence: number;
  readonly level: ConfidenceLevel;
  readonly missingFields: readonly string[];
}

export function classifyConfidence(
  score: number,
  thresholds: ConfidenceThresholds = DEFAULT_CONFIDENCE_THRESHOLDS
): ConfidenceLevel {
  if (score >= thresholds.high) return "ALTA";
  if (score >= thresholds.medium) return "MEDIA";
  return "BAJA";
}

/**
 * Computes weighted global confidence across parsed fields.
 * Amount and operation type carry the highest weights; missing critical fields cap the score.
 */
export function evaluateVoiceConfidence(params: {
  readonly fields: FieldConfidenceMap;
  readonly requiredFields: readonly (keyof FieldConfidenceMap)[];
  readonly missingFields: readonly string[];
  readonly hasAmbiguity: boolean;
  readonly thresholds?: ConfidenceThresholds;
}): ConfidenceEvaluation {
  const weights: Record<keyof FieldConfidenceMap, number> = {
    amount: 0.3,
    operationType: 0.25,
    source: 0.18,
    destination: 0.12,
    currency: 0.06,
    category: 0.05,
    date: 0.04,
  };

  let weightedSum = 0;
  let totalWeight = 0;

  for (const field of params.requiredFields) {
    const w = weights[field];
    weightedSum += (params.fields[field] ?? 0) * w;
    totalWeight += w;
  }

  let overall = totalWeight > 0 ? weightedSum / totalWeight : 0;

  // Penalty for ambiguities
  if (params.hasAmbiguity) {
    overall = Math.min(overall, 0.72);
  }

  // Cap confidence when critical fields (amount, operationType, source/destination) are missing
  if (
    params.missingFields.includes("amountCents") ||
    params.missingFields.includes("operationType")
  ) {
    overall = Math.min(overall, 0.45);
  } else if (params.missingFields.length > 0) {
    overall = Math.min(overall, 0.78);
  }

  overall = Math.max(0, Math.min(1, Math.round(overall * 100) / 100));

  return {
    overallConfidence: overall,
    level: classifyConfidence(overall, params.thresholds ?? DEFAULT_CONFIDENCE_THRESHOLDS),
    missingFields: params.missingFields,
  };
}
