import { describe, it } from "vitest";

describe("the recovery envelope", () => {
  it.todo("C2: recoveryKeyOf(vectors' entropy) = the vectors' recovery key");
  it.todo(
    "C2: wrapDataKey with the vector nonce = the vectors' envelope; unwrapDataKey round trip",
  );
  it.todo("C2: another phrase, or another epoch, throws tampered");
});
