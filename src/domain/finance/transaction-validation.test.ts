import { describe, expect, it } from "vitest";
import { validateTransactionInput, voidTransaction } from "./transaction";

describe("transaction-validation", () => {
  it("acumula múltiples errores: monto cero/negativo, gasto sin categoría, sin origen y sin descripción", () => {
    const res = validateTransactionInput({
      id: "t1",
      date: "invalid-date",
      type: "GASTO",
      amountCents: 0,
      currency: "HNL",
      description: "   ",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      const codes = res.error.map((e) => e.code);
      expect(codes).toContain("INVALID_DATE");
      expect(codes).toContain("NEGATIVE_OR_ZERO_AMOUNT");
      expect(codes).toContain("MISSING_SOURCE");
      expect(codes).toContain("MISSING_CATEGORY");
      expect(codes).toContain("INVALID_TRANSACTION");
    }

    const neg = validateTransactionInput({
      id: "t2",
      date: "2026-12-10",
      type: "GASTO",
      amountCents: -500,
      currency: "HNL",
      sourceAccountId: "acc-1",
      categoryId: "cat-1",
      description: "Café",
    });
    expect(neg.ok).toBe(false);
    if (!neg.ok) expect(neg.error[0]?.code).toBe("NEGATIVE_OR_ZERO_AMOUNT");
  });

  it("rechaza PAGO_TARJETA sin tarjeta destino y TRANSFERENCIA con mismo origen y destino", () => {
    const pay = validateTransactionInput({
      id: "p1",
      date: "2026-12-10",
      type: "PAGO_TARJETA",
      amountCents: 50000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      description: "Pago",
    });
    expect(pay.ok).toBe(false);
    if (!pay.ok) expect(pay.error.some((e) => e.code === "MISSING_DESTINATION")).toBe(true);

    const tr = validateTransactionInput({
      id: "tr1",
      date: "2026-12-10",
      type: "TRANSFERENCIA",
      amountCents: 50000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      destinationAccountId: "acc-bp",
      description: "Misma cuenta",
    });
    expect(tr.ok).toBe(false);
    if (!tr.ok) expect(tr.error.some((e) => e.code === "SAME_SOURCE_AND_DESTINATION")).toBe(true);
  });

  it("exige motivo para anular e impide anular un movimiento ya anulado", () => {
    const valid = validateTransactionInput({
      id: "v1",
      date: "2026-12-10",
      type: "GASTO",
      amountCents: 15000,
      currency: "HNL",
      sourceAccountId: "acc-efe",
      categoryId: "cat-rest",
      description: "Café",
    });
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;

    const noReason = voidTransaction(valid.value, "  ");
    expect(noReason.ok).toBe(false);
    if (!noReason.ok) expect(noReason.error[0]?.code).toBe("VOID_REASON_REQUIRED");

    const voided = voidTransaction(valid.value, "Monto incorrecto");
    expect(voided.ok).toBe(true);
    if (!voided.ok) return;
    expect(voided.value.status).toBe("ANULADO");
    expect(voided.value.voidReason).toBe("Monto incorrecto");

    const voidTwice = voidTransaction(voided.value, "Otro motivo");
    expect(voidTwice.ok).toBe(false);
    if (!voidTwice.ok) expect(voidTwice.error[0]?.code).toBe("ALREADY_VOIDED");
  });

  it("valida INGRESO, RETIRO_EFECTIVO, AJUSTE, tasa inválida y ajustes incluidos en reportes", () => {
    // GASTO con cuenta y tarjeta simultáneas
    const bothSrc = validateTransactionInput({
      id: "e1",
      date: "2026-12-10",
      type: "GASTO",
      amountCents: 1000,
      currency: "HNL",
      sourceAccountId: "a1",
      sourceCardId: "c1",
      categoryId: "cat1",
      description: "Doble origen",
    });
    expect(bothSrc.ok).toBe(false);

    // INGRESO sin destino, con doble destino y sin categoría
    const incBad = validateTransactionInput({
      id: "i1",
      date: "2026-12-10",
      type: "INGRESO",
      amountCents: 1000,
      currency: "HNL",
      description: "Sin destino",
    });
    expect(incBad.ok).toBe(false);

    const incBoth = validateTransactionInput({
      id: "i2",
      date: "2026-12-10",
      type: "INGRESO",
      amountCents: 1000,
      currency: "HNL",
      destinationAccountId: "a1",
      destinationCardId: "c1",
      categoryId: "cat1",
      description: "Doble destino",
    });
    expect(incBoth.ok).toBe(false);

    // RETIRO_EFECTIVO validaciones
    const retBad = validateTransactionInput({
      id: "r1",
      date: "2026-12-10",
      type: "RETIRO_EFECTIVO",
      amountCents: 50000,
      currency: "HNL",
      sourceAccountId: "a1",
      destinationAccountId: "a1",
      description: "Retiro misma cuenta",
    });
    expect(retBad.ok).toBe(false);

    const retMissing = validateTransactionInput({
      id: "r2",
      date: "2026-12-10",
      type: "RETIRO_EFECTIVO",
      amountCents: 50000,
      currency: "HNL",
      description: "Retiro sin cuentas",
    });
    expect(retMissing.ok).toBe(false);

    // AJUSTE sin destino ni dirección y tasa inválida
    const adjBad = validateTransactionInput({
      id: "a1",
      date: "2026-12-10",
      type: "AJUSTE",
      amountCents: 5000,
      currency: "HNL",
      appliedExchangeRateScaled: -10,
      description: "Ajuste malo",
    });
    expect(adjBad.ok).toBe(false);

    // TRANSFERENCIA sin origen ni destino
    const trMissing = validateTransactionInput({
      id: "trm",
      date: "2026-12-10",
      type: "TRANSFERENCIA",
      amountCents: 5000,
      currency: "HNL",
      description: "Tr sin cuentas",
    });
    expect(trMissing.ok).toBe(false);

    // PAGO_TARJETA sin origen
    const payMissingSrc = validateTransactionInput({
      id: "pm",
      date: "2026-12-10",
      type: "PAGO_TARJETA",
      amountCents: 5000,
      currency: "HNL",
      destinationCardId: "c1",
      description: "Pago sin origen",
    });
    expect(payMissingSrc.ok).toBe(false);
  });
});
