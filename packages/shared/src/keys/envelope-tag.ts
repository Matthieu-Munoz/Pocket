// The precondition of `PUT keys/envelope` (`replaces`): a tag of the
// envelope a device means to replace, so a new phrase never overwrites one
// another device put up meanwhile. The SHA-256 of the envelope's bytes, in
// base64url (43 characters); the server and every client compute it alike.
import { sha256 } from "@noble/hashes/sha2.js";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";

/** The tag of the envelope whose `blob` (base64url) is given. */
export function envelopeTag(blob: string): string {
  return bytesToBase64url(sha256(base64urlToBytes(blob)));
}

/** What the server keeps of a relay proof (`PocketKeys.proof`): its SHA-256, base64url. */
export function keyVerifier(proof: string): string {
  return bytesToBase64url(sha256(base64urlToBytes(proof)));
}
