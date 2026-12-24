// Generates `src/crypto/vectors.ts` with Node's WebCrypto, the reference
// (local-first plan, Task K1 step 3; moved from spike 1's
// `apps/mobile/src/spike/gen-vectors.mjs`, commit f7abb84). Every platform's
// crypto must give these bytes exactly.
//
//   node packages/shared/scripts/gen-crypto-vectors.ts > packages/shared/src/crypto/vectors.ts
//   pnpm exec biome format --write packages/shared/src/crypto/vectors.ts
//
// Fixed inputs only (no randomness): the same output on every run. What it
// pins, beyond the Global Constraints' algorithms:
// - HKDF-SHA-256: salt 32 zero bytes, info UTF-8, 32 bytes out.
// - AAD strings are UTF-8 with `|` between parts: record
//   `pocket/v1|pocketId|slot hex|epoch|hlc`, snapshot
//   `pocket/snapshot/v1|pocketId|epoch|journalSeq|recordVersions`, recovery
//   envelope `pocket/recovery/v1|epoch`, pairing
//   `pocket/pairing/v1|pairingId`, backup file
//   `pocket/file/v1|pocketId|epoch|envelope hex`.
// - A sealed blob is `nonce (12) ‖ ciphertext ‖ tag (16)`.
// - The `.pocket` backup file is `magic 504f434b45540001 (8) ‖ pocketId
//   (36, ASCII) ‖ u32 big-endian epoch (4) ‖ recovery envelope (60) ‖ nonce
//   (12) ‖ ciphertext ‖ tag (16)`, sealed under the record key.
// - A record's plaintext is `u32 big-endian length ‖ JSON ‖ zero bytes` to a
//   multiple of 64 (at least 64). The snapshot isn't padded.
// - `idFor(kind, key)`: SHA-256 of UTF-8 `JSON.stringify(["pocket/id/v1",
//   kind, ...key])`, first 16 bytes, version 8 and the RFC 9562 variant; a
//   tag's name is folded first (NFC, lower case, accents kept).
// - The pairing key: HKDF over `X25519 shared ‖ S`.
// - The recovery phrase's words: the BIP39 French wordlist as @scure/bip39
//   ships it, from the library's `entropyToMnemonic`. Its accents are
//   decomposed (NFKD, as BIP39 hashes a phrase): compare typed words after
//   `normalize("NFKD")`.
import { webcrypto } from "node:crypto";
import { entropyToMnemonic } from "@scure/bip39";
import { wordlist as french } from "@scure/bip39/wordlists/french.js";

const subtle = webcrypto.subtle;
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array): string =>
  Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("hex");
const b64url = (b: Uint8Array): string => Buffer.from(b).toString("base64url");
const seq = (n: number, start: number): Uint8Array =>
  Uint8Array.from({ length: n }, (_, i) => (start + i * 7) & 255);
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const ZERO_SALT = new Uint8Array(32);
async function hkdf(ikm: Uint8Array, info: string): Promise<Uint8Array> {
  const key = await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: ZERO_SALT, info: enc.encode(info) },
    key,
    256,
  );
  return new Uint8Array(bits);
}
async function seal(
  raw: Uint8Array,
  nonce: Uint8Array,
  aad: string,
  plain: Uint8Array,
): Promise<Uint8Array> {
  const key = await subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const ct = await subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: enc.encode(aad) },
    key,
    plain,
  );
  return concat(nonce, new Uint8Array(ct));
}
async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await subtle.digest("SHA-256", data));
}

/** `u32be(length) ‖ bytes ‖ zeros`, to a multiple of 64. */
function pad(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil((bytes.length + 4) / 64) * 64);
  new DataView(out.buffer).setUint32(0, bytes.length);
  out.set(bytes, 4);
  return out;
}

