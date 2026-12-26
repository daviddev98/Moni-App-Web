import { describe, expect, it } from "vitest";
import { matchAccountsAndCards, type AccountRef, type CardRef } from "./account-matcher";

const accounts: AccountRef[] = [
  { id: "acc-bac", name: "BAC", currency: "HNL", aliases: ["bac", "cuenta bac", "ahorro bac"] },
  { id: "acc-atl", name: "Atlántida", currency: "HNL", aliases: ["atl", "atlantida", "atlántida"] },
  {
    id: "acc-bp",
    name: "Banpaís",
    currency: "HNL",
    aliases: ["bp", "banpais", "banpaís", "la de banpaís"],
  },
  { id: "acc-efe", name: "Efectivo", currency: "HNL", aliases: ["efe", "efectivo", "cash", "en mano"] },
];

const cards: CardRef[] = [
  { id: "card-bac1", name: "BAC1", aliases: ["bac1", "bac uno", "bac 1", "la bac uno"] },
  { id: "card-bac2", name: "BAC2", aliases: ["bac2", "bac dos", "bac 2"] },
  { id: "card-fic1", name: "FIC1", aliases: ["fic1", "fic uno", "ficohsa uno"] },
  {
    id: "card-atl",
    name: "ATL",
    aliases: ["atl tarjeta", "tarjeta atlantida", "la atlantida", "atlantida"],
  },
];

describe("account-matcher", () => {
  it("reconoce alias, números hablados ('bac uno', 'bac 1') y efectivo", () => {
    for (const phrase of [
      "con la tarjeta BAC1",
      "con bac uno",
      "con bac 1",
      "con la bac uno",
    ]) {
      const m = matchAccountsAndCards(phrase, accounts, cards);
      expect(m.source.best?.kind).toBe("CARD");
      expect(m.source.best?.id).toBe("card-bac1");
    }

    for (const phrase of ["en efectivo", "con efe", "en cash"]) {
      const m = matchAccountsAndCards(phrase, accounts, cards);
      expect(m.source.best?.kind).toBe("ACCOUNT");
      expect(m.source.best?.id).toBe("acc-efe");
    }

    const bp = matchAccountsAndCards("en la de Banpaís", accounts, cards);
    expect(bp.source.best?.id).toBe("acc-bp");
  });

  it("desambigua 'tarjeta atlántida' hacia la tarjeta ATL pero marca ambigüedad si solo dice 'atlántida'", () => {
    const cardOnly = matchAccountsAndCards("Gasté 500 con la tarjeta atlántida", accounts, cards);
    expect(cardOnly.source.best?.kind).toBe("CARD");
    expect(cardOnly.source.best?.id).toBe("card-atl");
    expect(cardOnly.source.ambiguous).toBe(false);

    const amb = matchAccountsAndCards("Gasté 500 en atlántida", accounts, cards);
    expect(amb.source.ambiguous).toBe(true);
    expect(amb.source.candidates.map((c) => c.id)).toContain("acc-atl");
    expect(amb.source.candidates.map((c) => c.id)).toContain("card-atl");
  });

  it("resuelve errores de transcripción leves por matching difuso, separa 'de ... a ...' y reporta inexistentes", () => {
    // Error leve: "banpays" -> Banpaís
    const fuzzy = matchAccountsAndCards("Recibí 5000 en banpays", accounts, cards);
    expect(fuzzy.destination.best?.id).toBe("acc-bp");

    // Origen y destino por preposiciones "de ... a ..."
    const routed = matchAccountsAndCards(
      "Transferí 3,000 lempiras de Banpaís a la tarjeta BAC1",
      accounts,
      cards
    );
    expect(routed.source.best?.kind).toBe("ACCOUNT");
    expect(routed.source.best?.id).toBe("acc-bp");
    expect(routed.destination.best?.kind).toBe("CARD");
    expect(routed.destination.best?.id).toBe("card-bac1");
    expect(routed.destinationIsCard).toBe(true);

    // Cuenta inexistente
    const missing = matchAccountsAndCards("Gasté 500 en Banco Inventado", accounts, cards);
    expect(missing.source.best).toBeNull();

    // Pago directo "pagué la tarjeta BAC1", "cuenta bac", y vacío
    const payCard = matchAccountsAndCards("Pagué la tarjeta BAC1", accounts, cards);
    expect(payCard.destination.best?.id).toBe("card-bac1");
    expect(payCard.destinationIsCard).toBe(true);

    const accExplicit = matchAccountsAndCards("Recibí 1000 en la cuenta BAC", accounts, cards);
    expect(accExplicit.destination.best?.kind).toBe("ACCOUNT");
    expect(accExplicit.destination.best?.id).toBe("acc-bac");

    expect(matchAccountsAndCards("   ", accounts, cards).source.best).toBeNull();
  });
});
