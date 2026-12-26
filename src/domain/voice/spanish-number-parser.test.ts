import { describe, expect, it } from "vitest";
import { parseSpanishAmount } from "./spanish-number-parser";

describe("spanish-number-parser", () => {
  it("parsea números en palabras en español a centavos", () => {
    expect(parseSpanishAmount("Gasté quinientos lempiras").amountCents).toBe(50000);
    expect(parseSpanishAmount("mil doscientos cincuenta lempiras").amountCents).toBe(125000);
    expect(parseSpanishAmount("dos mil lempiras").amountCents).toBe(200000);
    expect(parseSpanishAmount("un mil lempiras").amountCents).toBe(100000);
    expect(parseSpanishAmount("cien lempiras").amountCents).toBe(10000);
    expect(parseSpanishAmount("ciento veinte lempiras").amountCents).toBe(12000);
    expect(parseSpanishAmount("veintiuno dólares").amountCents).toBe(2100);
    expect(parseSpanishAmount("treinta y cinco dólares").amountCents).toBe(3500);
    expect(parseSpanishAmount("cuarenta y ocho mil lempiras").amountCents).toBe(4800000);
    expect(parseSpanishAmount("medio millón de lempiras").amountCents).toBe(50000000);
    expect(parseSpanishAmount("un millón").amountCents).toBe(100000000);
  });

  it("parsea dígitos con decimales, comas y decimales hablados", () => {
    expect(parseSpanishAmount("500.50").amountCents).toBe(50050);
    expect(parseSpanishAmount("1,250").amountCents).toBe(125000);
    expect(parseSpanishAmount("quinientos con cincuenta").amountCents).toBe(50050);
    expect(parseSpanishAmount("veinte con noventa y nueve").amountCents).toBe(2099);
    expect(parseSpanishAmount("veinte dólares con noventa y nueve centavos").amountCents).toBe(2099);
    expect(parseSpanishAmount("$25").amountCents).toBe(2500);
    expect(parseSpanishAmount("L 10,500").amountCents).toBe(1050000);
  });

  it("soporta coloquial 'lucas' con confianza menor y evita confundir centavos ambiguos", () => {
    const lucas = parseSpanishAmount("Gasté cinco lucas en el súper");
    expect(lucas.amountCents).toBe(500000);
    expect(lucas.confidence).toBeLessThan(0.8);

    const weirdCents = parseSpanishAmount("quinientos cincuenta centavos");
    expect(weirdCents.amountCents).toBeNull();
    expect(weirdCents.warning).toBeDefined();

    expect(parseSpanishAmount("50 centavos").amountCents).toBe(50);
    expect(parseSpanishAmount("550 centavos").amountCents).toBeNull();
    expect(parseSpanishAmount("cincuenta centavos").amountCents).toBe(50);
    expect(parseSpanishAmount("100 lempiras con 50 centavos").amountCents).toBe(10050);
    expect(parseSpanishAmount("una luca").amountCents).toBe(100000);
    expect(parseSpanishAmount("3 lucas").amountCents).toBe(300000);
    expect(parseSpanishAmount("   ").amountCents).toBeNull();
  });

  it("no toma el número de la fecha ni el de la tarjeta como monto y devuelve faltante si no hay monto", () => {
    expect(parseSpanishAmount("Me pagan cuarenta y ocho mil el 6 de enero").amountCents).toBe(
      4800000
    );
    expect(parseSpanishAmount("Gasté 500 lempiras el 30 de diciembre con BAC1").amountCents).toBe(
      50000
    );
    expect(parseSpanishAmount("Gasté el 30 de diciembre con la tarjeta BAC1").amountCents).toBeNull();
    expect(parseSpanishAmount("Hola mundo sin números").amountCents).toBeNull();
  });
});
