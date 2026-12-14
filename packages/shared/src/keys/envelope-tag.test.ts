import { describe, expect, it } from "vitest";
import { bytesToBase64url } from "../crypto/bytes";
import { envelopeTag } from "./envelope-tag";

describe("envelopeTag (PUT keys/envelope's precondition)", () => {
  it("the SHA-256 of the envelope's bytes, base64url: 43 characters", () => {
    // SHA-256 of the empty string.
    expect(envelopeTag("")).toBe("47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU");
    const blob = bytesToBase64url(new Uint8Array([1, 2, 3]));
    expect(envelopeTag(blob)).toHaveLength(43);
    expect(envelopeTag(blob)).toBe(envelopeTag(blob));
    expect(envelopeTag(blob)).not.toBe(
      envelopeTag(bytesToBase64url(new Uint8Array([1, 2, 4]))),
    );
  });
});
