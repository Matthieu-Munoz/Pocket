import { describe, expect, it } from "vitest";
import { selfTestLine } from "./selftest";

describe("selfTestLine", () => {
  it("logs ok, or the first mismatch, never more", () => {
    expect(selfTestLine({ ok: true, passed: 27, checks: [] })).toBe(
      "POCKET_SELFTEST ok",
    );
    expect(
      selfTestLine({
        ok: false,
        first: "seal record",
        passed: 3,
        checks: [],
      }),
    ).toBe("POCKET_SELFTEST fail seal record (3 passed)");
    expect(
      selfTestLine({
        ok: false,
        first: "x25519 shared",
        passed: 20,
        checks: [],
        error: "TypeError",
      }),
    ).toBe("POCKET_SELFTEST fail x25519 shared (20 passed, TypeError)");
  });
});
