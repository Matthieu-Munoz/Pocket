import { describe, it } from "vitest";

describe("pairing", () => {
  it.todo(
    "C3: startPairing's QR is pocket:pair:v1:<pairingId>:<base64url publicKey>:<base64url S>, under 120 characters",
  );
  it.todo(
    "C3: the vectors' keys and S give the vectors' pairing key and sealed answer",
  );
  it.todo("C3: approve then finish gives the same handover");
  it.todo(
    "C3: an answer made without S (a server substituting its key) throws tampered",
  );
});
