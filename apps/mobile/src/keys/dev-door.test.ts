import { bytesToBase64url } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { devPairCode } from "./dev-door";

const CODE = `pocket:pair:v1:0190a000-0000-7000-8000-000000000001:${bytesToBase64url(new Uint8Array(32).fill(7))}:${bytesToBase64url(new Uint8Array(16).fill(9))}`;

describe("pocket://dev/pair", () => {
  it("is refused in a release build: no code goes through", () => {
    expect(devPairCode(false, { payload: CODE })).toBeNull();
    expect(devPairCode(false, { code: CODE })).toBeNull();
  });

  it("in a dev build, hands over the QR's payload given in the link (pairing.md: ?payload=)", () => {
    expect(devPairCode(true, { payload: CODE })).toBe(CODE);
    expect(devPairCode(true, { payload: "https://example.com" })).toBeNull();
    expect(devPairCode(true, {})).toBeNull();
  });

  it("still takes the older ?code=, the payload first when both are there", () => {
    expect(devPairCode(true, { code: CODE })).toBe(CODE);
    expect(devPairCode(true, { payload: CODE, code: "nope" })).toBe(CODE);
    expect(devPairCode(true, { code: [CODE, CODE] })).toBeNull();
  });
});
