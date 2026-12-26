import { describe, expect, it } from "vitest";
import { classifyConfidence, evaluateVoiceConfidence } from "./confidence";

describe("confidence", () => {
  it("clasifica umbrales alta (>=0.85), media (>=0.60) y baja (<0.60)", () => {
    expect(classifyConfidence(0.9)).toBe("ALTA");
    expect(classifyConfidence(0.85)).toBe("ALTA");
    expect(classifyConfidence(0.7)).toBe("MEDIA");
    expect(classifyConfidence(0.6)).toBe("MEDIA");
    expect(classifyConfidence(0.59)).toBe("BAJA");
  });

  it("calcula confianza global ponderada, lista faltantes y penaliza ambigüedad", () => {
    const high = evaluateVoiceConfidence({
      fields: {
        operationType: 0.97,
        amount: 0.98,
        currency: 0.98,
        source: 0.98,
        destination: 0,
        category: 0.96,
        date: 0.9,
      },
      requiredFields: ["operationType", "amount", "currency", "source", "category", "date"],
      missingFields: [],
      hasAmbiguity: false,
    });
    expect(high.level).toBe("ALTA");
    expect(high.overallConfidence).toBeGreaterThanOrEqual(0.95);

    const amb = evaluateVoiceConfidence({
      fields: {
        operationType: 0.97,
        amount: 0.98,
        currency: 0.98,
        source: 0.55,
        destination: 0,
        category: 0.96,
        date: 0.9,
      },
      requiredFields: ["operationType", "amount", "currency", "source", "category", "date"],
      missingFields: [],
      hasAmbiguity: true,
    });
    expect(amb.overallConfidence).toBeLessThanOrEqual(0.72);
    expect(amb.level).toBe("MEDIA");

    const missingCritical = evaluateVoiceConfidence({
      fields: {
        operationType: 0,
        amount: 0,
        currency: 0.62,
        source: 0,
        destination: 0,
        category: 0,
        date: 0.85,
      },
      requiredFields: ["operationType", "amount", "currency", "date"],
      missingFields: ["operationType", "amountCents"],
      hasAmbiguity: false,
    });
    expect(missingCritical.level).toBe("BAJA");
    expect(missingCritical.missingFields).toEqual(["operationType", "amountCents"]);
  });
});
