import { describe, expect, it } from "vitest";
import { FixedClock } from "@/application/ports/clock";
import { verificarBitacora } from "@/application/use-cases/audit-use-cases";
import { obtenerDashboard } from "@/application/use-cases/dashboard-use-cases";
import { createSeededInMemoryMoniDeps } from "./in-memory-repositories";

describe("createSeededInMemoryMoniDeps (modo demo Vercel)", () => {
  it("siembra los datos demo de Honduras, genera el dashboard sin SQLite y mantiene la bitácora íntegra", async () => {
    const deps = createSeededInMemoryMoniDeps({ clock: new FixedClock("2026-12-26") });

    const [accounts, cards, categories, transactions, planned, auditCheck, dash] =
      await Promise.all([
        deps.accounts.list(),
        deps.cards.list(),
        deps.categories.list(),
        deps.transactions.list(),
        deps.planned.list(),
        verificarBitacora(deps),
        obtenerDashboard(deps),
      ]);

    expect(accounts).toHaveLength(5);
    expect(cards).toHaveLength(5);
    expect(categories).toHaveLength(16);
    expect(transactions).toHaveLength(32);
    expect(planned).toHaveLength(6);
    expect(auditCheck.valid).toBe(true);
    expect(auditCheck.checkedCount).toBe(5);
    expect(dash.ok).toBe(true);
  });
});
