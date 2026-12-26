import { describe, expect, it } from "vitest";
import { createInMemoryMoniDeps } from "@/infrastructure/db/in-memory-repositories";
import { crearCuenta } from "./account-use-cases";
import { crearTarjeta } from "./card-use-cases";
import { crearCategoria } from "./settings-use-cases";
import { confirmarMovimientoDesdeVoz, interpretarDictado } from "./voice-use-cases";

describe("voice-confirmation (caso de uso)", () => {
  async function setupFixture() {
    const deps = createInMemoryMoniDeps({ today: "2026-12-26" });
    const accBp = await crearCuenta(deps, {
      name: "Banpaís",
      type: "AHORRO",
      currency: "HNL",
      initialBalanceCents: 1000000,
      initialBalanceDate: "2026-12-01",
      aliases: ["banpais", "bp"],
    });
    const cardBac1 = await crearTarjeta(deps, {
      name: "BAC1",
      bank: "BAC",
      description: "Visa",
      initialDebtHnlCents: 200000,
      initialDebtUsdCents: 0,
      initialBalanceDate: "2026-12-01",
      aliases: ["bac1", "bac uno"],
    });
    const catGas = await crearCategoria(deps, {
      name: "Combustible/Transporte",
      kind: "GASTO",
      keywords: ["gasolina"],
    });
    const catSal = await crearCategoria(deps, {
      name: "Salario/Quincena",
      kind: "INGRESO",
      keywords: ["salario", "quincena"],
    });

    if (!accBp.ok || !cardBac1.ok || !catGas.ok || !catSal.ok) {
      throw new Error("Fixture inválida");
    }

    return {
      deps,
      accBp: accBp.value,
      cardBac1: cardBac1.value,
      catGas: catGas.value,
      catSal: catSal.value,
    };
  }

  it("interpreta, corrige y confirma un gasto por voz guardando origen VOZ y texto original en transacción y bitácora", async () => {
    const { deps, cardBac1, catGas } = await setupFixture();
    const { draft } = await interpretarDictado(deps, "Gasté quinientos lempiras en gasolina");
    expect(draft.missingFields).toContain("source");

    // Intentar confirmar sin cuenta/tarjeta falla con validaciones de dominio
    const missingSource = await confirmarMovimientoDesdeVoz(deps, {
      saveAsPlanned: false,
      operationType: draft.operationType,
      amountCents: draft.amountCents,
      currency: draft.currency,
      categoryId: draft.categoryId,
      date: draft.date,
      description: draft.description,
      originalTranscript: draft.originalTranscript,
      parserUsed: draft.parserSource,
      confidence: draft.overallConfidence,
    });
    expect(missingSource.ok).toBe(false);

    // Corregir agregando tarjeta BAC1 y confirmar
    const confirmed = await confirmarMovimientoDesdeVoz(deps, {
      saveAsPlanned: false,
      operationType: draft.operationType,
      amountCents: draft.amountCents,
      currency: draft.currency,
      sourceCardId: cardBac1.id,
      categoryId: catGas.id,
      date: draft.date,
      description: "Gasolina Puma",
      originalTranscript: draft.originalTranscript,
      parserUsed: draft.parserSource,
      confidence: draft.overallConfidence,
    });

    expect(confirmed.ok).toBe(true);
    if (confirmed.ok && confirmed.value.kind === "TRANSACTION") {
      expect(confirmed.value.transaction.origin).toBe("VOZ");
      expect(confirmed.value.transaction.originalTranscript).toBe(
        "Gasté quinientos lempiras en gasolina"
      );
      expect(confirmed.value.transaction.amountCents).toBe(50000);
    }

    const auditLogs = await deps.audit.listAllOrdered();
    const voiceAudit = auditLogs.find((e) => e.type === "TRANSACTION_VOICE_CREATED");
    expect(voiceAudit?.payload.originalTranscript).toBe("Gasté quinientos lempiras en gasolina");
  });

  it("rechaza borrador incompleto (sin monto/tipo) y permite confirmar un proyectado desde voz", async () => {
    const { deps, accBp, catSal } = await setupFixture();

    const incomplete = await confirmarMovimientoDesdeVoz(deps, {
      saveAsPlanned: false,
      operationType: null,
      amountCents: null,
      currency: "HNL",
      date: "2026-12-26",
      description: "",
      originalTranscript: "bla bla",
      parserUsed: "DETERMINISTIC",
    });
    expect(incomplete.ok).toBe(false);
    if (!incomplete.ok) {
      expect(incomplete.error.map((e) => e.code)).toContain("VOICE_DRAFT_INCOMPLETE");
    }

    const { draft } = await interpretarDictado(deps, "Me pagan cuarenta y ocho mil el 6 de enero");
    expect(draft.isPlannedSuggestion).toBe(true);

    const confirmedPlanned = await confirmarMovimientoDesdeVoz(deps, {
      saveAsPlanned: true,
      operationType: draft.operationType,
      amountCents: draft.amountCents,
      currency: draft.currency,
      destinationAccountId: accBp.id,
      categoryId: catSal.id,
      date: draft.date,
      description: "Pago esperado 6 de enero",
      originalTranscript: draft.originalTranscript,
      parserUsed: draft.parserSource,
      confidence: draft.overallConfidence,
    });

    expect(confirmedPlanned.ok).toBe(true);
    if (confirmedPlanned.ok && confirmedPlanned.value.kind === "PLANNED") {
      expect(confirmedPlanned.value.planned.expectedDate).toBe("2027-01-06");
      expect(confirmedPlanned.value.planned.amountCents).toBe(4800000);
      expect(confirmedPlanned.value.planned.status).toBe("PENDIENTE");
    }
  });
});
