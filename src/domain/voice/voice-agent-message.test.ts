import { describe, expect, it } from "vitest";
import type { AccountRef, CardRef } from "./account-matcher";
import type { CategoryRef } from "./category-matcher";
import {
  buildVoiceAgentMessage,
  classifyFollowUpIntentDeterministic,
} from "./voice-agent-message";
import { parseSpanishVoiceCommand } from "./voice-command";

const accounts: AccountRef[] = [
  { id: "acc-bp", name: "Banpaís", currency: "HNL", aliases: ["bp", "banpais"] },
  { id: "acc-efe", name: "Efectivo", currency: "HNL", aliases: ["efe", "efectivo"] },
];

const cards: CardRef[] = [
  { id: "card-bac1", name: "BAC1", bank: "BAC Credomatic", aliases: ["bac1", "bac uno"] },
  { id: "card-fic1", name: "FIC1", bank: "Ficohsa", aliases: ["fic1", "ficohsa uno"] },
  { id: "card-fic2", name: "FIC2", bank: "Ficohsa", aliases: ["fic2", "ficohsa dos"] },
];

const categories: CategoryRef[] = [
  { id: "cat-comb", name: "Combustible/Transporte", kind: "GASTO", keywords: ["gasolina"] },
  { id: "cat-otros", name: "Otros", kind: "GASTO", keywords: [] },
];

const catalog = { accounts, cards, categories, today: "2026-12-26" };

describe("voice-agent-message y mejoras naturales", () => {
  it('interpreta "acabo de gastar 500 lempiras en gasolina en la tarjeta de ficosa" detectando gasto, categoría y ambigüedad Ficohsa', () => {
    const draft = parseSpanishVoiceCommand({
      transcript: "acabo de gastar 500 lempiras en gasolina en la tarjeta de ficosa",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });

    expect(draft.operationType).toBe("GASTO");
    expect(draft.amountCents).toBe(50000);
    expect(draft.categoryId).toBe("cat-comb");
    expect(draft.ambiguities.some((a) => a.field === "source")).toBe(true);

    const msg = buildVoiceAgentMessage(draft, catalog);
    expect(msg).toContain("L 500.00");
    expect(msg).toContain("FIC1");
    expect(msg).toContain("FIC2");
    expect(msg).toContain("¿Cuál prefieres usar?");
  });

  it("genera confirmación natural cuando todos los datos están completos y avisa cuando faltan datos", () => {
    const complete = parseSpanishVoiceCommand({
      transcript: "Gasté 500 lempiras en gasolina con la tarjeta BAC1",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    const completeMsg = buildVoiceAgentMessage(complete, catalog);
    expect(completeMsg).toContain("L 500.00");
    expect(completeMsg).toContain("BAC1");
    expect(completeMsg).toContain("¿Los datos están correctos o quieres modificar algo antes de guardar?");

    const missingSrc = parseSpanishVoiceCommand({
      transcript: "Gasté quinientos lempiras en gasolina",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    const missingMsg = buildVoiceAgentMessage(missingSrc, catalog);
    expect(missingMsg).toContain("me falta");
    expect(missingMsg).toContain("cuenta o tarjeta");
  });

  it("clasifica respuestas conversacionales de confirmación, modificación y cancelación", () => {
    expect(classifyFollowUpIntentDeterministic("Sí, guárdalo así", false)).toBe("CONFIRM");
    expect(classifyFollowUpIntentDeterministic("Sí, guárdalo así", true)).toBe("CLARIFY");
    expect(classifyFollowUpIntentDeterministic("Mejor usa la tarjeta FIC1", false)).toBe("MODIFY");
    expect(classifyFollowUpIntentDeterministic("Cancela, no lo guardes", false)).toBe("CANCEL");
    expect(classifyFollowUpIntentDeterministic("   ", false)).toBe("CLARIFY");
    expect(classifyFollowUpIntentDeterministic("hola que tal", false)).toBe("MODIFY");
  });

  it("construye mensajes naturales para INGRESO, PAGO_TARJETA, TRANSFERENCIA, proyectados y borradores vacíos", () => {
    const empty = parseSpanishVoiceCommand({
      transcript: "   ",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    expect(buildVoiceAgentMessage(empty, catalog)).toContain("No logré identificar");

    const income = parseSpanishVoiceCommand({
      transcript: "Recibí 10,500 lempiras en Banpaís ayer",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    const incMsg = buildVoiceAgentMessage(income, catalog);
    expect(incMsg).toContain("un ingreso");
    expect(incMsg).toContain("Banpaís");
    expect(incMsg).toContain("25-Dic");

    const cardPay = parseSpanishVoiceCommand({
      transcript: "Transferí 3,000 lempiras de Banpaís a la tarjeta BAC1",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    const payMsg = buildVoiceAgentMessage(cardPay, catalog);
    expect(payMsg).toContain("un pago de tarjeta");
    expect(payMsg).toContain("Banpaís");
    expect(payMsg).toContain("BAC1");

    const transfer = parseSpanishVoiceCommand({
      transcript: "Transferí 2,000 lempiras de Banpaís a Efectivo",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    const trMsg = buildVoiceAgentMessage(transfer, catalog);
    expect(trMsg).toContain("una transferencia");
    expect(trMsg).toContain("Efectivo");

    const plannedMissingDest = parseSpanishVoiceCommand({
      transcript: "Me pagan cuarenta y ocho mil el 6 de enero",
      today: "2026-12-26",
      accounts,
      cards,
      categories,
      defaultCurrency: "HNL",
    });
    const pmMsg = buildVoiceAgentMessage(plannedMissingDest, catalog);
    expect(pmMsg).toContain("proyectado");
    expect(pmMsg).toContain("cuenta destino");
  });
});
