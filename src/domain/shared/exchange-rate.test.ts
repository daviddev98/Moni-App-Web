import { describe, expect, it } from "vitest";
import {
  convertHnlToUsdCents,
  convertMoney,
  convertUsdToHnlCents,
  createExchangeRateRecord,
  formatExchangeRate,
  getEffectiveExchangeRate,
  parseExchangeRateToScaled,
  type ExchangeRateRecord,
} from "./exchange-rate";
import { money } from "./money";

describe("exchange-rate", () => {
  it("escala 24.7500 a 247500 y formatea correctamente", () => {
    const parsed = parseExchangeRateToScaled("24.7500");
    expect(parsed.ok && parsed.value).toBe(247500);
    expect(formatExchangeRate(247500)).toBe("24.7500");
    expect(formatExchangeRate(247550, 2)).toBe("24.76");

    const parsedShort = parseExchangeRateToScaled("25.5");
    expect(parsedShort.ok && parsedShort.value).toBe(255000);

    expect(parseExchangeRateToScaled("0").ok).toBe(false);
    expect(parseExchangeRateToScaled("-24.75").ok).toBe(false);
    expect(parseExchangeRateToScaled("24.12345").ok).toBe(false);
  });

  it("convierte $18.00 a L 445.50 y $37.42 con redondeo half-up a tasa 24.7500", () => {
    const r1 = convertUsdToHnlCents(1800, 247500);
    expect(r1.ok && r1.value).toBe(44550);

    // 3742 * 247500 = 926,145,000 / 10,000 = 92614.5 -> half-up = 92615 (L 926.15)
    const r2 = convertUsdToHnlCents(3742, 247500);
    expect(r2.ok && r2.value).toBe(92615);

    const rZero = convertUsdToHnlCents(0, 247500);
    expect(rZero.ok && rZero.value).toBe(0);
  });

  it("realiza conversión inversa HNL → USD con redondeo half-up", () => {
    const inv = convertHnlToUsdCents(44550, 247500);
    expect(inv.ok && inv.value).toBe(1800);

    const inv2 = convertHnlToUsdCents(10000, 250000); // L 100.00 / 25 = $ 4.00
    expect(inv2.ok && inv2.value).toBe(400);
  });

  it("selecciona la tasa vigente según la fecha y falla si no hay tasa disponible", () => {
    const rates: ExchangeRateRecord[] = [
      { id: "r1", rateScaled: 247500, effectiveDate: "2026-10-01", source: "MANUAL" },
      { id: "r2", rateScaled: 251000, effectiveDate: "2026-11-15", source: "MANUAL" },
      { id: "r3", rateScaled: 254500, effectiveDate: "2026-12-20", source: "MANUAL" },
    ];

    const oct = getEffectiveExchangeRate(rates, "2026-10-15");
    expect(oct.ok && oct.value.rateScaled).toBe(247500);

    const exact = getEffectiveExchangeRate(rates, "2026-11-15");
    expect(exact.ok && exact.value.rateScaled).toBe(251000);

    const dec = getEffectiveExchangeRate(rates, "2026-12-26");
    expect(dec.ok && dec.value.rateScaled).toBe(254500);

    const beforeAll = getEffectiveExchangeRate(rates, "2026-09-30");
    expect(beforeAll.ok).toBe(false);
    if (!beforeAll.ok) {
      expect(beforeAll.error[0]?.code).toBe("EXCHANGE_RATE_REQUIRED");
      expect(beforeAll.error[0]?.message).toContain("requiere tasa");
    }
  });

  it("convertMoney retorna error si falta tasa en monedas distintas y pasa sin tasa si es igual", () => {
    const same = convertMoney(money(5000, "HNL"), "HNL");
    expect(same.ok && same.value.amountCents).toBe(5000);

    const missing = convertMoney(money(2500, "USD"), "HNL");
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error[0]?.code).toBe("EXCHANGE_RATE_REQUIRED");

    const okConv = convertMoney(money(1800, "USD"), "HNL", 247500);
    expect(okConv.ok && okConv.value).toEqual({ amountCents: 44550, currency: "HNL" });

    const rec = createExchangeRateRecord({
      id: "x",
      rateScaled: 250000,
      effectiveDate: "2026-12-01",
    });
    expect(rec.ok).toBe(true);

    const badRec = createExchangeRateRecord({
      id: "x2",
      rateScaled: 0,
      effectiveDate: "invalid",
    });
    expect(badRec.ok).toBe(false);

    // HNL -> USD via convertMoney & edge cases
    const hnlToUsd = convertMoney(money(25000, "HNL"), "USD", 250000);
    expect(hnlToUsd.ok && hnlToUsd.value).toEqual({ amountCents: 1000, currency: "USD" });

    expect(convertHnlToUsdCents(0, 250000)).toEqual({ ok: true, value: 0 });
    expect(convertHnlToUsdCents(1.5, 250000).ok).toBe(false);
    expect(convertUsdToHnlCents(1.5, 250000).ok).toBe(false);
    expect(convertUsdToHnlCents(100, 0).ok).toBe(false);

    // Desempate por createdAt en la misma fecha
    const sameDayRates: ExchangeRateRecord[] = [
      { id: "a", rateScaled: 249000, effectiveDate: "2026-12-10", source: "MANUAL", createdAt: "2026-12-10T08:00:00Z" },
      { id: "b", rateScaled: 251500, effectiveDate: "2026-12-10", source: "MANUAL", createdAt: "2026-12-10T15:00:00Z" },
    ];
    const picked = getEffectiveExchangeRate(sameDayRates, "2026-12-10");
    expect(picked.ok && picked.value.id).toBe("b");
    expect(getEffectiveExchangeRate(sameDayRates, "invalid").ok).toBe(false);
  });
});
