import { describe, expect, it } from "vitest";
import * as shared from "../index";

describe("the crypto barrel (what a release bundle may hold)", () => {
  it("leaves out the self-test and its vectors (the fixed test key): they have their own entry points", () => {
    expect("CRYPTO_VECTORS" in shared).toBe(false);
    expect("runCryptoSelfTest" in shared).toBe(false);
  });
});
