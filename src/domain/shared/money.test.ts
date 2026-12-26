import { describe, expect, it } from "vitest";
import {
  addMoney,
  centsToEditableDecimal,
  compareMoney,
  createMoney,
  createPositiveMoney,
  decimalStringToCents,
  formatMoney,
  money,
  negateMoney,
  parseMoneyInput,
  parsePositiveMoneyInput,
  roundHalfUpBigInt,
  subtractMoney,
  sumMoney,
  zeroMoney,
} from "./money";

describe("money", () => {
  it("realiza sumas y restas exactas en centavos (0.1 + 0.2 === 0.3)", () => {
    const tenCents = decimalStringToCents("0.1");
    const twentyCents = decimalStringToCents("0.2");
    expect(tenCents.ok && tenCents.value).toBe(10);
    expect(twentyCents.ok && twentyCents.value).toBe(20);

    const a = money(10, "HNL");
    const b = money(20, "HNL");
    const sum = addMoney(a, b);
    expect(sum.ok).toBe(true);
    if (sum.ok) {
      expect(sum.value.amountCents).toBe(30);
      expect(formatMoney(sum.value)).toBe("L 0.30");
    }

    const diff = subtractMoney(money(10000, "HNL"), money(3550, "HNL"));
    expect(diff.ok).toBe(true);
    if (diff.ok) {
      expect(diff.value.amountCents).toBe(6450);
    }
  });

  it("impide sumar, restar o comparar montos de monedas distintas sin conversión", () => {
    const hnl = money(50000, "HNL");
    const usd = money(2500, "USD");

    const addRes = addMoney(hnl, usd);
    expect(addRes.ok).toBe(false);
    if (!addRes.ok) expect(addRes.error[0]?.code).toBe("CURRENCY_MISMATCH");

    const subRes = subtractMoney(hnl, usd);
    expect(subRes.ok).toBe(false);

    const cmpRes = compareMoney(hnl, usd);
    expect(cmpRes.ok).toBe(false);

    const sumRes = sumMoney([hnl, usd], "HNL");
    expect(sumRes.ok).toBe(false);
  });

  it("formatea en estilo hondureño L 1,234.50 y $ 25.00", () => {
    expect(formatMoney(money(123450, "HNL"))).toBe("L 1,234.50");
    expect(formatMoney(money(2500, "USD"))).toBe("$ 25.00");
    expect(formatMoney(money(-123450, "HNL"))).toBe("-L 1,234.50");
    expect(formatMoney(money(50000, "HNL"), { showSign: true })).toBe("+L 500.00");
    expect(formatMoney(zeroMoney("USD"))).toBe("$ 0.00");
    expect(centsToEditableDecimal(123450)).toBe("1234.50");
  });

  it("parsea correctamente entradas de texto con comas y símbolos", () => {
    const r1 = parseMoneyInput("1,234.56", "HNL");
    expect(r1.ok && r1.value).toEqual({ amountCents: 123456, currency: "HNL" });

    const r2 = parseMoneyInput("L 1234.56");
    expect(r2.ok && r2.value).toEqual({ amountCents: 123456, currency: "HNL" });

    const r3 = parseMoneyInput("$25");
    expect(r3.ok && r3.value).toEqual({ amountCents: 2500, currency: "USD" });

    const r4 = parseMoneyInput("$ 1,050.75");
    expect(r4.ok && r4.value).toEqual({ amountCents: 105075, currency: "USD" });

    const r5 = parseMoneyInput("500 HNL");
    expect(r5.ok && r5.value).toEqual({ amountCents: 50000, currency: "HNL" });
  });

  it("rechaza montos negativos o cero para movimientos y valores no enteros", () => {
    const neg = parsePositiveMoneyInput("-50", "HNL");
    expect(neg.ok).toBe(false);
    if (!neg.ok) expect(neg.error[0]?.code).toBe("NEGATIVE_OR_ZERO_AMOUNT");

    const zero = createPositiveMoney(0, "HNL");
    expect(zero.ok).toBe(false);

    const floatVal = createMoney(10.5, "HNL");
    expect(floatVal.ok).toBe(false);

    const badDecimal = decimalStringToCents("10.123");
    expect(badDecimal.ok).toBe(false);

    const badCommas = decimalStringToCents("1,23.45");
    expect(badCommas.ok).toBe(false);
  });

  it("soporta sumMoney, negateMoney, compareMoney y roundHalfUpBigInt", () => {
    const sum = sumMoney([money(100, "HNL"), money(250, "HNL"), money(-50, "HNL")], "HNL");
    expect(sum.ok && sum.value.amountCents).toBe(300);

    expect(negateMoney(money(500, "HNL")).amountCents).toBe(-500);
    expect(negateMoney(zeroMoney("HNL")).amountCents).toBe(0);

    expect(compareMoney(money(100, "HNL"), money(200, "HNL"))).toEqual({ ok: true, value: -1 });
    expect(compareMoney(money(200, "HNL"), money(200, "HNL"))).toEqual({ ok: true, value: 0 });
    expect(compareMoney(money(300, "HNL"), money(200, "HNL"))).toEqual({ ok: true, value: 1 });

    expect(roundHalfUpBigInt(5n, 2n)).toBe(3n);
    expect(roundHalfUpBigInt(4n, 2n)).toBe(2n);
    expect(roundHalfUpBigInt(-5n, 2n)).toBe(-3n);

    // Edge branches: empty, positive prefix, suffixes, invalid currency
    expect(decimalStringToCents("  ").ok).toBe(false);
    expect(decimalStringToCents("+12.34")).toEqual({ ok: true, value: 1234 });
    expect(decimalStringToCents("abc").ok).toBe(false);
    expect(parseMoneyInput("  ").ok).toBe(false);
    expect(parseMoneyInput("-L 50.00")).toEqual({ ok: true, value: { amountCents: -5000, currency: "HNL" } });
    expect(parseMoneyInput("25 USD")).toEqual({ ok: true, value: { amountCents: 2500, currency: "USD" } });
    expect(parsePositiveMoneyInput("L 100.00")).toEqual({
      ok: true,
      value: { amountCents: 10000, currency: "HNL" },
    });
    expect(createMoney(100, "EUR" as "HNL").ok).toBe(false);
    expect(() => money(1.5, "HNL")).toThrow();
    expect(() => roundHalfUpBigInt(5n, 0n)).toThrow();
  });
});
