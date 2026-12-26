import { describe, expect, it } from "vitest";
import type { AccountRef, CardRef } from "./account-matcher";
import type { CategoryRef } from "./category-matcher";
import { parseSpanishVoiceCommand } from "./voice-command";

const accounts: AccountRef[] = [
  { id: "acc-bac", name: "BAC", currency: "HNL", aliases: ["bac", "cuenta bac", "ahorro bac"] },
  { id: "acc-atl", name: "Atlántida", currency: "HNL", aliases: ["atl", "atlantida", "atlántida"] },
  { id: "acc-bp", name: "Banpaís", currency: "HNL", aliases: ["bp", "banpais", "banpaís", "la de banpaís"] },
  { id: "acc-efe", name: "Efectivo", currency: "HNL", aliases: ["efe", "efectivo", "cash", "en mano"] },
];

const cards: CardRef[] = [
  { id: "card-bac1", name: "BAC1", aliases: ["bac1", "bac uno", "bac 1", "la bac uno"] },
  { id: "card-bac2", name: "BAC2", aliases: ["bac2", "bac dos", "bac 2"] },
  { id: "card-fic1", name: "FIC1", aliases: ["fic1", "fic uno", "ficohsa uno"] },
  { id: "card-atl", name: "ATL", aliases: ["atl tarjeta", "tarjeta atlantida", "atlantida"] },
];

const categories: CategoryRef[] = [
  { id: "cat-comb", name: "Combustible/Transporte", kind: "GASTO", keywords: ["gasolina", "combustible", "uber"] },
  { id: "cat-rest", name: "Restaurantes", kind: "GASTO", keywords: ["café", "almuerzo", "comida", "restaurante"] },
  { id: "cat-ent", name: "Entretenimiento/Suscripciones", kind: "GASTO", keywords: ["spotify", "netflix"] },
  { id: "cat-otros", name: "Otros", kind: "GASTO", keywords: [] },
  { id: "cat-sal", name: "Salario/Quincena", kind: "INGRESO", keywords: ["salario", "quincena", "sueldo"] },
  { id: "cat-otros-ing", name: "Otros ingresos", kind: "INGRESO", keywords: [] },
];

const TODAY = "2026-12-26";

function parse(transcript: string) {
  return parseSpanishVoiceCommand({
    transcript,
    today: TODAY,
    accounts,
    cards,
    categories,
    defaultCurrency: "HNL",
  });
}

describe("voice-parser (frases completas)", () => {
  it('interpreta "Gasté 500 lempiras en gasolina con la tarjeta BAC1"', () => {
    const r = parse("Gasté 500 lempiras en gasolina con la tarjeta BAC1");
    expect(r.operationType).toBe("GASTO");
    expect(r.amountCents).toBe(50000);
    expect(r.currency).toBe("HNL");
    expect(r.currencyInferred).toBe(false);
    expect(r.sourceCardId).toBe("card-bac1");
    expect(r.categoryId).toBe("cat-comb");
    expect(r.date).toBe(TODAY);
    expect(r.confidenceLevel).toBe("ALTA");
    expect(r.missingFields).toEqual([]);
  });

  it('interpreta "Pagué 25 dólares en Spotify con BAC2"', () => {
    const r = parse("Pagué 25 dólares en Spotify con BAC2");
    expect(r.operationType).toBe("GASTO");
    expect(r.amountCents).toBe(2500);
    expect(r.currency).toBe("USD");
    expect(r.sourceCardId).toBe("card-bac2");
    expect(r.categoryId).toBe("cat-ent");
    expect(r.confidenceLevel).toBe("ALTA");
  });

  it('interpreta "Recibí 10,500 lempiras de salario en Banpaís"', () => {
    const r = parse("Recibí 10,500 lempiras de salario en Banpaís");
    expect(r.operationType).toBe("INGRESO");
    expect(r.amountCents).toBe(1050000);
    expect(r.currency).toBe("HNL");
    expect(r.destinationAccountId).toBe("acc-bp");
    expect(r.categoryId).toBe("cat-sal");
  });

  it('interpreta "Transferí 3,000 lempiras de Banpaís a la tarjeta BAC1"', () => {
    const r = parse("Transferí 3,000 lempiras de Banpaís a la tarjeta BAC1");
    expect(r.operationType).toBe("PAGO_TARJETA");
    expect(r.amountCents).toBe(300000);
    expect(r.currency).toBe("HNL");
    expect(r.sourceAccountId).toBe("acc-bp");
    expect(r.destinationCardId).toBe("card-bac1");
    expect(r.missingFields).toEqual([]);
  });

  it('interpreta "Gasté 150 en café en efectivo ayer" con moneda inferida', () => {
    const r = parse("Gasté 150 en café en efectivo ayer");
    expect(r.operationType).toBe("GASTO");
    expect(r.amountCents).toBe(15000);
    expect(r.sourceAccountId).toBe("acc-efe");
    expect(r.categoryId).toBe("cat-rest");
    expect(r.date).toBe("2026-12-25");
    expect(r.currency).toBe("HNL");
    expect(r.currencyInferred).toBe(true);
  });

  it('interpreta "Gasté quinientos lempiras en gasolina" con cuenta faltante', () => {
    const r = parse("Gasté quinientos lempiras en gasolina");
    expect(r.operationType).toBe("GASTO");
    expect(r.amountCents).toBe(50000);
    expect(r.categoryId).toBe("cat-comb");
    expect(r.sourceAccountId).toBeNull();
    expect(r.sourceCardId).toBeNull();
    expect(r.missingFields).toContain("source");
  });

  it('interpreta "Me pagan cuarenta y ocho mil el 6 de enero" como proyectado INGRESO con fecha futura', () => {
    const r = parse("Me pagan cuarenta y ocho mil el 6 de enero");
    expect(r.operationType).toBe("INGRESO");
    expect(r.amountCents).toBe(4800000);
    expect(r.date).toBe("2027-01-06");
    expect(r.isPlannedSuggestion).toBe(true);
  });

  it("maneja frase vacía o sin sentido con confianza baja y faltantes sin lanzar excepción", () => {
    const empty = parse("   ");
    expect(empty.confidenceLevel).toBe("BAJA");
    expect(empty.missingFields).toContain("amountCents");
    expect(empty.missingFields).toContain("operationType");

    const gibberish = parse("asdf zxcv qwer blabla");
    expect(gibberish.confidenceLevel).toBe("BAJA");
    expect(gibberish.amountCents).toBeNull();
    expect(gibberish.operationType).toBeNull();
    expect(gibberish.missingFields.length).toBeGreaterThanOrEqual(2);
  });

  it("interpreta transferencias, ambigüedades de cuenta/operación y advertencia de moneda cruzada", () => {
    const tr = parse("Transferí 2,000 lempiras de Banpaís a BAC");
    expect(tr.operationType).toBe("TRANSFERENCIA");
    expect(tr.sourceAccountId).toBe("acc-bp");
    expect(tr.destinationAccountId).toBe("acc-bac");
    expect(tr.amountCents).toBe(200000);

    const ambOp = parse("Pagué 500");
    expect(ambOp.ambiguities.some((a) => a.field === "operationType")).toBe(true);

    const ambAcc = parse("Gasté 300 lempiras en gasolina en atlántida");
    expect(ambAcc.ambiguities.some((a) => a.field === "source")).toBe(true);

    const crossCurr = parse("Gasté 20 dólares en café en efectivo");
    expect(crossCurr.warnings.some((w) => w.includes("difiere"))).toBe(true);
  });
});
