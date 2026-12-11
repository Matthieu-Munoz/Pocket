// The vectors agree with themselves and with the rest of the contract (Task
// K1). The crypto lane's tests check its functions against them (C1–C3).
import { wordlist as french } from "@scure/bip39/wordlists/french.js";
import { describe, expect, it } from "vitest";
import { idSchema } from "../domain/primitives";
import { hlcSchema, parseRecord, recordVersionsKey } from "../local/records";
import { CRYPTO_VECTORS as V } from "./vectors";

type Subtle = {
  importKey(
    format: "raw",
    key: Uint8Array,
    algorithm: string,
    extractable: false,
    usages: string[],
  ): Promise<unknown>;
  decrypt(
    algorithm: { name: "AES-GCM"; iv: Uint8Array; additionalData: Uint8Array },
    key: unknown,
    data: Uint8Array,
  ): Promise<ArrayBuffer>;
};
const subtle = (globalThis as unknown as { crypto: { subtle: Subtle } }).crypto
  .subtle;
const bytes = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
// The shared lib has no DOM types: TextEncoder and TextDecoder through globalThis.
const text = globalThis as unknown as {
  TextEncoder: new () => { encode(s: string): Uint8Array };
  TextDecoder: new () => { decode(b: Uint8Array): string };
};
const utf8 = (s: string) => new text.TextEncoder().encode(s);

async function open(keyHex: string, blobHex: string, aad: string) {
  const blob = bytes(blobHex);
  const key = await subtle.importKey("raw", bytes(keyHex), "AES-GCM", false, [
    "decrypt",
  ]);
  return new Uint8Array(
    await subtle.decrypt(
      { name: "AES-GCM", iv: blob.slice(0, 12), additionalData: utf8(aad) },
      key,
      blob.slice(12),
    ),
  );
}

describe("CRYPTO_VECTORS", () => {
  it("the record is a valid transaction record", () => {
    const parsed = parseRecord(JSON.parse(V.record.plaintextJson));
    expect(parsed.ok).toBe(true);
    expect(hlcSchema.safeParse(V.record.hlc).success).toBe(true);
    expect(V.record.slot).toBe("5ee2157798927bb43923179a31ce241b");
  });

  it("the record's AAD binds pocket, slot, epoch and clock", () => {
    expect(V.record.aad).toBe(
      `pocket/v1|${V.pocketId}|${V.record.slot}|${V.epoch}|${V.record.hlc}`,
    );
  });

  it("the record blob opens to the length-prefixed, zero-padded JSON", async () => {
    const plain = await open(V.recordKey, V.record.blob, V.record.aad);
    const json = utf8(V.record.plaintextJson);
    expect(plain.length).toBe(V.record.paddedLength);
    expect(plain.length % 64).toBe(0);
    expect(new DataView(plain.buffer).getUint32(0)).toBe(json.length);
    expect(plain.slice(4, 4 + json.length)).toEqual(json);
    expect(plain.slice(4 + json.length).every((b) => b === 0)).toBe(true);
  });

  it("padding: 4-byte length, then to a multiple of 64", () => {
    for (const { length, padded } of V.padding) {
      expect(padded).toBe(Math.ceil((length + 4) / 64) * 64);
    }
  });

  it("the snapshot is sealed under the record key with the current record versions", async () => {
    expect(V.snapshot.recordVersions).toBe(recordVersionsKey());
    expect(V.snapshot.aad).toBe(
      `pocket/snapshot/v1|${V.pocketId}|${V.epoch}|${V.snapshot.journalSeq}|${V.snapshot.recordVersions}`,
    );
    const plain = await open(V.recordKey, V.snapshot.blob, V.snapshot.aad);
    expect(new text.TextDecoder().decode(plain)).toBe(V.snapshot.plaintextJson);
  });

  it("the recovery envelope opens to the data key", async () => {
    expect(V.recovery.aad).toBe(`pocket/recovery/v1|${V.epoch}`);
    expect(V.recovery.wordIndices).toHaveLength(12);
    expect(V.recovery.wordIndices.every((i) => i >= 0 && i < 2048)).toBe(true);
    const plain = await open(
      V.recovery.recoveryKey,
      V.recovery.envelope,
      V.recovery.aad,
    );
    expect(plain).toEqual(bytes(V.dataKey));
  });

  it("the recovery phrase's French words are the BIP39 French list's at the word indices", () => {
    expect(V.recovery.words).toEqual(
      V.recovery.wordIndices.map((i) => french[i]),
    );
    // BIP39's form: accents decomposed (_dégrafer_ is d, e, U+0301, …).
    expect(V.recovery.words.every((w) => w === w.normalize("NFKD"))).toBe(true);
  });

  it("the pairing answer opens to the data key, its QR fits a version 5 code", async () => {
    expect(V.pairing.aad).toBe(`pocket/pairing/v1|${V.pairing.pairingId}`);
    const plain = await open(
      V.pairing.pairingKey,
      V.pairing.sealed,
      V.pairing.aad,
    );
    expect(plain).toEqual(bytes(V.dataKey));
    expect(V.pairing.qr.length).toBeLessThan(120);
    expect(V.pairing.qr).toMatch(
      /^pocket:pair:v1:[0-9a-f-]{36}:[A-Za-z0-9_-]{43}:[A-Za-z0-9_-]{22}$/,
    );
  });

  it("deterministic ids are UUID v8, a tag's name folded", () => {
    for (const { id } of V.ids) {
      expect(idSchema.safeParse(id).success, id).toBe(true);
      expect(id[14]).toBe("8");
    }
    const tag = (name: string) =>
      V.ids.find((c) => c.kind === "tag" && c.key[0] === name)?.id;
    expect(tag("Courses")).toBe(tag("courses"));
    expect(tag("Côurses")).not.toBe(tag("courses"));
    expect(new Set(V.ids.map((c) => c.id)).size).toBe(V.ids.length - 1);
  });
});
