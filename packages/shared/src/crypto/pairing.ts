// Pairing by QR code: X25519 plus a 128-bit optical secret S (design §6.4),
// as the vectors pin it:
//
//   code    = "v1:<pairingId>:<base64url publicKey>:<base64url S>"
//   QR      = "<server's origin>/appareil#" code (owner round 4: any scanner
//             opens it, and what follows # never reaches a server), or
//             "pocket://appareil#" code (the public page's button), or
//             "pocket:pair:" code (the first form, still read; the vectors')
//   key     = HKDF-SHA-256(X25519(ephemeral, publicKey) ‖ S, "pocket/pairing/v1")
//   sealed  = nonce (12) ‖ AES-256-GCM(key, handover, aad) ‖ tag (16)
//   aad     = UTF-8 "pocket/pairing/v1|pairingId"
//   handover = dataKey (32) ‖ UTF-8 JSON { epoch, roster: [{ deviceId, platform, label, publicKey }] }
//   payload (the relay's one blob) = ephemeralPublicKey (32) ‖ sealed
//
// The server opens the pairing (its id) and carries the payload; S and the
// new device's public key travel only optically, so a server that answers
// with a key of its own can't make the answer open (`tampered`).
import { z } from "zod";
import { deviceLabelSchema, devicePlatformSchema } from "../api/devices";
import { publicKeySchema } from "../api/relay";
import { type Id, idSchema } from "../domain/primitives";
import {
  base64urlToBytes,
  bytesToBase64url,
  concatBytes,
  utf8Decode,
  utf8Encode,
} from "./bytes";
import {
  CryptoError,
  type CryptoProvider,
  type Handover,
  type KeyHandle,
  type PairingAnswer,
  type PairingStarted,
} from "./types";

/** The code's page on the web, and its path in a `pocket://` link. */
export const PAIRING_PATH = "/appareil";

const PREFIX = "pocket:pair:v1:";
const VERSION = "v1:";
const INFO = "pocket/pairing/v1";
const SECRET_BYTES = 16;
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

const format = (what: string) => new CryptoError("format", `crypto: ${what}`);

/** What the approving device reads from the QR code. */
export type PairingQr = {
  pairingId: Id;
  publicKey: Uint8Array;
  secret: Uint8Array;
};

/** `localhost` or a private IPv4 address: where a server may answer without TLS (development). */
function isLocalHost(host: string): boolean {
  if (host === "localhost" || host === "[::1]") return true;
  const bytes = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!bytes) return false;
  const [a, b, c, d] = bytes.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  if ([a, b, c, d].some((n) => n > 255)) return false;
  return (
    a === 127 ||
    a === 10 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31)
  );
}

