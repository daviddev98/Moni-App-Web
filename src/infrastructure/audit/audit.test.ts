import { describe, expect, it } from "vitest";
import { crearCuenta } from "@/application/use-cases/account-use-cases";
import { verificarBitacora } from "@/application/use-cases/audit-use-cases";
import { crearCategoria } from "@/application/use-cases/settings-use-cases";
import { confirmarMovimientoDesdeVoz } from "@/application/use-cases/voice-use-cases";
import { createInMemoryMoniDeps } from "@/infrastructure/db/in-memory-repositories";
import { verifyAuditChain } from "./audit-chain";

describe("audit (bitácora inmutable con hash encadenado)", () => {
  it("genera una cadena válida, registra el texto dictado por voz y detecta alteración o eliminación de entradas", async () => {
    const deps = createInMemoryMoniDeps({ today: "2026-12-26" });

    const acc = await crearCuenta(deps, {
      name: "Efectivo",
      type: "EFECTIVO",
      currency: "HNL",
      initialBalanceCents: 100000,
      initialBalanceDate: "2026-12-01",
    });
    const cat = await crearCategoria(deps, {
      name: "Restaurantes",
      kind: "GASTO",
      keywords: ["café"],
    });
    expect(acc.ok && cat.ok).toBe(true);
    if (!acc.ok || !cat.ok) return;

    await confirmarMovimientoDesdeVoz(deps, {
      saveAsPlanned: false,
      operationType: "GASTO",
      amountCents: 15000,
      currency: "HNL",
      sourceAccountId: acc.value.id,
      categoryId: cat.value.id,
      date: "2026-12-26",
      description: "Café",
      originalTranscript: "Gasté 150 en café en efectivo",
      parserUsed: "DETERMINISTIC",
      confidence: 0.92,
    });

    // 1. Cadena intacta
    const okCheck = await verificarBitacora(deps);
    expect(okCheck.valid).toBe(true);
    expect(okCheck.checkedCount).toBe(3);

    // Verificar que el texto dictado quedó en la bitácora
    const entries = await deps.audit.listAllOrdered();
    expect(entries[2]?.type).toBe("TRANSACTION_VOICE_CREATED");
    expect(entries[2]?.payload.originalTranscript).toBe("Gasté 150 en café en efectivo");

    // 2. Alterar payload de una entrada intermedia (#2)
    const tampered = entries.map((e) =>
      e.sequence === 2 ? { ...e, payload: { ...e.payload, name: "Hacked" } } : e
    );
    const tamperedCheck = verifyAuditChain(tampered);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.brokenAtSequence).toBe(2);

    // 3. Eliminar entrada intermedia (#2)
    const deleted = entries.filter((e) => e.sequence !== 2);
    const deletedCheck = verifyAuditChain(deleted);
    expect(deletedCheck.valid).toBe(false);
    expect(deletedCheck.brokenAtSequence).toBe(2);
  });
});
