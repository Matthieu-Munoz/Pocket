import { describe, expect, it } from "vitest";
import { pairingTestDoor } from "./test-door";

describe("pairingTestDoor", () => {
  it("is shut in production", () => {
    expect(pairingTestDoor({ NODE_ENV: "production" })).toBe(false);
  });
  it("is open in development and for the E2E suite's production build", () => {
    expect(pairingTestDoor({ NODE_ENV: "development" })).toBe(true);
    expect(pairingTestDoor({ NODE_ENV: "production", POCKET_E2E: "1" })).toBe(
      true,
    );
  });
});
