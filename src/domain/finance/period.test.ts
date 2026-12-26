import { describe, expect, it } from "vitest";
import {
  createCustomRangePeriod,
  createMonthPeriod,
  createShortcutPeriod,
  nextMonthPeriod,
  previousMonthPeriod,
} from "./period";

describe("period", () => {
  it("maneja vista mensual, febrero bisiesto y navegación mes anterior/siguiente con cambio de año", () => {
    const febLeap = createMonthPeriod(2024, 2);
    expect(febLeap.ok).toBe(true);
    if (febLeap.ok) {
      expect(febLeap.value.from).toBe("2024-02-01");
      expect(febLeap.value.to).toBe("2024-02-29");
      expect(febLeap.value.totalDays).toBe(29);
      expect(febLeap.value.granularity).toBe("DAY");
    }

    const dec2026 = createMonthPeriod(2026, 12);
    expect(dec2026.ok).toBe(true);
    if (dec2026.ok) {
      const next = nextMonthPeriod({ year: 2026, month: 12 });
      expect(next.year).toBe(2027);
      expect(next.month).toBe(1);
      expect(next.from).toBe("2027-01-01");

      const prev = previousMonthPeriod({ year: 2027, month: 1 });
      expect(prev.year).toBe(2026);
      expect(prev.month).toBe(12);
    }
  });

  it("valida rango personalizado (desde <= hasta) y granularidad día vs mes", () => {
    const invalid = createCustomRangePeriod("2026-12-20", "2026-12-10");
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error[0]?.code).toBe("INVALID_DATE_RANGE");

    const shortRange = createCustomRangePeriod("2026-12-01", "2026-12-31");
    expect(shortRange.ok && shortRange.value.granularity).toBe("DAY");

    const longRange = createCustomRangePeriod("2026-01-01", "2026-12-31");
    expect(longRange.ok && longRange.value.granularity).toBe("MONTH");

    const tooLong = createCustomRangePeriod("2020-01-01", "2026-12-31");
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error[0]?.code).toBe("DATE_RANGE_TOO_LARGE");
  });

  it("calcula todos los atajos: últimos 7 días, este mes, mes pasado, trimestre actual, este año", () => {
    const today = "2026-12-26";
    const last7 = createShortcutPeriod("LAST_7_DAYS", today);
    expect(last7.ok && { from: last7.value.from, to: last7.value.to }).toEqual({
      from: "2026-12-20",
      to: "2026-12-26",
    });

    const thisMonth = createShortcutPeriod("THIS_MONTH", today);
    expect(thisMonth.ok && { from: thisMonth.value.from, to: thisMonth.value.to }).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });

    const lastMonth = createShortcutPeriod("LAST_MONTH", today);
    expect(lastMonth.ok && { from: lastMonth.value.from, to: lastMonth.value.to }).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });

    const quarter = createShortcutPeriod("THIS_QUARTER", today);
    expect(quarter.ok && { from: quarter.value.from, to: quarter.value.to }).toEqual({
      from: "2026-10-01",
      to: "2026-12-31",
    });

    const year = createShortcutPeriod("THIS_YEAR", today);
    expect(year.ok && { from: year.value.from, to: year.value.to }).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });

    expect(createMonthPeriod(1800, 1).ok).toBe(false);
    expect(createMonthPeriod(2026, 13).ok).toBe(false);
    expect(createCustomRangePeriod("bad", "bad2").ok).toBe(false);

    const fromDate = createShortcutPeriod("THIS_MONTH", "bad");
    expect(fromDate.ok).toBe(false);
  });
});
