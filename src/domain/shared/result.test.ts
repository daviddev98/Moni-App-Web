import { describe, expect, it } from "vitest";
import { createDomainError } from "./errors";
import { collectErrors, err, errList, isErr, isOk, mapResult, ok } from "./result";

describe("result", () => {
  it("opera ok, err, mapResult y collectErrors", () => {
    const rOk = ok(10);
    expect(isOk(rOk)).toBe(true);
    expect(isErr(rOk)).toBe(false);
    expect(mapResult(rOk, (x) => x * 2)).toEqual({ ok: true, value: 20 });

    const e1 = createDomainError("INVALID_MONEY", "Error 1");
    const e2 = createDomainError("INVALID_DATE", "Error 2");
    const rErr = err(e1);
    expect(isErr(rErr)).toBe(true);
    expect(mapResult(rErr, () => 99)).toEqual(rErr);

    const collected = collectErrors([ok(1), errList([e1]), errList([e2])]);
    expect(collected).toEqual([e1, e2]);
  });
});
