// Google ID tokens (accounts plan, Task A1): signature, issuer, audience,
// authorized party, expiry, verified email and nonce, against a local key.
import { describe, expect, it, vi } from "vitest";
import {
  GoogleUnavailable,
  InvalidGoogleToken,
  remoteGoogleKeys,
  staticGoogleKeys,
  verifyGoogleIdToken,
} from "./google";
import {
  googleClaims,
  jwksBody,
  signIdToken,
  TEST_ANDROID_DEBUG_ID,
  TEST_ANDROID_RELEASE_ID,
  TEST_NONCE,
  TEST_WEB_CLIENT_ID,
  testGoogleKey,
} from "./google-testing";

const NOW = new Date("2026-12-12T09:00:00Z");
const key = testGoogleKey("k1");
const other = testGoogleKey("k1"); // same kid, different key: a forged signature
const keys = staticGoogleKeys(jwksBody(key));

const android = {
  audience: TEST_WEB_CLIENT_ID,
  authorizedParties: [TEST_ANDROID_RELEASE_ID, TEST_ANDROID_DEBUG_ID],
  nonce: TEST_NONCE,
  now: NOW,
  keys,
};

const verify = (token: string, opts: Partial<typeof android> = {}) =>
  verifyGoogleIdToken(token, { ...android, ...opts });

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof InvalidGoogleToken) return error.reason;
    throw error;
  }
  throw new Error("expected InvalidGoogleToken");
}

describe("verifyGoogleIdToken", () => {
  it("returns the claims of a valid token", async () => {
    const token = signIdToken(key, googleClaims(NOW));
    expect(await verify(token)).toEqual({
      sub: "110000000000000000001",
      email: "owner@example.fr",
      name: "Matthieu",
      picture: "https://lh3.googleusercontent.com/a/photo",
    });
  });

  it("accepts both issuers' spellings", async () => {
    const token = signIdToken(
      key,
      googleClaims(NOW, { iss: "accounts.google.com" }),
    );
    expect((await verify(token)).sub).toBe("110000000000000000001");
  });

  it("falls back to the email for the name and to null for the picture", async () => {
    const token = signIdToken(
      key,
      googleClaims(NOW, { name: undefined, picture: undefined }),
    );
    expect(await verify(token)).toMatchObject({
      name: "owner@example.fr",
      picture: null,
    });
  });

  it("accepts the Android token from the release and debug client ids only", async () => {
    const debug = signIdToken(
      key,
      googleClaims(NOW, { azp: TEST_ANDROID_DEBUG_ID }),
    );
    expect((await verify(debug)).sub).toBe("110000000000000000001");
    const stranger = signIdToken(
      key,
      googleClaims(NOW, { azp: "someone-else.apps.googleusercontent.com" }),
    );
    expect(await reason(verify(stranger))).toBe("azp");
    const web = signIdToken(
      key,
      googleClaims(NOW, { azp: TEST_WEB_CLIENT_ID }),
    );
    expect(await reason(verify(web))).toBe("azp");
    const none = signIdToken(key, googleClaims(NOW, { azp: undefined }));
    expect(await reason(verify(none))).toBe("azp");
  });

  it("refuses a wrong audience", async () => {
    const token = signIdToken(
      key,
      googleClaims(NOW, { aud: "another-app.apps.googleusercontent.com" }),
    );
    expect(await reason(verify(token))).toBe("aud");
    const list = signIdToken(
      key,
      googleClaims(NOW, { aud: [TEST_WEB_CLIENT_ID, "x"] }),
    );
    expect(await reason(verify(list))).toBe("aud");
  });

  it("refuses a wrong issuer", async () => {
    const token = signIdToken(
      key,
      googleClaims(NOW, { iss: "https://evil.example" }),
    );
    expect(await reason(verify(token))).toBe("iss");
  });

  it("refuses an expired token", async () => {
    const seconds = Math.floor(NOW.getTime() / 1000);
    const token = signIdToken(key, googleClaims(NOW, { exp: seconds }));
    expect(await reason(verify(token))).toBe("exp");
    const noExp = signIdToken(key, googleClaims(NOW, { exp: undefined }));
    expect(await reason(verify(noExp))).toBe("exp");
  });

  it("refuses an email Google hasn't verified", async () => {
    for (const value of [false, "true", undefined]) {
      const token = signIdToken(
        key,
        googleClaims(NOW, { email_verified: value }),
      );
      expect(await reason(verify(token))).toBe("email_verified");
    }
  });

  it("refuses a nonce mismatch, and a missing nonce when one was sent", async () => {
    const wrong = signIdToken(
      key,
      googleClaims(NOW, { nonce: "another-nonce-0123456789" }),
    );
    expect(await reason(verify(wrong))).toBe("nonce");
    const missing = signIdToken(key, googleClaims(NOW, { nonce: undefined }));
    expect(await reason(verify(missing))).toBe("nonce");
    // Without an expected nonce, none is checked.
    expect((await verify(missing, { nonce: undefined })).sub).toBeTruthy();
  });

  it("refuses a bad signature, an unknown key and another algorithm", async () => {
    const forged = signIdToken(other, googleClaims(NOW));
    expect(await reason(verify(forged))).toBe("signature");

    const unknown = signIdToken(testGoogleKey("k2"), googleClaims(NOW));
    expect(await reason(verify(unknown))).toBe("kid");

    const [head, body] = signIdToken(key, googleClaims(NOW)).split(".");
    const none = `${Buffer.from(JSON.stringify({ alg: "none", kid: "k1" })).toString("base64url")}.${body}.`;
    expect(await reason(verify(none))).toBe("alg");
    const hs = signIdToken(key, googleClaims(NOW), { alg: "HS256" });
    expect(await reason(verify(hs))).toBe("alg");

    // A changed payload under the original signature.
    const tampered = signIdToken(key, googleClaims(NOW)).split(".");
    const claims = { ...googleClaims(NOW), email: "attacker@example.fr" };
    const swapped = `${head}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${tampered[2]}`;
    expect(await reason(verify(swapped))).toBe("signature");
  });

  it("refuses what isn't a token", async () => {
    for (const token of ["", "a.b", "a.b.c.d", "!!.!!.!!", "e30.e30.e30"]) {
      expect(await reason(verify(token))).toMatch(/^(format|alg)$/);
    }
  });

  it("refuses a token without a subject or an email", async () => {
    const noSub = signIdToken(key, googleClaims(NOW, { sub: undefined }));
    expect(await reason(verify(noSub))).toBe("claims");
    const noEmail = signIdToken(key, googleClaims(NOW, { email: undefined }));
    expect(await reason(verify(noEmail))).toBe("claims");
  });
});

