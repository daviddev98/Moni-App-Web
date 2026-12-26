import { describe, expect, it } from "vitest";
import { validateCategoryInput } from "./category";

describe("category", () => {
  it("valida nombre, tipo y deduplica palabras clave", () => {
    const okCat = validateCategoryInput({
      id: "cat-1",
      name: "Combustible",
      kind: "GASTO",
      keywords: ["gasolina", "Gasolina", "diesel", "  "],
    });
    expect(okCat.ok).toBe(true);
    if (okCat.ok) {
      expect(okCat.value.keywords).toEqual(["gasolina", "diesel"]);
      expect(okCat.value.icon).toBe("Tag");
    }

    const bad = validateCategoryInput({
      id: "cat-2",
      name: "   ",
      kind: "OTRO" as "GASTO",
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toHaveLength(2);

    const tooLong = validateCategoryInput({
      id: "cat-3",
      name: "x".repeat(65),
      kind: "INGRESO",
    });
    expect(tooLong.ok).toBe(false);
  });
});
