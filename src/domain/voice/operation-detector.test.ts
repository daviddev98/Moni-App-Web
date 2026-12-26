import { describe, expect, it } from "vitest";
import { detectOperation } from "./operation-detector";

describe("operation-detector", () => {
  it("detecta GASTO, INGRESO, PAGO_TARJETA y TRANSFERENCIA", () => {
    expect(detectOperation("Gasté 500 lempiras en gasolina").operationType).toBe("GASTO");
    expect(detectOperation("Compré almuerzo por 200").operationType).toBe("GASTO");
    expect(detectOperation("Recibí 10,500 de salario").operationType).toBe("INGRESO");
    expect(detectOperation("Me pagaron 15,000 en BAC").operationType).toBe("INGRESO");
    expect(detectOperation("Cobré 5,000 a un cliente").operationType).toBe("INGRESO");

    expect(
      detectOperation("Transferí 3,000 lempiras de Banpaís a la tarjeta BAC1", {
        mentionsCardAsDestination: true,
      }).operationType
    ).toBe("PAGO_TARJETA");

    expect(detectOperation("Pagué la tarjeta BAC1 con 2,000").operationType).toBe("PAGO_TARJETA");
    expect(detectOperation("Pagué 25 dólares en Spotify con BAC2").operationType).toBe("GASTO");

    expect(
      detectOperation("Transferí 1,000 de Banpaís a BAC", {
        mentionsCardAsDestination: false,
      }).operationType
    ).toBe("TRANSFERENCIA");
  });

  it("marca ambigüedad en 'pagué' sin concepto claro y detecta frases futuras para proyectado", () => {
    const amb = detectOperation("Pagué 2,000");
    expect(amb.ambiguous).toBe(true);
    expect(amb.candidates).toEqual(["GASTO", "PAGO_TARJETA"]);

    const fut = detectOperation("Me pagan cuarenta y ocho mil el 6 de enero");
    expect(fut.operationType).toBe("INGRESO");
    expect(fut.isFutureContext).toBe(true);

    const fut2 = detectOperation("Voy a pagar 1,500 de luz el 30 de diciembre");
    expect(fut2.operationType).toBe("GASTO");
    expect(fut2.isFutureContext).toBe(true);

    const futCard = detectOperation("Voy a pagar la tarjeta BAC1 el 5 de enero");
    expect(futCard.operationType).toBe("PAGO_TARJETA");
    expect(futCard.isFutureContext).toBe(true);

    const payCardDirect = detectOperation("Pagué la BAC1");
    expect(payCardDirect.operationType).toBe("PAGO_TARJETA");

    const none = detectOperation("hola buenas tardes");
    expect(none.operationType).toBeNull();
  });
});
