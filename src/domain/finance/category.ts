import { createDomainError, type DomainError } from "../shared/errors";
import { errList, ok, type Result } from "../shared/result";
import { deduplicateAliases } from "./account";

export type CategoryKind = "GASTO" | "INGRESO";

export interface Category {
  readonly id: string;
  readonly name: string;
  readonly kind: CategoryKind;
  readonly icon: string;
  readonly color: string;
  readonly keywords: readonly string[];
}

export interface CreateCategoryInput {
  readonly id: string;
  readonly name: string;
  readonly kind: CategoryKind;
  readonly icon?: string;
  readonly color?: string;
  readonly keywords?: readonly string[];
}

export function validateCategoryInput(
  input: CreateCategoryInput
): Result<Category, DomainError[]> {
  const errors: DomainError[] = [];
  const name = input.name.trim();

  if (!name) {
    errors.push(
      createDomainError("INVALID_CATEGORY", "El nombre de la categoría es obligatorio.", "name")
    );
  } else if (name.length > 60) {
    errors.push(
      createDomainError(
        "INVALID_CATEGORY",
        "El nombre de la categoría no puede superar 60 caracteres.",
        "name"
      )
    );
  }

  if (input.kind !== "GASTO" && input.kind !== "INGRESO") {
    errors.push(
      createDomainError(
        "INVALID_CATEGORY",
        `Tipo de categoría inválido: ${String(input.kind)}`,
        "kind"
      )
    );
  }

  if (errors.length > 0) return errList(errors);

  return ok({
    id: input.id,
    name,
    kind: input.kind,
    icon: input.icon?.trim() || "Tag",
    color: input.color?.trim() || "#64748b",
    keywords: deduplicateAliases(input.keywords),
  });
}
