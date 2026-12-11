// Google ID tokens (accounts plan, Task A1; local-first plan, Task A1). Both
// apps post the ID token Google gave them (Credential Manager on Android,
// Google's button on the web): there is no code exchange and no client
// secret. The token is an RS256 JWS checked against Google's published keys
// with node:crypto, so the server needs no JWT library.
import { createPublicKey, type KeyObject, verify } from "node:crypto";

export type GoogleClaims = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};

/** Why a token was refused (for tests and logs; never shown to anyone). */
export type InvalidReason =
  | "format"
  | "alg"
  | "kid"
  | "signature"
  | "iss"
  | "aud"
  | "azp"
  | "exp"
  | "email_verified"
  | "nonce"
  | "claims";

export class InvalidGoogleToken extends Error {
  readonly reason: InvalidReason;
  constructor(reason: InvalidReason) {
    super(`Invalid Google ID token (${reason})`);
    this.name = "InvalidGoogleToken";
    this.reason = reason;
  }
}

/** Google's keys couldn't be fetched: not the token's fault. */
export class GoogleUnavailable extends Error {
  constructor(cause?: unknown) {
    super("Google's signing keys are unavailable", { cause });
    this.name = "GoogleUnavailable";
  }
}

/** The public key for a token's `kid`, or null when Google doesn't list it. */
export type GoogleKeySource = (kid: string) => Promise<KeyObject | null>;

const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

type Jwks = { keys: Array<JsonWebKey & { kid?: string }> };

function keyMap(jwks: Jwks): Map<string, KeyObject> {
  const map = new Map<string, KeyObject>();
  for (const jwk of jwks.keys ?? []) {
    if (typeof jwk.kid !== "string" || jwk.kty !== "RSA") continue;
    try {
      map.set(jwk.kid, createPublicKey({ key: jwk, format: "jwk" }));
    } catch {
      // A key node can't read can't have signed anything we accept.
    }
  }
  return map;
}

/** A fixed set of keys (tests, or a pinned copy). */
export function staticGoogleKeys(jwks: Jwks): GoogleKeySource {
  const map = keyMap(jwks);
  return async (kid) => map.get(kid) ?? null;
}

const DEFAULT_MAX_AGE_MS = 60 * 60 * 1000;
/**
 * A fetch of Google's keys gives up after this long (GoogleUnavailable, 500),
 * so a stalled Google never holds a sign-in open.
 */
export const JWKS_TIMEOUT_MS = 5000;
/** A `kid` we don't know triggers a refetch at most this often. */
const UNKNOWN_KID_REFETCH_MS = 60 * 1000;

function maxAgeMs(response: Response): number {
  const match = /max-age=(\d+)/i.exec(
    response.headers.get("cache-control") ?? "",
  );
  return match ? Number(match[1]) * 1000 : DEFAULT_MAX_AGE_MS;
}

/**
 * Google's published keys, fetched on first use and kept for the response's
 * `max-age`. A token signed by a key not in the cached set refetches once
 * (Google rotates its keys), at most once a minute.
 */
export function remoteGoogleKeys(
  options: {
    url?: string;
    fetch?: (url: string, init: { signal: AbortSignal }) => Promise<Response>;
    now?: () => number;
    /** How long one fetch of the keys, body included, may take. */
    timeoutMs?: number;
  } = {},
): GoogleKeySource {
  const url = options.url ?? GOOGLE_JWKS_URL;
  const get = options.fetch ?? ((u, init) => fetch(u, init));
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? JWKS_TIMEOUT_MS;
  let cache: { keys: Map<string, KeyObject>; expiresAt: number } | null = null;
  let lastUnknownRefetch = Number.NEGATIVE_INFINITY;

  async function load(): Promise<Map<string, KeyObject>> {
    const signal = AbortSignal.timeout(timeoutMs);
    // Settles on the timeout even when the fetch ignores its signal.
    const timedOut = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
    });
    timedOut.catch(() => {});
    let response: Response;
    try {
      response = await Promise.race([get(url, { signal }), timedOut]);
    } catch (error) {
      throw new GoogleUnavailable(error);
    }
    if (!response.ok) {
      throw new GoogleUnavailable(`JWKS answered ${response.status}`);
    }
    let body: Jwks;
    try {
      body = (await Promise.race([response.json(), timedOut])) as Jwks;
    } catch (error) {
      throw new GoogleUnavailable(error);
    }
    cache = { keys: keyMap(body), expiresAt: now() + maxAgeMs(response) };
    return cache.keys;
  }

  return async (kid) => {
    const keys = cache && cache.expiresAt > now() ? cache.keys : await load();
    const found = keys.get(kid);
    if (found) return found;
    if (now() - lastUnknownRefetch < UNKNOWN_KID_REFETCH_MS) return null;
    lastUnknownRefetch = now();
    return (await load()).get(kid) ?? null;
  };
}

