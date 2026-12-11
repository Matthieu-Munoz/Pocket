import { describe, it } from "vitest";

describe("sealed records, keys and slots", () => {
  it.todo("C1: deriveKeys gives the vectors' record and slot keys");
  it.todo(
    "C1: slotOf(transaction, vector id) = 5ee2157798927bb43923179a31ce241b",
  );
  it.todo(
    "C1: sealRecord with the vector nonce gives the vector blob; openRecord round trip",
  );
  it.todo(
    "C1: a changed byte in the ciphertext, tag, nonce or any AAD part (pocketId, slot, epoch, hlc) throws tampered",
  );
  it.todo(
    "C1: padding sizes as vectors.padding; a changed pad byte or length prefix throws format",
  );
});
