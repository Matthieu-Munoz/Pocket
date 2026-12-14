import {
  ApiError,
  type FetchLike,
  googleTokenRequestSchema,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  DELETION_CANCELLED_KEY,
  finishSignIn,
  googleButtonWidth,
  newNonce,
  postGoogleToken,
  takeDeletionCancelled,
} from "./sign-in-flow";

const user = {
  id: "01938a6e-7c1a-7d3e-9f00-1234567890ab",
  name: "Matthieu",
  email: "owner@example.fr",
  pictureUrl: null,
};
const signedIn = {
  client: "web",
  expiresAt: "2027-01-13T10:00:00.000Z",
  user,
  deletionCancelled: false,
};

function answer(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    text: async () => JSON.stringify(body),
  };
}

describe("postGoogleToken: the web posts Google's ID token (local-first plan, wave K)", () => {
  it("sends the token, its nonce and client web as JSON, and reads the session", async () => {
    const fetch = vi.fn<FetchLike>(async () => answer(200, signedIn));
    const result = await postGoogleToken(fetch, {
      idToken: "header.payload.sig",
      nonce: "n".repeat(22),
    });
    expect(result).toEqual(signedIn);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe("/api/auth/google/token");
    expect(init?.method).toBe("POST");
    expect(init?.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init?.body ?? "")).toEqual({
      idToken: "header.payload.sig",
      nonce: "n".repeat(22),
      client: "web",
    });
  });

  it("sends a body the server's request schema takes (client web), through the typed client", async () => {
    const fetch = vi.fn<FetchLike>(async () => answer(200, signedIn));
    await postGoogleToken(fetch, {
      idToken: "header.payload.sig",
      nonce: "n".repeat(22),
    });
    const [, init] = fetch.mock.calls[0] ?? [];
    expect(
      googleTokenRequestSchema.safeParse(JSON.parse(init?.body ?? "")).success,
    ).toBe(true);
    // The typed client checks the body before sending: a short nonce never leaves.
    const refused = await postGoogleToken(fetch, {
      idToken: "t",
      nonce: "short",
    }).catch((e: unknown) => e);
    expect(refused).toMatchObject({ status: 0, code: "invalid" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("turns the server's refusals into ApiErrors with their code", async () => {
    const refused = (status: number, code: string, headers = {}) =>
      postGoogleToken(
        async () => answer(status, { error: { code, message: "m" } }, headers),
        { idToken: "t", nonce: "n".repeat(22) },
      ).catch((e: unknown) => e);
    const closed = await refused(403, "not_allowed");
    expect(closed).toBeInstanceOf(ApiError);
    expect(closed).toMatchObject({ status: 403, code: "not_allowed" });
    expect(
      await refused(429, "rate_limited", { "Retry-After": "120" }),
    ).toMatchObject({
      status: 429,
      retryAfterSeconds: 120,
    });
  });

  it("calls an unreadable answer or no answer a server or network failure", async () => {
    const garbled = await postGoogleToken(
      async () => ({
        ok: false,
        status: 502,
        headers: new Headers(),
        text: async () => "<html>",
      }),
      { idToken: "t", nonce: "n".repeat(22) },
    ).catch((e: unknown) => e);
    expect(garbled).toMatchObject({ status: 502, code: "server" });
    const offline = await postGoogleToken(
      async () => {
        throw new TypeError("Failed to fetch");
      },
      { idToken: "t", nonce: "n".repeat(22) },
    ).catch((e: unknown) => e);
    expect(offline).toMatchObject({ status: 0, code: "network" });
    const odd = await postGoogleToken(async () => answer(200, { nope: 1 }), {
      idToken: "t",
      nonce: "n".repeat(22),
    }).catch((e: unknown) => e);
    expect(odd).toMatchObject({ code: "bad_response" });
  });
});

describe("newNonce", () => {
  it("is fresh, URL-safe and long enough for the server (16+)", () => {
    const a = newNonce();
    const b = newNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{22,}$/);
  });
});

describe("the deletion-cancelled snackbar, carried to the next screen", () => {
  function memory() {
    const items = new Map<string, string>();
    return {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    };
  }

  it("is noted only when the sign-in cancelled a deletion, and read once", () => {
    const storage = memory();
    expect(finishSignIn({ ...signedIn, client: "web" } as never, storage)).toBe(
      false,
    );
    expect(takeDeletionCancelled(storage)).toBe(false);
    expect(
      finishSignIn({ ...signedIn, deletionCancelled: true } as never, storage),
    ).toBe(true);
    expect(storage.getItem(DELETION_CANCELLED_KEY)).toBe("1");
    expect(takeDeletionCancelled(storage)).toBe(true);
    expect(takeDeletionCancelled(storage)).toBe(false);
  });
});

describe("googleButtonWidth", () => {
  it("fills the card, within what Google's button takes (200 to 400 px)", () => {
    expect(googleButtonWidth(336)).toBe(336);
    expect(googleButtonWidth(520)).toBe(400);
    expect(googleButtonWidth(150)).toBe(200);
    expect(googleButtonWidth(0)).toBe(336);
  });
});
