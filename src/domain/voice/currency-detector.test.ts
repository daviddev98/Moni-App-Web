import { describe, expect, it } from "vitest";
import { detectCurrency } from "./currency-detector";

describe("currency-detector", () => {
  it("detecta HNL a partir de lempiras, lempira, lps, L y HNL", () => {
    for (const phrase of [
      "500 lempiras",
      "1 lempira",
      "500 lps",
      "L 500",
      "L. 1200",
      "500 HNL",
    ]) {
      const res = detectCurrency(phrase, "USD");
      expect(res.currency).toBe("HNL");
      expect(res.explicit).toBe(true);
      expect(res.confidence).toBeGreaterThanOrEqual(0.95);
    }
  });

  it("detecta USD a partir de dólares, dólar, USD y '$' pegado al número", () => {
    for (const phrase of ["25 dólares", "1 dólar", "25 USD", "$25", "$ 18.50"]) {
      const res = detectCurrency(phrase, "HNL");
      expect(res.currency).toBe("USD");
      expect(res.explicit).toBe(true);
      expect(res.confidence).toBeGreaterThanOrEqual(0.95);
    }
  });

  it("infiere la moneda por defecto con menor confianza cuando no se menciona", () => {
    const res = detectCurrency("Gasté 150 en café en efectivo", "HNL");
    expect(res.currency).toBe("HNL");
    expect(res.explicit).toBe(false);
    expect(res.confidence).toBeLessThan(0.75);
  });
});
