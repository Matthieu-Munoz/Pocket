import { bytesToBase64url } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { devPairCode } from "./dev-door";

const CODE = `pocket:pair:v1:0190a000-0000-7000-8000-000000000001:${bytesToBase64url(new Uint8Array(32).fill(7))}:${bytesToBase64url(new Uint8Array(16).fill(9))}`;

describe("pocket://dev/pair", () => {
  it("is refused in a release build: no code goes through", () => {
    expect(devPairCode(false, CODE)).toBeNull();
  });

  it("in a dev build, hands over a Pocket code typed in the link", () => {
    expect(devPairCode(true, CODE)).toBe(CODE);
    expect(devPairCode(true, "https://example.com")).toBeNull();
    expect(devPairCode(true, undefined)).toBeNull();
  });
});