/** What follows `v1:` in any of the code's three forms, or null. */
function codeOf(text: string): string | null {
  if (text.startsWith(PREFIX)) return text.slice(PREFIX.length);
  const hash = text.indexOf("#");
  if (hash < 0 || !text.startsWith(VERSION, hash + 1)) return null;
  const code = text.slice(hash + 1 + VERSION.length);
  const address = text.slice(0, hash);
  // No URL class: the phone's reads a custom scheme its own way.
  const link = /^(https?:|pocket:)\/\/([^/?#@\s]+)(\/[^?]*)?$/i.exec(address);
  if (!link) return null;
  const scheme = (link[1] as string).toLowerCase();
  const host = (link[2] as string).toLowerCase();
  if (scheme === "pocket:") {
    return `/${host}` === PAIRING_PATH && link[3] === undefined ? code : null;
  }
  if (link[3] !== PAIRING_PATH) return null;
  if (scheme === "http:" && !isLocalHost(host.replace(/:\d+$/, "")))
    return null;
  return code;
}

/** The code as an address on the server that made it: `<origin>/appareil#v1:<id>:<key>:<secret>`. */
export function pairingUrl(origin: string, qr: PairingQr): string {
  const at = origin.replace(/\/+$/, "");
  return `${at}${PAIRING_PATH}#${VERSION}${qr.pairingId}:${bytesToBase64url(qr.publicKey)}:${bytesToBase64url(qr.secret)}`;
}

/** The code's parts, from any of its forms; throws `CryptoError` `format` for anything that isn't a Pocket pairing code. */
export function parsePairingQr(text: string): PairingQr {
  const code = codeOf(text);
  if (code === null) throw format("not a pairing code");
  const parts = code.split(":");
  if (parts.length !== 3) throw format("not a pairing code");
  const [id, publicKey, secret] = parts as [string, string, string];
  const pairingId = idSchema.safeParse(id);
  if (!pairingId.success) throw format("pairing id");
  const qrKey = base64urlToBytes(publicKey);
  const qrSecret = base64urlToBytes(secret);
  if (qrKey.length !== KEY_BYTES || qrSecret.length !== SECRET_BYTES) {
    throw format("pairing code");
  }
  return { pairingId: pairingId.data, publicKey: qrKey, secret: qrSecret };
}

/** HKDF-SHA-256 over `X25519(privateKey, peer) ‖ S`, info `pocket/pairing/v1`: the same on both sides. */
export async function pairingKeyOf(
  p: CryptoProvider,
  privateKey: KeyHandle,
  peerPublicKey: Uint8Array,
  secret: Uint8Array,
): Promise<Uint8Array> {
  if (secret.length !== SECRET_BYTES) throw format("secret length");
  const shared = await p.x25519.shared(privateKey, peerPublicKey);
  const ikm = concatBytes(shared, secret);
  try {
    return await p.hkdfSha256(ikm, INFO, 32);
  } finally {
    shared.fill(0);
    ikm.fill(0);
  }
}

const aadOf = (pairingId: Id) => utf8Encode(`${INFO}|${pairingId}`);

/** `nonce ‖ AES-256-GCM(key, plain, aad `pocket/pairing/v1|pairingId`)`, a random nonce. */
export async function sealPairingPayload(
  p: CryptoProvider,
  key: Uint8Array,
  pairingId: Id,
  plain: Uint8Array,
): Promise<Uint8Array> {
  const handle = await p.importKey(key, "aes-gcm");
  const nonce = p.randomBytes(NONCE_BYTES);
  return concatBytes(
    nonce,
    await p.aesGcmSeal(handle, nonce, aadOf(pairingId), plain),
  );
}

/** The reverse; `tampered` for another key or pairing. */
export async function openPairingPayload(
  p: CryptoProvider,
  key: Uint8Array,
  pairingId: Id,
  sealed: Uint8Array,
): Promise<Uint8Array> {
  if (sealed.length < NONCE_BYTES + TAG_BYTES) throw format("too short");
  const handle = await p.importKey(key, "aes-gcm");
  return p.aesGcmOpen(
    handle,
    sealed.subarray(0, NONCE_BYTES),
    aadOf(pairingId),
    sealed.subarray(NONCE_BYTES),
  );
}

/** The relay's one blob: `ephemeralPublicKey ‖ sealed`. */
export function encodePairingAnswer(answer: PairingAnswer): Uint8Array {
  if (answer.ephemeralPublicKey.length !== KEY_BYTES) {
    throw format("public key length");
  }
  return concatBytes(answer.ephemeralPublicKey, answer.sealed);
}

export function decodePairingAnswer(payload: Uint8Array): PairingAnswer {
  if (payload.length < KEY_BYTES + NONCE_BYTES + TAG_BYTES) {
    throw format("too short");
  }
  return {
    ephemeralPublicKey: payload.slice(0, KEY_BYTES),
    sealed: payload.slice(KEY_BYTES),
  };
}

/** The handover's JSON part (the data key travels as raw bytes before it). */
const handoverSchema = z.object({
  epoch: z.number().int().min(1),
  roster: z.array(
    z.object({
      deviceId: idSchema,
      platform: devicePlatformSchema,
      label: deviceLabelSchema,
      publicKey: publicKeySchema,
    }),
  ),
});

/**
 * The handover's bytes. Checked against the same schema `decodeHandover`
 * reads with (Phase 7, S3): the approving device never seals an epoch or a
 * roster entry (a server-sent device list among them) the new device would
 * refuse, so a bad roster fails here, before anything leaves the phone.
 */
function encodeHandover(handover: Handover): Uint8Array {
  if (handover.dataKey.length !== KEY_BYTES) throw format("data key length");
  const parsed = handoverSchema.safeParse({
    epoch: handover.epoch,
    roster: handover.roster.map((d) => ({
      deviceId: d.deviceId,
      platform: d.platform,
      label: d.label,
      publicKey: bytesToBase64url(d.publicKey),
    })),
  });
  if (!parsed.success) throw format("handover");
  return concatBytes(handover.dataKey, utf8Encode(JSON.stringify(parsed.data)));
}

function decodeHandover(plain: Uint8Array): Handover {
  if (plain.length <= KEY_BYTES) throw format("handover");
  let json: unknown;
  try {
    json = JSON.parse(utf8Decode(plain.subarray(KEY_BYTES)));
  } catch {
    throw format("handover");
  }
  const parsed = handoverSchema.safeParse(json);
  if (!parsed.success) throw format("handover");
  return {
    dataKey: plain.slice(0, KEY_BYTES),
    epoch: parsed.data.epoch,
    roster: parsed.data.roster.map((d) => ({
      deviceId: d.deviceId,
      platform: d.platform,
      label: d.label,
      publicKey: base64urlToBytes(d.publicKey),
    })),
  };
}

/**
 * The new device, once `POST pairings` has given the pairing's id: a key
 * pair, S, and the QR text. Kept in memory only, until it finishes.
 */
export async function startPairing(
  p: CryptoProvider,
  pairingId: Id,
): Promise<PairingStarted> {
  if (!idSchema.safeParse(pairingId).success) throw format("pairing id");
  const { publicKey, privateKey } = await p.x25519.generate();
  const secret = p.randomBytes(SECRET_BYTES);
  const qr = `${PREFIX}${pairingId}:${bytesToBase64url(publicKey)}:${bytesToBase64url(secret)}`;
  return { pairingId, qr, secret, privateKey, publicKey };
}

/**
 * The approving device: seals the handover (data key, epoch, roster) to the
 * QR's key and S with an ephemeral key pair, fresh unless one is given (the
 * vectors' fixed key).
 */
export async function approvePairing(
  p: CryptoProvider,
  qr: string,
  handover: Handover,
  ephemeral?: { publicKey: Uint8Array; privateKey: KeyHandle },
): Promise<PairingAnswer> {
  const code = parsePairingQr(qr);
  const own = ephemeral ?? (await p.x25519.generate());
  const key = await pairingKeyOf(
    p,
    own.privateKey,
    code.publicKey,
    code.secret,
  );
  const plain = encodeHandover(handover);
  try {
    const sealed = await sealPairingPayload(p, key, code.pairingId, plain);
    return { ephemeralPublicKey: own.publicKey, sealed };
  } finally {
    key.fill(0);
    plain.fill(0);
  }
}

/** The new device: opens the answer; throws `CryptoError` `tampered` for an answer made without S. */
export async function finishPairing(
  p: CryptoProvider,
  started: PairingStarted,
  answer: PairingAnswer,
): Promise<Handover> {
  const key = await pairingKeyOf(
    p,
    started.privateKey,
    answer.ephemeralPublicKey,
    started.secret,
  );
  try {
    const plain = await openPairingPayload(
      p,
      key,
      started.pairingId,
      answer.sealed,
    );
    return decodeHandover(plain);
  } finally {
    key.fill(0);
  }
}
