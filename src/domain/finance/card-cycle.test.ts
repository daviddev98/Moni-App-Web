import { describe, expect, it } from "vitest";
import {
  computeCardCycleDates,
  getNextOccurrenceOfDay,
  getPaymentDueDateForStatement,
} from "./card-cycle";

describe("card-cycle", () => {
  it("calcula próxima ocurrencia en el mismo mes, mismo día (= hoy) y mes siguiente", () => {
    expect(getNextOccurrenceOfDay(20, "2026-12-10")).toBe("2026-12-20");
    expect(getNextOccurrenceOfDay(10, "2026-12-10")).toBe("2026-12-10");
    expect(getNextOccurrenceOfDay(5, "2026-12-10")).toBe("2027-01-05");
  });

  it("ajusta meses cortos y años bisiestos (31 en abril → 30; feb no bisiesto → 28; feb bisiesto → 29)", () => {
    expect(getNextOccurrenceOfDay(31, "2026-04-01")).toBe("2026-04-30");
    expect(getNextOccurrenceOfDay(31, "2026-02-01")).toBe("2026-02-28");
    expect(getNextOccurrenceOfDay(29, "2026-02-01")).toBe("2026-02-28");
    expect(getNextOccurrenceOfDay(30, "2024-02-01")).toBe("2024-02-29");
    expect(getNextOccurrenceOfDay(31, "2024-02-01")).toBe("2024-02-29");
  });

  it("maneja cruce de diciembre a enero del año siguiente", () => {
    expect(getNextOccurrenceOfDay(5, "2026-12-26")).toBe("2027-01-05");
    expect(getNextOccurrenceOfDay(31, "2026-12-31")).toBe("2026-12-31");
  });

  it("calcula próxima fecha de pago asociada a un corte (mismo mes vs mes siguiente y cruce de año)", () => {
    // Pago > corte -> mismo mes
    expect(getPaymentDueDateForStatement("2026-12-05", 5, 20)).toBe("2026-12-20");
    // Pago <= corte -> mes siguiente
    expect(getPaymentDueDateForStatement("2026-11-25", 25, 10)).toBe("2026-12-10");
    expect(getPaymentDueDateForStatement("2026-11-15", 15, 15)).toBe("2026-12-15");
    // Corte de diciembre con pago menor -> enero del año siguiente
    expect(getPaymentDueDateForStatement("2026-12-25", 25, 10)).toBe("2027-01-10");
    // Mes corto en pago siguiente
    expect(getPaymentDueDateForStatement("2026-01-31", 31, 30)).toBe("2026-02-28");
  });

  it("retorna fechas vacías cuando la tarjeta no tiene día de corte o de pago", () => {
    const empty = computeCardCycleDates(null, null, "2026-12-26");
    expect(empty.nextStatementDate).toBeNull();
    expect(empty.nextPaymentDueDate).toBeNull();
    expect(empty.paymentDueDateForNextStatement).toBeNull();

    const onlyDue = computeCardCycleDates(null, 15, "2026-12-10");
    expect(onlyDue.nextStatementDate).toBeNull();
    expect(onlyDue.nextPaymentDueDate).toBe("2026-12-15");
    expect(onlyDue.paymentDueDateForNextStatement).toBeNull();
  });
});
