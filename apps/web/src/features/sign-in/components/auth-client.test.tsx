import { expect, test } from "vitest";
import { reasonOfCode } from "./auth-client";

test("only a known code gives a reason, whatever the address says", () => {
  expect(reasonOfCode("INVITE_INVALID")).toBe("invalidInvite");
  for (const code of ["constructor", "toString", "nonsense", ["INVITE_INVALID"], undefined])
    expect(reasonOfCode(code)).toBeUndefined();
});
