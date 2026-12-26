import { describe, expect, it } from "vitest";
import {
  cancelPlannedMovement,
  confirmPlannedMovement,
  validatePlannedMovementInput,
} from "./projection";

describe("planned-movement", () => {
  it("maneja estados PENDIENTE, CONFIRMADO y CANCELADO, e impide confirmar dos veces", () => {
    const pmRes = validatePlannedMovementInput({
      id: "pm-1",
      expectedDate: "2026-12-30",
      type: "INGRESO",
      amountCents: 1500000,
      currency: "HNL",
      destinationAccountId: "acc-bp",
      categoryId: "cat-sal",
      description: "Quincena de diciembre",
      includeInAvailable: true,
    });
    expect(pmRes.ok).toBe(true);
    if (!pmRes.ok) return;
    expect(pmRes.value.status).toBe("PENDIENTE");

    // Confirmar con monto real distinto y fecha real distinta
    const conf = confirmPlannedMovement(pmRes.value, {
      transactionId: "tx-real-1",
      actualDate: "2026-12-29",
      actualAmountCents: 1525000,
    });
    expect(conf.ok).toBe(true);
    if (!conf.ok) return;

    expect(conf.value.updatedPlanned.status).toBe("CONFIRMADO");
    expect(conf.value.updatedPlanned.confirmedTransactionId).toBe("tx-real-1");
    expect(conf.value.createdTransaction.amountCents).toBe(1525000);
    expect(conf.value.createdTransaction.date).toBe("2026-12-29");
    expect(conf.value.createdTransaction.origin).toBe("PROYECTADO_CONFIRMADO");
    expect(conf.value.createdTransaction.plannedMovementId).toBe("pm-1");

    // Confirmar segunda vez rechazado
    const conf2 = confirmPlannedMovement(conf.value.updatedPlanned, {
      transactionId: "tx-real-2",
    });
    expect(conf2.ok).toBe(false);
    if (!conf2.ok) expect(conf2.error[0]?.code).toBe("PLANNED_ALREADY_CONFIRMED");

    // Cancelar uno ya confirmado también rechazado
    const cancelConf = cancelPlannedMovement(conf.value.updatedPlanned);
    expect(cancelConf.ok).toBe(false);
  });

  it("cancelar un proyectado impide confirmarlo después", () => {
    const pmRes = validatePlannedMovementInput({
      id: "pm-2",
      expectedDate: "2027-01-05",
      type: "GASTO",
      amountCents: 50000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      categoryId: "cat-serv",
      description: "Servicio cancelable",
    });
    expect(pmRes.ok).toBe(true);
    if (!pmRes.ok) return;

    const cancelled = cancelPlannedMovement(pmRes.value);
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    expect(cancelled.value.status).toBe("CANCELADO");

    const confCancelled = confirmPlannedMovement(cancelled.value, { transactionId: "tx-x" });
    expect(confCancelled.ok).toBe(false);
    if (!confCancelled.ok) expect(confCancelled.error[0]?.code).toBe("PLANNED_CANCELLED");

    const cancelAgain = cancelPlannedMovement(cancelled.value);
    expect(cancelAgain.ok).toBe(false);

    // Validaciones acumuladas de proyectado inválido
    const badGasto = validatePlannedMovementInput({
      id: "bad-1",
      expectedDate: "bad",
      type: "GASTO",
      amountCents: 0,
      currency: "HNL",
      description: "",
    });
    expect(badGasto.ok).toBe(false);

    const badIng = validatePlannedMovementInput({
      id: "bad-2",
      expectedDate: "2026-12-30",
      type: "INGRESO",
      amountCents: 1000,
      currency: "HNL",
      description: "Sin cat",
    });
    expect(badIng.ok).toBe(false);

    const badPay = validatePlannedMovementInput({
      id: "bad-3",
      expectedDate: "2026-12-30",
      type: "PAGO_TARJETA",
      amountCents: 1000,
      currency: "HNL",
      description: "Sin tarjeta",
    });
    expect(badPay.ok).toBe(false);

    const badTr = validatePlannedMovementInput({
      id: "bad-4",
      expectedDate: "2026-12-30",
      type: "TRANSFERENCIA",
      amountCents: 1000,
      currency: "HNL",
      sourceAccountId: "a1",
      destinationAccountId: "a1",
      description: "Misma cuenta",
    });
    expect(badTr.ok).toBe(false);

    const badTrMissing = validatePlannedMovementInput({
      id: "bad-5",
      expectedDate: "2026-12-30",
      type: "TRANSFERENCIA",
      amountCents: 1000,
      currency: "HNL",
      description: "Sin cuentas",
    });
    expect(badTrMissing.ok).toBe(false);
  });
});