let defaultKeys: GoogleKeySource | undefined;
/** The process-wide cached source for Google's real keys. */
export function googleKeys(): GoogleKeySource {
  defaultKeys ??= remoteGoogleKeys();
  return defaultKeys;
}

/** Tests only: forget the cached keys, so the next sign-in fetches them. */
export function resetGoogleKeys(): void {
  defaultKeys = undefined;
}

function decodePart(part: string | undefined): Record<string, unknown> {
  if (!part || !/^[A-Za-z0-9_-]+$/.test(part)) {
    throw new InvalidGoogleToken("format");
  }
  try {
    const value: unknown = JSON.parse(
      Buffer.from(part, "base64url").toString("utf8"),
    );
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {}
  throw new InvalidGoogleToken("format");
}

export type VerifyOptions = {
  /** The accepted `aud` value(s): Pocket's web client id. */
  audience: string | readonly string[];
  /**
   * When set, `azp` (the client that asked Google) must be one of these: the
   * Android release and debug client ids for the phone, the web client for
   * the web.
   */
  authorizedParties?: readonly string[];
  /** The nonce the client asked Google to sign in; checked when given. */
  nonce?: string;
  now?: Date;
  keys?: GoogleKeySource;
};

/**
 * The claims of a valid Google ID token. Throws `InvalidGoogleToken` for any
 * failed check and `GoogleUnavailable` when Google's keys can't be fetched.
 */
export async function verifyGoogleIdToken(
  idToken: string,
  options: VerifyOptions,
): Promise<GoogleClaims> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new InvalidGoogleToken("format");
  const [head, body, signature] = parts as [string, string, string];
  const header = decodePart(head);
  if (header.alg !== "RS256") throw new InvalidGoogleToken("alg");
  if (typeof header.kid !== "string") throw new InvalidGoogleToken("kid");
  if (!/^[A-Za-z0-9_-]+$/.test(signature)) {
    throw new InvalidGoogleToken("format");
  }
  const claims = decodePart(body);

  const key = await (options.keys ?? googleKeys())(header.kid);
  if (!key) throw new InvalidGoogleToken("kid");
  const valid = verify(
    "RSA-SHA256",
    Buffer.from(`${head}.${body}`),
    key,
    Buffer.from(signature, "base64url"),
  );
  if (!valid) throw new InvalidGoogleToken("signature");

  if (typeof claims.iss !== "string" || !ISSUERS.has(claims.iss)) {
    throw new InvalidGoogleToken("iss");
  }
  const audiences =
    typeof options.audience === "string"
      ? [options.audience]
      : options.audience;
  if (typeof claims.aud !== "string" || !audiences.includes(claims.aud)) {
    throw new InvalidGoogleToken("aud");
  }
  if (
    options.authorizedParties &&
    (typeof claims.azp !== "string" ||
      !options.authorizedParties.includes(claims.azp))
  ) {
    throw new InvalidGoogleToken("azp");
  }
  const now = (options.now ?? new Date()).getTime();
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) {
    throw new InvalidGoogleToken("exp");
  }
  if (claims.email_verified !== true) {
    throw new InvalidGoogleToken("email_verified");
  }
  if (options.nonce !== undefined && claims.nonce !== options.nonce) {
    throw new InvalidGoogleToken("nonce");
  }
  const { sub, email, name, picture } = claims;
  if (typeof sub !== "string" || !sub || typeof email !== "string" || !email) {
    throw new InvalidGoogleToken("claims");
  }
  return {
    sub,
    email,
    name: typeof name === "string" && name.trim() ? name : email,
    picture: typeof picture === "string" && picture ? picture : null,
  };
}
