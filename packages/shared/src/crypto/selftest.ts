// The vectors, run on a platform's provider (local-first Task C3): the
// Android self-test screen (`pocket://dev/crypto-selftest`) and any other
// platform that wants proof its WebCrypto matches Node's byte for byte. It
// stops at the first mismatch and names it; the result never holds a key,
// a plaintext or an error message (only an error's name).
import type { Id } from "../domain/primitives";
import { bytesToHex, hexToBytes, utf8Decode, utf8Encode } from "./bytes";
import {
  deriveKeys,
  keyProofOf,
  openRecord,
  padPlaintext,
  sealRecord,
  slotOf,
} from "./envelope";
import { openFile, openFileWithRecoveryKey, sealFile } from "./file";
import { recoveryKeyOf, unwrapDataKey, wrapDataKey } from "./keys";
import {
  approvePairing,
  finishPairing,
  openPairingPayload,
  pairingKeyOf,
  sealPairingPayload,
  startPairing,
} from "./pairing";
import { newPhrase, phraseEntropy } from "./phrase";
import {
  CryptoError,
  type CryptoErrorReason,
  type CryptoProvider,
  type PocketKeys,
  type SealContext,
} from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

export type SelfTestResult =
  | { ok: true; passed: number; checks: string[] }
  | {
      ok: false;
      /** The first check that failed. */
      first: string;
      passed: number;
      checks: string[];
      /** The thrown error's name, when the check threw. */
      error?: string;
    };

/** `p` whose `randomBytes` answers the given bytes (a vector's nonce or entropy). */
function fixed(p: CryptoProvider, hex: string): CryptoProvider {
  const bytes = hexToBytes(hex);
  return {
    ...p,
    randomBytes: (n) => {
      if (n !== bytes.length) throw new RangeError("fixed bytes");
      return bytes.slice();
    },
  };
}

async function rejects(
  promise: Promise<unknown>,
  reason: CryptoErrorReason,
): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (e) {
    return e instanceof CryptoError && e.reason === reason;
  }
}

function flipped(bytes: Uint8Array, at: number): Uint8Array {
  const out = bytes.slice();
  out[at] = (out[at] as number) ^ 1;
  return out;
}

const same = (a: Uint8Array, hex: string) => bytesToHex(a) === hex;

