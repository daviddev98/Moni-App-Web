import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonthsClamped,
  compareDates,
  daysBetween,
  daysInMonth,
  eachDayInRange,
  eachMonthInRange,
  formatDateHN,
  formatDateInHonduras,
  formatDateShortHN,
  formatMonthYearES,
  getDayOfWeek,
  isLeapYear,
  isValidCalendarDate,
  parseCalendarDate,
  shiftMonth,
} from "./dates";

describe("dates", () => {
  it("maneja fechas calendario sin corrimiento por zona horaria en America/Tegucigalpa", () => {
    // 2026-12-27T04:30:00Z es 2026-12-26 22:30 en Tegucigalpa (UTC-6)
    const lateNightHN = new Date("2026-12-27T04:30:00.000Z");
    expect(formatDateInHonduras(lateNightHN)).toBe("2026-12-26");

    // 2026-12-27T06:00:00Z es 2026-12-27 00:00 en Tegucigalpa
    const midnightHN = new Date("2026-12-27T06:00:00.000Z");
    expect(formatDateInHonduras(midnightHN)).toBe("2026-12-27");
  });

  it("maneja cambio de mes y cambio de año (31-Dic → 1-Ene) y años bisiestos", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");

    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);

    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it("compara fechas y calcula días entre fechas con signo", () => {
    expect(compareDates("2026-12-26", "2026-12-30")).toBe(-1);
    expect(compareDates("2026-12-26", "2026-12-26")).toBe(0);
    expect(compareDates("2027-01-06", "2026-12-31")).toBe(1);

    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2026-12-26", "2027-01-06")).toBe(11);
    expect(daysBetween("2027-01-06", "2026-12-26")).toBe(-11);
  });

  it("valida fechas inválidas y soporta rangos y formatos hondureños", () => {
    expect(isValidCalendarDate("2026-02-29")).toBe(false);
    expect(isValidCalendarDate("2024-02-29")).toBe(true);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(parseCalendarDate("26/12/2026").ok).toBe(false);

    expect(formatDateHN("2026-12-30")).toBe("30/12/2026");
    expect(formatDateShortHN("2026-12-30")).toBe("30-Dic");
    expect(formatDateShortHN("2027-01-06")).toBe("06-Ene");
    expect(formatMonthYearES(2026, 12)).toBe("Diciembre 2026");

    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2024-01-31", 1)).toBe("2024-02-29");
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });

    expect(eachDayInRange("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(eachMonthInRange("2026-11-15", "2027-02-03").map((m) => m.key)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    // 2026-12-26 es sábado (6)
    expect(getDayOfWeek("2026-12-26")).toBe(6);

    expect(eachDayInRange("2026-12-31", "2026-12-01")).toEqual([]);
    expect(eachMonthInRange("2026-12-31", "2026-10-01")).toEqual([]);
    expect(formatDateHN("bad")).toBe("bad");
    expect(formatDateShortHN("bad")).toBe("bad");
  });
});
