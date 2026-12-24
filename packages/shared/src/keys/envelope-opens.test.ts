import { describe, expect, it } from "vitest";
import { node as p } from "../crypto/test-helpers";
import { envelopeOpens, newRecoveryWords } from "./first-key";

const key = { dataKey: new Uint8Array(32).fill(4), epoch: 2 };

describe("envelopeOpens", () => {
  it("only the words, the epoch and the very key of the envelope pass", async () => {
    const { words, envelope } = await newRecoveryWords(p, key.dataKey, 2);
    const other = await newRecoveryWords(p, new Uint8Array(32).fill(5), 2);
    expect(await envelopeOpens(p, words, envelope, key)).toBe(true);
    expect(await envelopeOpens(p, other.words, envelope, key)).toBe(false);
    expect(await envelopeOpens(p, other.words, other.envelope, key)).toBe(
      false,
    );
    expect(await envelopeOpens(p, words, envelope, { ...key, epoch: 3 })).toBe(
      false,
    );
    expect(await envelopeOpens(p, ["mot"], envelope, key)).toBe(false);
  });
});
