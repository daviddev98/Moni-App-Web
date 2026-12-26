import { describe, expect, it } from "vitest";
import { normalizeVoiceText, stripAccents } from "./text-normalizer";

describe("text-normalizer", () => {
  it("convierte a minúsculas, limpia espacios y signos, y conserva texto original", () => {
    const raw = "  ¡Gasté  L. 500.50 en   Atlántida!  ";
    const res = normalizeVoiceText(raw);
    expect(res.original).toBe(raw);
    expect(res.cleaned).toBe("gasté l 500.50 en atlántida");
    expect(res.folded).toBe("gaste l 500.50 en atlantida");
  });

  it("conserva '$' y 'L', normaliza 'lps' a 'lempiras' e ignora acentos para comparar", () => {
    const usd = normalizeVoiceText("Pagué $25.00 en Spotify");
    expect(usd.cleaned).toContain("$25.00");

    const lps = normalizeVoiceText("Gasté 1,250 lps. en Banpaís");
    expect(lps.cleaned).toContain("1,250 lempiras");
    expect(lps.folded).toContain("banpais");
    expect(stripAccents("Atlántida Banpaís Dólares")).toBe("Atlantida Banpais Dolares");
  });
});
