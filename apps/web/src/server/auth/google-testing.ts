// For tests (never imported by app code): a local RSA key pair standing in
// for Google's, ID tokens signed with it, and the JWKS response that serves
// its public half.
import { generateKeyPairSync, type KeyObject, sign } from "node:crypto";

export const TEST_WEB_CLIENT_ID = "web-client.apps.googleusercontent.com";
export const TEST_ANDROID_RELEASE_ID =
  "android-release.apps.googleusercontent.com";
export const TEST_ANDROID_DEBUG_ID = "android-debug.apps.googleusercontent.com";
export const TEST_NONCE = "nonce-0123456789abcdef";

export type TestGoogleKey = {
  kid: string;
  privateKey: KeyObject;
  /** The public key as Google's JWKS lists it. */
  jwk: JsonWebKey & { kid: string; alg: "RS256"; use: "sig" };
};

export function testGoogleKey(kid = "test-key-1"): TestGoogleKey {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: "jwk" });
  return {
    kid,
    privateKey,
    jwk: { ...jwk, kid, alg: "RS256", use: "sig" },
  };
}

const b64url = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");

/** Google's JWKS body for these keys. */
export function jwksBody(...keys: TestGoogleKey[]): { keys: JsonWebKey[] } {
  return { keys: keys.map((k) => k.jwk) };
}

/** Claims of a valid Android sign-in at `now`, overridable one by one. */
export function googleClaims(
  now: Date,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const seconds = Math.floor(now.getTime() / 1000);
  return {
    iss: "https://accounts.google.com",
    aud: TEST_WEB_CLIENT_ID,
    azp: TEST_ANDROID_RELEASE_ID,
    sub: "110000000000000000001",
    email: "owner@example.fr",
    email_verified: true,
    name: "Matthieu",
    picture: "https://lh3.googleusercontent.com/a/photo",
    nonce: TEST_NONCE,
    iat: seconds - 10,
    exp: seconds + 3600,
    ...overrides,
  };
}

/** A compact JWS signed with `key` (RS256 unless `header.alg` says otherwise). */
export function signIdToken(
  key: TestGoogleKey,
  claims: Record<string, unknown>,
  header: Record<string, unknown> = {},
): string {
  const head = b64url(
    JSON.stringify({ alg: "RS256", kid: key.kid, typ: "JWT", ...header }),
  );
  const body = b64url(JSON.stringify(claims));
  const signature = sign(
    "RSA-SHA256",
    Buffer.from(`${head}.${body}`),
    key.privateKey,
  );
  return `${head}.${body}.${b64url(signature)}`;
}
