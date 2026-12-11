// Pairing by QR code: X25519 plus a 128-bit optical secret S (design §6.4).
// Stub until the crypto lane's Task C3.
import type {
  CryptoProvider,
  Handover,
  PairingAnswer,
  PairingStarted,
} from "./types";

/** The new device: a key pair, S, a pairing id, and the QR text. */
export function startPairing(_p: CryptoProvider): Promise<PairingStarted> {
  throw new Error("not implemented");
}

/** The approving device: seals the handover to the QR's key and S (HKDF `pocket/pairing/v1`). */
export function approvePairing(
  _p: CryptoProvider,
  _qr: string,
  _handover: Handover,
): Promise<PairingAnswer> {
  throw new Error("not implemented");
}

/** The new device: opens the answer; throws `CryptoError` `tampered` for an answer made without S. */
export function finishPairing(
  _p: CryptoProvider,
  _started: PairingStarted,
  _answer: PairingAnswer,
): Promise<Handover> {
  throw new Error("not implemented");
}
