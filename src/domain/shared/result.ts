import type { DomainError } from "./errors";

export type Result<T, E = DomainError[]> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function errList(errors: DomainError[]): Result<never, DomainError[]> {
  return { ok: false, error: errors };
}

export function isOk<T, E>(result: Result<T, E>): result is { readonly ok: true; readonly value: T } {
  return result.ok;
}

export function isErr<T, E>(
  result: Result<T, E>
): result is { readonly ok: false; readonly error: E } {
  return !result.ok;
}

export function mapResult<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
  return result.ok ? ok(fn(result.value)) : result;
}

export function collectErrors(results: readonly Result<unknown, DomainError[]>[]): DomainError[] {
  const errors: DomainError[] = [];
  for (const r of results) {
    if (!r.ok) {
      errors.push(...r.error);
    }
  }
  return errors;
}