describe("remoteGoogleKeys", () => {
  const okResponse = (body: unknown, maxAge = 600) =>
    new Response(JSON.stringify(body), {
      headers: {
        "content-type": "application/json",
        "cache-control": `public, max-age=${maxAge}, must-revalidate`,
      },
    });

  it("fetches Google's JWKS once and keeps it for its max-age", async () => {
    let clock = NOW.getTime();
    const fetch = vi.fn(async () => okResponse(jwksBody(key), 600));
    const source = remoteGoogleKeys({ fetch, now: () => clock });
    const token = signIdToken(key, googleClaims(NOW));

    await verify(token, { keys: source });
    await verify(token, { keys: source });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      "https://www.googleapis.com/oauth2/v3/certs",
      { signal: expect.any(AbortSignal) },
    );

    clock += 601_000;
    await verify(token, { keys: source });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refetches once for a key it doesn't know (Google rotated)", async () => {
    const rotated = testGoogleKey("k2");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(okResponse(jwksBody(key)))
      .mockResolvedValue(okResponse(jwksBody(key, rotated)));
    const source = remoteGoogleKeys({ fetch, now: () => NOW.getTime() });

    await verify(signIdToken(key, googleClaims(NOW)), { keys: source });
    await verify(signIdToken(rotated, googleClaims(NOW)), { keys: source });
    expect(fetch).toHaveBeenCalledTimes(2);

    // A kid nobody serves doesn't make every request refetch.
    const stranger = signIdToken(testGoogleKey("k3"), googleClaims(NOW));
    expect(await reason(verify(stranger, { keys: source }))).toBe("kid");
    expect(await reason(verify(stranger, { keys: source }))).toBe("kid");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("throws GoogleUnavailable when Google can't be reached", async () => {
    const token = signIdToken(key, googleClaims(NOW));
    const down = remoteGoogleKeys({
      fetch: vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    });
    await expect(verify(token, { keys: down })).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );
    const error500 = remoteGoogleKeys({
      fetch: vi.fn(async () => new Response("oops", { status: 503 })),
    });
    await expect(verify(token, { keys: error500 })).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );
  });

  it("gives up on a fetch that hangs after timeoutMs, aborting it", async () => {
    const token = signIdToken(key, googleClaims(NOW));
    let signal: AbortSignal | undefined;
    const hung = remoteGoogleKeys({
      timeoutMs: 50,
      fetch: vi.fn(
        (_url: string, init?: { signal?: AbortSignal }) =>
          new Promise<Response>(() => {
            signal = init?.signal;
          }),
      ),
    });
    await expect(verify(token, { keys: hung })).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );
    expect(signal?.aborted).toBe(true);
  });

  it("gives up on a body that hangs after timeoutMs", async () => {
    const token = signIdToken(key, googleClaims(NOW));
    const hung = remoteGoogleKeys({
      timeoutMs: 50,
      fetch: vi.fn(
        async () => new Response(new ReadableStream({ start() {} })),
      ),
    });
    await expect(verify(token, { keys: hung })).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );
  });
});
