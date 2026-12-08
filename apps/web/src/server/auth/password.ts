// The owner's password, hashed with scrypt (node:crypto). The hash lives in
// POCKET_PASSWORD_HASH, never in the database (roadmap §2.2). No `server-only`
// import: scripts/set-password.ts runs this file directly with Node.
import {
  randomBytes,
  type ScryptOptions,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

/** 2^15: about 50–100 ms per hash on a small VPS. */
const N = 32768;
const R = 8;
const P = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

/** Bounds a stored hash must respect, so a bad value can't make verification hang or allocate gigabytes. */
const MAX_N = 2 ** 20;
const MAX_R = 32;
const MAX_P = 16;

function derive(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** scrypt needs 128·N·r bytes; leave headroom over Node's 32 MiB default. */
const maxmem = (n: number, r: number) => 256 * n * r;

const b64 = (buf: Buffer) => buf.toString("base64url");

/** `scrypt$N$r$p$salt$hash`, salt and hash in base64url (no `$`, quotes or backslashes). */
export async function hashPassword(password: string): Promise<string> {
  if (!password) throw new Error("The password is empty");
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, KEY_BYTES, {
    N,
    r: R,
    p: P,
    maxmem: maxmem(N, R),
  });
  return ["scrypt", N, R, P, b64(salt), b64(key)].join("$");
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const INTEGER = /^[1-9]\d{0,9}$/;

/** True when `password` matches `stored`. Constant-time compare; false (never a throw) for any malformed hash. */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  try {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const [, nText, rText, pText, saltText, keyText] = parts;
    if (![nText, rText, pText].every((x) => INTEGER.test(x))) return false;
    if (!BASE64URL.test(saltText) || !BASE64URL.test(keyText)) return false;

    const n = Number(nText);
    const r = Number(rText);
    const p = Number(pText);
    if (n < 2 || n > MAX_N || (n & (n - 1)) !== 0) return false;
    if (r > MAX_R || p > MAX_P) return false;

    const salt = Buffer.from(saltText, "base64url");
    const expected = Buffer.from(keyText, "base64url");
    if (salt.length < 8 || expected.length < 16) return false;

    const actual = await derive(password, salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: maxmem(n, r),
    });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