export async function runCryptoSelfTest(
  p: CryptoProvider,
): Promise<SelfTestResult> {
  const dataKey = hexToBytes(V.dataKey);
  const pocketId = V.pocketId as Id;
  const ctx: SealContext = {
    pocketId,
    slot: hexToBytes(V.record.slot),
    hlc: V.record.hlc,
  };
  const blob = hexToBytes(V.record.blob);
  const record = JSON.parse(V.record.plaintextJson);
  let keys: PocketKeys | undefined;
  const k = () => {
    if (!keys) throw new Error("no keys");
    return keys;
  };
  const opens = (c: SealContext, b: Uint8Array, at: PocketKeys = k()) =>
    rejects(openRecord(p, at, c, b), "tampered");
  const newDevice = () =>
    p.x25519.importPrivateKey(hexToBytes(V.pairing.newDevicePkcs8));
  const approver = () =>
    p.x25519.importPrivateKey(hexToBytes(V.pairing.approverPkcs8));
  const pairingId = V.pairing.pairingId as Id;

  const checks: [string, () => Promise<boolean>][] = [
    [
      "hkdf record key",
      async () =>
        same(await p.hkdfSha256(dataKey, "pocket/record/v1", 32), V.recordKey),
    ],
    [
      "hkdf slot key",
      async () =>
        same(await p.hkdfSha256(dataKey, "pocket/slot/v1", 32), V.slotKey),
    ],
    [
      "relay proof",
      async () => (await keyProofOf(p, dataKey)) === V.relayProof,
    ],
    [
      "slot hmac",
      async () => {
        keys = await deriveKeys(p, dataKey, V.epoch);
        return same(
          await slotOf(p, keys, "transaction", V.record.id as Id),
          V.record.slot,
        );
      },
    ],
    [
      "seal record",
      async () =>
        same(
          await sealRecord(fixed(p, V.record.nonce), k(), ctx, record),
          V.record.blob,
        ),
    ],
    [
      "open record",
      async () =>
        JSON.stringify(await openRecord(p, k(), ctx, blob)) ===
        V.record.plaintextJson,
    ],
    ["tamper nonce", () => opens(ctx, flipped(blob, 0))],
    ["tamper ciphertext", () => opens(ctx, flipped(blob, 40))],
    ["tamper tag", () => opens(ctx, flipped(blob, blob.length - 1))],
    [
      "tamper pocket",
      () =>
        opens(
          { ...ctx, pocketId: "0193a5b2-7c00-7000-8000-000000000002" as Id },
          blob,
        ),
    ],
    ["tamper slot", () => opens({ ...ctx, slot: flipped(ctx.slot, 0) }, blob)],
    ["tamper epoch", () => opens(ctx, blob, { ...k(), epoch: 2 })],
    [
      "tamper hlc",
      () =>
        opens({ ...ctx, hlc: V.record.hlc.replace("-0001-", "-0002-") }, blob),
    ],
    [
      "padding sizes",
      async () =>
        V.padding.every(
          (c) => padPlaintext(new Uint8Array(c.length)).length === c.padded,
        ),
    ],
    [
      "open snapshot",
      async () => {
        const snapshot = hexToBytes(V.snapshot.blob);
        const plain = await p.aesGcmOpen(
          k().record,
          snapshot.subarray(0, 12),
          utf8Encode(V.snapshot.aad),
          snapshot.subarray(12),
        );
        return utf8Decode(plain) === V.snapshot.plaintextJson;
      },
    ],
    [
      "recovery phrase",
      async () => {
        const words = newPhrase(fixed(p, V.recovery.entropy));
        const expected = V.recovery.words.map((w) => w.normalize("NFC"));
        return (
          words.join(" ") === expected.join(" ") &&
          same(phraseEntropy(words), V.recovery.entropy)
        );
      },
    ],
    [
      "recovery key",
      async () =>
        same(
          await recoveryKeyOf(p, hexToBytes(V.recovery.entropy)),
          V.recovery.recoveryKey,
        ),
    ],
    [
      "wrap envelope",
      async () =>
        same(
          await wrapDataKey(
            fixed(p, V.recovery.nonce),
            hexToBytes(V.recovery.recoveryKey),
            dataKey,
            V.epoch,
          ),
          V.recovery.envelope,
        ),
    ],
    [
      "unwrap envelope",
      async () =>
        same(
          await unwrapDataKey(
            p,
            hexToBytes(V.recovery.recoveryKey),
            hexToBytes(V.recovery.envelope),
            V.epoch,
          ),
          V.dataKey,
        ),
    ],
    [
      "unwrap another epoch",
      () =>
        rejects(
          unwrapDataKey(
            p,
            hexToBytes(V.recovery.recoveryKey),
            hexToBytes(V.recovery.envelope),
            2,
          ),
          "tampered",
        ),
    ],
    [
      "x25519 public keys",
      async () =>
        same((await newDevice()).publicKey, V.pairing.newDevicePublicKey) &&
        same((await approver()).publicKey, V.pairing.approverPublicKey),
    ],
    [
      "x25519 shared",
      async () =>
        same(
          await p.x25519.shared(
            (await newDevice()).privateKey,
            (await approver()).publicKey,
          ),
          V.pairing.shared,
        ) &&
        same(
          await p.x25519.shared(
            (await approver()).privateKey,
            (await newDevice()).publicKey,
          ),
          V.pairing.shared,
        ),
    ],
    [
      "pairing key",
      async () =>
        same(
          await pairingKeyOf(
            p,
            (await approver()).privateKey,
            hexToBytes(V.pairing.newDevicePublicKey),
            hexToBytes(V.pairing.secret),
          ),
          V.pairing.pairingKey,
        ),
    ],
    [
      "pairing seal",
      async () => {
        const key = hexToBytes(V.pairing.pairingKey);
        const sealed = await sealPairingPayload(
          fixed(p, V.pairing.nonce),
          key,
          pairingId,
          dataKey,
        );
        const opened = await openPairingPayload(p, key, pairingId, sealed);
        return same(sealed, V.pairing.sealed) && same(opened, V.dataKey);
      },
    ],
    [
      "x25519 generate",
      async () => {
        const a = await p.x25519.generate();
        const b = await p.x25519.generate();
        return (
          a.publicKey.length === 32 &&
          bytesToHex(await p.x25519.shared(a.privateKey, b.publicKey)) ===
            bytesToHex(await p.x25519.shared(b.privateKey, a.publicKey))
        );
      },
    ],
    [
      "pairing round trip",
      async () => {
        const started = await startPairing(p, pairingId);
        const handover = { dataKey, epoch: V.epoch, roster: [] };
        const answer = await approvePairing(p, started.qr, handover);
        const back = await finishPairing(p, started, answer);
        return same(back.dataKey, V.dataKey) && back.epoch === V.epoch;
      },
    ],
    [
      "pairing without S",
      async () => {
        const started = await startPairing(p, pairingId);
        const parts = started.qr.split(":");
        parts[5] = "AAAAAAAAAAAAAAAAAAAAAA";
        const answer = await approvePairing(p, parts.join(":"), {
          dataKey,
          epoch: V.epoch,
          roster: [],
        });
        return rejects(finishPairing(p, started, answer), "tampered");
      },
    ],
    [
      "random bytes",
      async () => {
        const a = p.randomBytes(32);
        const b = p.randomBytes(32);
        return a.length === 32 && bytesToHex(a) !== bytesToHex(b);
      },
    ],
    [
      "backup file",
      async () => {
        const plain = utf8Encode(V.snapshot.plaintextJson);
        const envelope = hexToBytes(V.recovery.envelope);
        const file = await sealFile(p, k(), { pocketId, envelope }, plain);
        const recoveryKey = await recoveryKeyOf(
          p,
          hexToBytes(V.recovery.entropy),
        );
        const restored = await openFileWithRecoveryKey(p, recoveryKey, file);
        return (
          utf8Decode(await openFile(p, k(), file)) ===
            V.snapshot.plaintextJson &&
          restored.pocketId === pocketId &&
          same(restored.dataKey, V.dataKey) &&
          utf8Decode(restored.plain) === V.snapshot.plaintextJson
        );
      },
    ],
  ];

  const names = checks.map(([name]) => name);
  let passed = 0;
  for (const [name, run] of checks) {
    let ok: boolean;
    try {
      ok = await run();
    } catch (e) {
      const error = e instanceof Error ? e.name : typeof e;
      return { ok: false, first: name, passed, checks: names, error };
    }
    if (!ok) return { ok: false, first: name, passed, checks: names };
    passed++;
  }
  return { ok: true, passed, checks: names };
}
