// Pairing by QR code, both sides (local-first design §6.4;
// docs/design/screens/pairing.md), over the relay's pairing routes and the
// crypto lane's seal:
//
// - the new device opens a pairing (`POST pairings`), shows the code made of
//   its id, the device's public key and a fresh 128-bit secret S, then
//   polls until the approving device's answer arrives (read once);
// - the approving phone reads the code, asks _Ajouter « … » à ton Pocket ?_,
//   seals the data key, epoch and roster for it and puts that to the
//   pairing.
//
// The code carries the public key the device registered (`POST devices`)
// when it can, so the approving phone names it by its label. S travels only
// in the code: an answer made without it doesn't open (`tampered`).
import type { ApiClient } from "../api/client";
import type { Device } from "../api/devices";
import { ApiError } from "../api/errors";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import {
  approvePairing,
  decodePairingAnswer,
  encodePairingAnswer,
  finishPairing,
  pairingUrl,
  parsePairingQr,
} from "../crypto/pairing";
import type {
  CryptoProvider,
  Handover,
  KeyHandle,
  PairingStarted,
} from "../crypto/types";

export type PairingApi = Pick<
  ApiClient,
  "pairingsCreate" | "pairingsApprove" | "pairingsPoll"
>;

const SECRET_BYTES = 16;

/** The new device's open pairing: its code, its secret and when it expires. */
export type OpenPairing = PairingStarted & { expiresAt: string };

/**
 * `POST pairings`, then the code, an address on `origin` (the server this
 * device talks to: any scanner opens it). `keyPair` is the device's registered pair
 * (the approving phone names the device by it); a fresh one otherwise.
 */
export async function openPairing(
  p: CryptoProvider,
  api: PairingApi,
  origin: string,
  keyPair?: { publicKey: Uint8Array; privateKey: KeyHandle },
): Promise<OpenPairing> {
  const created = await api.pairingsCreate();
  const pair = keyPair ?? (await p.x25519.generate());
  const secret = p.randomBytes(SECRET_BYTES);
  const qr = pairingUrl(origin, {
    pairingId: created.id,
    publicKey: pair.publicKey,
    secret,
  });
  // The same checks the approving side runs.
  parsePairingQr(qr);
  return {
    pairingId: created.id,
    qr,
    secret,
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    expiresAt: created.expiresAt,
  };
}

export type PairingPoll =
  | { status: "waiting" }
  | { status: "approved"; handover: Handover }
  /** Expired, refused or already read: show a new code. */
  | { status: "gone" };

/**
 * One poll of the pairing. Approved: the handover, opened with S (throws
 * `CryptoError` `tampered` for an answer made without it, `format` for a
 * malformed one). A 404 is `gone`; other failures throw.
 */
export async function pollPairing(
  p: CryptoProvider,
  api: PairingApi,
  started: PairingStarted,
): Promise<PairingPoll> {
  let answer: Awaited<ReturnType<PairingApi["pairingsPoll"]>>;
  try {
    answer = await api.pairingsPoll({ params: { id: started.pairingId } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { status: "gone" };
    }
    throw error;
  }
  if (answer.status === "waiting") return { status: "waiting" };
  const handover = await finishPairing(
    p,
    started,
    decodePairingAnswer(base64urlToBytes(answer.payload)),
  );
  return { status: "approved", handover };
}

/** Whether a scanned text is a Pocket pairing code (else _Ce code n’est pas un code Pocket._). */
export function isPocketCode(text: string): boolean {
  try {
    parsePairingQr(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The new device's label for the dialog: the live device whose registered
 * key is the code's (each device keeps its pair and its code carries it);
 * null when none is (a device registered before it kept its pair): the
 * dialog then names no device rather than guess one.
 */
export function labelForCode(
  qr: string,
  devices: readonly Device[],
  thisDeviceId: string | null,
): string | null {
  const key = bytesToBase64url(parsePairingQr(qr).publicKey);
  const byKey = devices.find(
    (d) => d.revokedAt === null && d.id !== thisDeviceId && d.publicKey === key,
  );
  return byKey?.label ?? null;
}

/** _Ajouter_: seals the handover for the scanned code and puts it to the pairing. */
export async function answerPairing(
  p: CryptoProvider,
  api: PairingApi,
  qr: string,
  handover: Handover,
): Promise<void> {
  const { pairingId } = parsePairingQr(qr);
  const answer = await approvePairing(p, qr, handover);
  await api.pairingsApprove({
    params: { id: pairingId },
    body: { payload: bytesToBase64url(encodePairingAnswer(answer)) },
  });
}