async function idFor(kind: string, key: string[]): Promise<string> {
  const parts =
    kind === "tag" ? key.map((k) => k.normalize("NFC").toLowerCase()) : key;
  const b = (
    await sha256(enc.encode(JSON.stringify(["pocket/id/v1", kind, ...parts])))
  ).slice(0, 16);
  b[6] = ((b[6] as number) & 0x0f) | 0x80;
  b[8] = ((b[8] as number) & 0x3f) | 0x80;
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The 12 BIP39 word indices (11 bits each) of 128 bits of entropy. */
async function wordIndices(entropy: Uint8Array): Promise<number[]> {
  const checksum = ((await sha256(entropy))[0] as number) >> 4;
  let bits = "";
  for (const byte of entropy) bits += byte.toString(2).padStart(8, "0");
  bits += checksum.toString(2).padStart(4, "0");
  return Array.from({ length: 12 }, (_, i) =>
    Number.parseInt(bits.slice(i * 11, i * 11 + 11), 2),
  );
}

const PKCS8_X25519 = Uint8Array.from(
  Buffer.from("302e020100300506032b656e04220420", "hex"),
);
async function x25519(scalar: Uint8Array) {
  const pkcs8 = concat(PKCS8_X25519, scalar);
  const extractable = await subtle.importKey(
    "pkcs8",
    pkcs8,
    { name: "X25519" },
    true,
    ["deriveBits"],
  );
  const jwk = await subtle.exportKey("jwk", extractable);
  const publicKey = Uint8Array.from(Buffer.from(jwk.x as string, "base64url"));
  return { pkcs8, privateKey: extractable, publicKey };
}

// ---- inputs ----

/** As `recordVersionsKey()` (`src/local/records.ts`); a test checks they agree. */
const RECORD_VERSIONS = [
  "settings",
  "monthStartRule",
  "account",
  "pot",
  "group",
  "line",
  "lineOverride",
  "transaction",
  "tag",
  "pendingTransfer",
  "carriedEntry",
  "monthClose",
  "closedMonthEdit",
  "checkIn",
  "device",
  "meta",
  "firstMonth",
  "unplannedKept",
]
  .map((k) => `${k}:1`)
  .concat("checks:2")
  .join(",");

const dataKey = seq(32, 1);
const epoch = 1;
const pocketId = "0193a5b2-7c00-7000-8000-000000000001";
const deviceId = "0193a5b2-7c00-7000-8000-0000000000d1";
const recordId = "0193a5b2-7c00-7000-8000-00000000abcd";
const hlc = `1765400000000-0001-${deviceId}`;
const at = "2026-12-10T08:40:00.000Z";
// The example world's Croquettes (Compte courant, Animaux), as a record.
const record = {
  kind: "transaction",
  id: recordId,
  v: 1,
  hlc,
  deletedAt: null,
  data: {
    id: recordId,
    createdAt: at,
    updatedAt: at,
    type: "expense",
    amount: 1290,
    date: "2026-12-10",
    countsFor: null,
    accountId: "01939a00-0000-7000-8000-000000000101",
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: "01939a00-0000-7000-8000-00000000040b",
    description: "Croquettes",
    name: "Croquettes",
    emoji: "🐶",
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
  },
};

// ---- keys and a record ----

const recordKey = await hkdf(dataKey, "pocket/record/v1");
const slotKey = await hkdf(dataKey, "pocket/slot/v1");
const relayProof = await hkdf(dataKey, "pocket/relay-proof/v1");
const hmacKey = await subtle.importKey(
  "raw",
  slotKey,
  { name: "HMAC", hash: "SHA-256" },
  false,
  ["sign"],
);
const slot = new Uint8Array(
  await subtle.sign("HMAC", hmacKey, enc.encode(`transaction:${recordId}`)),
).slice(0, 16);
const plaintextJson = JSON.stringify(record);
const padded = pad(enc.encode(plaintextJson));
const recordNonce = seq(12, 9);
const recordAad = `pocket/v1|${pocketId}|${hex(slot)}|${epoch}|${hlc}`;
const recordBlob = await seal(recordKey, recordNonce, recordAad, padded);

const padding = [0, 1, 59, 60, 61, 124, 125].map((length) => ({
  length,
  padded: pad(new Uint8Array(length)).length,
}));

// ---- the snapshot ----

const journalSeq = 42;
const snapshotJson = JSON.stringify([record]);
const snapshotNonce = seq(12, 61);
const snapshotAad = `pocket/snapshot/v1|${pocketId}|${epoch}|${journalSeq}|${RECORD_VERSIONS}`;
const snapshotBlob = await seal(
  recordKey,
  snapshotNonce,
  snapshotAad,
  enc.encode(snapshotJson),
);

// ---- the recovery phrase and its envelope ----

const entropy = seq(16, 33);
const recoveryKey = await hkdf(entropy, "pocket/recovery/v1");
const envelopeNonce = seq(12, 51);
const envelopeAad = `pocket/recovery/v1|${epoch}`;
const envelope = await seal(recoveryKey, envelopeNonce, envelopeAad, dataKey);

// ---- the backup file ----

const fileMagic = Uint8Array.from(Buffer.from("504f434b45540001", "hex"));
const fileEpoch = new Uint8Array(4);
new DataView(fileEpoch.buffer).setUint32(0, epoch);
const filePlaintext = '{"records":[],"note":"Sauvegarde été"}';
const fileNonce = seq(12, 91);
const fileAad = `pocket/file/v1|${pocketId}|${epoch}|${hex(envelope)}`;
const file = concat(
  fileMagic,
  enc.encode(pocketId),
  fileEpoch,
  envelope,
  await seal(recordKey, fileNonce, fileAad, enc.encode(filePlaintext)),
);

// ---- pairing ----

const pairingId = "0193a5b2-7c00-7000-8000-0000000000aa";
const newDevice = await x25519(seq(32, 101));
const approver = await x25519(seq(32, 151));
const shared = new Uint8Array(
  await subtle.deriveBits(
    {
      name: "X25519",
      public: await subtle.importKey(
        "raw",
        approver.publicKey,
        { name: "X25519" },
        true,
        [],
      ),
    },
    newDevice.privateKey,
    256,
  ),
);
const sharedBack = new Uint8Array(
  await subtle.deriveBits(
    {
      name: "X25519",
      public: await subtle.importKey(
        "raw",
        newDevice.publicKey,
        { name: "X25519" },
        true,
        [],
      ),
    },
    approver.privateKey,
    256,
  ),
);
if (hex(shared) !== hex(sharedBack)) throw new Error("X25519 isn't symmetric");
const secret = seq(16, 200);
const pairingKey = await hkdf(concat(shared, secret), "pocket/pairing/v1");
const pairingNonce = seq(12, 77);
const pairingAad = `pocket/pairing/v1|${pairingId}`;
const pairingSealed = await seal(pairingKey, pairingNonce, pairingAad, dataKey);
const qr = `pocket:pair:v1:${pairingId}:${b64url(newDevice.publicKey)}:${b64url(secret)}`;

// ---- deterministic ids ----

const L = {
  courses: "01939a00-0000-7000-8000-000000000403",
  netflix: "01939a00-0000-7000-8000-000000000407",
  cadeaux: "01939a00-0000-7000-8000-00000000040c",
};
const idCases: [string, string[]][] = [
  ["settings", []],
  ["meta", []],
  ["monthStartRule", ["2026-07"]],
  ["lineOverride", [L.courses, "2027-01"]],
  ["transaction", [L.netflix, "2026-12"]],
  ["tag", ["Courses"]],
  ["tag", ["courses"]],
  ["tag", ["Côurses"]],
  ["tag", ["Anniversaire Léa"]],
  ["monthClose", ["2026-11"]],
  ["carriedEntry", ["2026-11", L.cadeaux]],
  ["carriedEntry", ["2026-11", "leftover"]],
  ["checkIn", ["2026-12-07"]],
  ["unplannedKept", ["01939a00-0000-7000-8000-000000000610"]],
];
const ids = [];
for (const [kind, key] of idCases)
  ids.push({ kind, key, id: await idFor(kind, key) });

const out = {
  dataKey: hex(dataKey),
  epoch,
  pocketId,
  deviceId,
  hkdfSalt: hex(ZERO_SALT),
  recordKey: hex(recordKey),
  slotKey: hex(slotKey),
  relayProof: b64url(relayProof),
  record: {
    kind: "transaction",
    id: recordId,
    hlc,
    slot: hex(slot),
    plaintextJson,
    paddedLength: padded.length,
    nonce: hex(recordNonce),
    aad: recordAad,
    blob: hex(recordBlob),
  },
  padding,
  snapshot: {
    journalSeq,
    recordVersions: RECORD_VERSIONS,
    plaintextJson: snapshotJson,
    nonce: hex(snapshotNonce),
    aad: snapshotAad,
    blob: hex(snapshotBlob),
  },
  recovery: {
    entropy: hex(entropy),
    wordIndices: await wordIndices(entropy),
    words: entropyToMnemonic(entropy, french).split(" "),
    recoveryKey: hex(recoveryKey),
    nonce: hex(envelopeNonce),
    aad: envelopeAad,
    envelope: hex(envelope),
  },
  file: {
    magic: hex(fileMagic),
    plaintext: filePlaintext,
    nonce: hex(fileNonce),
    aad: fileAad,
    file: hex(file),
  },
  pairing: {
    pairingId,
    newDevicePkcs8: hex(newDevice.pkcs8),
    newDevicePublicKey: hex(newDevice.publicKey),
    approverPkcs8: hex(approver.pkcs8),
    approverPublicKey: hex(approver.publicKey),
    shared: hex(shared),
    secret: hex(secret),
    pairingKey: hex(pairingKey),
    nonce: hex(pairingNonce),
    aad: pairingAad,
    sealed: hex(pairingSealed),
    qr,
  },
  ids,
  sha256abc: hex(await sha256(enc.encode("abc"))),
};

console.log(`// Generated by packages/shared/scripts/gen-crypto-vectors.ts with Node ${process.version}
// WebCrypto. Do not edit: change the script and run it again. Hex strings
// are raw bytes; the values are the contract every platform must match byte
// for byte (local-first plan, Global Constraints). The data key is a test
// key: never use it for real data.
export const CRYPTO_VECTORS = ${JSON.stringify(out, null, 2)} as const;`);
