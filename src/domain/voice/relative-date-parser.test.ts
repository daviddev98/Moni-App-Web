import { describe, expect, it } from "vitest";
import { parseRelativeDate } from "./relative-date-parser";

describe("relative-date-parser", () => {
  const today = "2026-12-26"; // Sábado

  it("resuelve hoy, ayer, anteayer/antier, mañana y sin fecha (= hoy)", () => {
    expect(parseRelativeDate("Gasté 100 hoy", today).date).toBe("2026-12-26");
    expect(parseRelativeDate("Gasté 150 ayer", today).date).toBe("2026-12-25");
    expect(parseRelativeDate("Gasté 200 anteayer", today).date).toBe("2026-12-24");
    expect(parseRelativeDate("Gasté 200 antier", today).date).toBe("2026-12-24");

    const tomorrow = parseRelativeDate("Voy a pagar mañana", today, { isFutureContext: true });
    expect(tomorrow.date).toBe("2026-12-27");
    expect(tomorrow.isFutureDate).toBe(true);

    const noDate = parseRelativeDate("Gasté 500 en gasolina", today);
    expect(noDate.date).toBe(today);
    expect(noDate.explicit).toBe(false);
  });

  it("resuelve 'el 30 de diciembre', 'el 6 de enero' con cambio de año, 'el lunes' y pasado en enero → año anterior", () => {
    // Desde 26-Dic-2026 en contexto futuro: 30 de diciembre -> 2026-12-30; 6 de enero -> 2027-01-06
    expect(
      parseRelativeDate("Me depositan el 30 de diciembre", today, { isFutureContext: true }).date
    ).toBe("2026-12-30");
    expect(
      parseRelativeDate("Me pagan el 6 de enero", today, { isFutureContext: true }).date
    ).toBe("2027-01-06");

    // "el lunes" desde sábado 2026-12-26 (contexto pasado) -> lunes 2026-12-21
    expect(parseRelativeDate("Gasté 400 el lunes", today, { isPastContext: true }).date).toBe(
      "2026-12-21"
    );

    // Dicho en enero ("2027-01-05") en pasado: "gasté el 30 de diciembre" -> 2026-12-30 (año anterior)
    expect(
      parseRelativeDate("Gasté 500 el 30 de diciembre", "2027-01-05", { isPastContext: true }).date
    ).toBe("2026-12-30");

    // "próximo lunes" y "el día 15"
    expect(parseRelativeDate("Pago el próximo lunes", today, { isFutureContext: true }).date).toBe(
      "2026-12-28"
    );
    expect(parseRelativeDate("Gasté 500 el día 15", today, { isPastContext: true }).date).toBe(
      "2026-12-15"
    );
    expect(parseRelativeDate("Pago el 10", today, { isFutureContext: true }).date).toBe(
      "2027-01-10"
    );
    // Neutral context chooses closest year
    expect(parseRelativeDate("el 6 de enero", today).date).toBe("2027-01-06");
  });
});
