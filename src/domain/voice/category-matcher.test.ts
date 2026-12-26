import { describe, expect, it } from "vitest";
import { matchCategory, type CategoryRef } from "./category-matcher";

const categories: CategoryRef[] = [
  {
    id: "cat-comb",
    name: "Combustible/Transporte",
    kind: "GASTO",
    keywords: ["gasolina", "combustible", "diesel", "taxi", "uber"],
  },
  {
    id: "cat-super",
    name: "Supermercado",
    kind: "GASTO",
    keywords: ["súper", "super", "despensa", "paiz", "walmart"],
  },
  {
    id: "cat-rest",
    name: "Restaurantes",
    kind: "GASTO",
    keywords: ["café", "almuerzo", "comida", "restaurante"],
  },
  {
    id: "cat-ent",
    name: "Entretenimiento/Suscripciones",
    kind: "GASTO",
    keywords: ["spotify", "netflix", "cine", "suscripcion"],
  },
  {
    id: "cat-otros",
    name: "Otros",
    kind: "GASTO",
    keywords: [],
  },
  {
    id: "cat-sal",
    name: "Salario/Quincena",
    kind: "INGRESO",
    keywords: ["salario", "quincena", "sueldo", "planilla"],
  },
];

describe("category-matcher", () => {
  it("reconoce palabras clave de gasolina, súper, café, Spotify y salario", () => {
    expect(matchCategory("Gasté 500 en gasolina", categories, "GASTO").categoryId).toBe("cat-comb");
    expect(matchCategory("Compré en el súper", categories, "GASTO").categoryId).toBe("cat-super");
    expect(matchCategory("Gasté 150 en café ayer", categories, "GASTO").categoryId).toBe("cat-rest");
    expect(matchCategory("Pagué 25 dólares en Spotify", categories, "GASTO").categoryId).toBe("cat-ent");
    expect(matchCategory("Recibí 10,500 de salario", categories, "INGRESO").categoryId).toBe("cat-sal");
  });

  it("deja categoría faltante con sugerencia 'Otros' si no hay coincidencia y reconoce palabras clave agregadas por el usuario", () => {
    const noMatch = matchCategory("Gasté 300 en ferretería", categories, "GASTO");
    expect(noMatch.categoryId).toBeNull();
    expect(noMatch.suggestedFallbackId).toBe("cat-otros");

    const customCategories: CategoryRef[] = [
      ...categories,
      { id: "cat-hogar", name: "Hogar", kind: "GASTO", keywords: ["ferreteria"] },
    ];
    expect(matchCategory("Gasté 300 en ferretería", customCategories, "GASTO").categoryId).toBe(
      "cat-hogar"
    );

    // Fuzzy typo match ("gasolna" -> gasolina) y texto vacío
    expect(matchCategory("Gasté 400 en gasolna", categories, "GASTO").categoryId).toBe("cat-comb");
    expect(matchCategory("   ", categories, "GASTO").categoryId).toBeNull();
  });
});
