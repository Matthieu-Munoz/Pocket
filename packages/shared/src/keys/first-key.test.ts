import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes } from "../crypto/bytes";
import { node } from "../crypto/test-helpers";
import { CRYPTO_VECTORS } from "../crypto/vectors";
import {
  dataKeyFromWords,
  envelopeForWords,
  newDataKey,
  newRecoveryWords,
  WrongWordsError,
} from "./first-key";

describe("the first device's key", () => {
  it("makes a 32-byte random data key", () => {
    const a = newDataKey(node);
    expect(a).toHaveLength(32);
    expect(bytesToHex(a)).not.toBe(bytesToHex(newDataKey(node)));
  });

  it("makes 12 words and an envelope they open", async () => {
    const dataKey = newDataKey(node);
    const { words, envelope } = await newRecoveryWords(node, dataKey, 1);
    expect(words).toHaveLength(12);
    expect(envelope).toHaveLength(60);
    const opened = await dataKeyFromWords(node, words, envelope, 1);
    expect(bytesToHex(opened)).toBe(bytesToHex(dataKey));
  });

  it("opens the vectors' envelope with its words typed without accents", async () => {
    const v = CRYPTO_VECTORS.recovery;
    const typed = v.words.map((w) =>
      w.normalize("NFKD").replace(/[̀-ͯ]/g, "").toUpperCase(),
    );
    const opened = await dataKeyFromWords(
      node,
      typed,
      hexToBytes(v.envelope),
      1,
    );
    expect(opened).toHaveLength(32);
  });

  it("says when the words don't open this Pocket's envelope", async () => {
    const dataKey = newDataKey(node);
    const { envelope } = await newRecoveryWords(node, dataKey, 1);
    const other = await newRecoveryWords(node, dataKey, 1);
    await expect(
      dataKeyFromWords(node, other.words, envelope, 1),
    ).rejects.toBeInstanceOf(WrongWordsError);
    // The right words, another epoch's envelope label.
    const mine = await newRecoveryWords(node, dataKey, 2);
    await expect(
      dataKeyFromWords(node, mine.words, mine.envelope, 3),
    ).rejects.toBeInstanceOf(WrongWordsError);
  });

  it("rewraps the same key for known words (a rotation, a new epoch)", async () => {
    const dataKey = newDataKey(node);
    const { words } = await newRecoveryWords(node, dataKey, 1);
    const next = newDataKey(node);
    const envelope = await envelopeForWords(node, words, next, 2);
    expect(bytesToHex(await dataKeyFromWords(node, words, envelope, 2))).toBe(
      bytesToHex(next),
    );
  });
});
