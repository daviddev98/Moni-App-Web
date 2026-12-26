import { describe, expect, it } from "vitest";
import { expandRecurrenceOccurrences } from "./recurrence";

describe("recurrence", () => {
  it("genera ocurrencias mensuales con clamping a fin de mes (31 -> 28/30) y sin duplicados", () => {
    const occs = expandRecurrenceOccurrences(
      {
        id: "rec-1",
        expectedDate: "2026-01-31",
        recurrence: "MENSUAL",
        status: "PENDIENTE",
      },
      "2026-05-31"
    );

    expect(occs.map((o) => o.occurrenceDate)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
    expect(occs[0]?.isOriginal).toBe(true);
    expect(occs[1]?.isOriginal).toBe(false);
  });

  it("genera ocurrencias quincenales dentro del horizonte y no regenera fechas ya confirmadas", () => {
    const confirmed = new Set(["2026-12-30"]);
    const occs = expandRecurrenceOccurrences(
      {
        id: "rec-q",
        expectedDate: "2026-12-15",
        recurrence: "QUINCENAL",
        status: "CONFIRMADO", // original ya confirmado -> no se regenera
      },
      "2027-01-30",
      confirmed
    );

    // 15-Dic (confirmado), 30-Dic (en confirmed), 14-Ene, 29-Ene
    expect(occs.map((o) => o.occurrenceDate)).toEqual(["2027-01-14", "2027-01-29"]);
  });
});
