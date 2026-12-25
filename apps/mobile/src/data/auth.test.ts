// The session on Android (local-first plan, Tasks MA1–MA2; design §8.5): a
// token in secure storage, the signed-in user kept next to it as the local
// data's owner. A session is needed to sync and for account actions, never to
// use the budget: when it expires the app keeps working on its local data.
import {
  ApiError,
  type Id,
  type SignInResponse,
  type User,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { CleanupAfterWipeError } from "./local-store/cleanup-error";

vi.mock("expo-secure-store", () => ({}));
vi.mock("expo-crypto", () => ({}));
vi.mock("../../modules/google-sign-in", () => ({
  signInWithGoogle: vi.fn(),
  clearGoogleCredential: vi.fn(),
}));

const {
  createAuth,
  devSignInAvailable,
  hasSession,
  isConfirmWord,
  needsTypedConfirmation,
  nonceFrom,
  planSignOut,
  routeFor,
  revokedRoute,
  SignOutNeedsConfirmation,
  UNBOUND_LOCAL_DATA,
} = await import("./auth");
type LocalDataPort = import("./auth").LocalDataPort;
type AuthDeps = import("./auth").AuthDeps;
type SignOutPlan = import("./auth").SignOutPlan;

const OWNER: User = {
  id: "00000000-0000-4000-8000-000000000001" as Id,
  name: "Matthieu",
  email: "owner@example.test",
  pictureUrl: null,
};
const OTHER: User = {
  ...OWNER,
  id: "00000000-0000-4000-8000-000000000002" as Id,
  email: "other@example.test",
};

function vault(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    get: async (key: string) => items.get(key) ?? null,
    set: async (key: string, value: string) => {
      items.set(key, value);
    },
    delete: async (key: string) => {
      items.delete(key);
    },
  };
}

function signedInAs(user: User, extra: Partial<SignInResponse> = {}) {
  return {
    client: "mobile" as const,
    token: `token-${user.id.slice(-1)}`,
    expiresAt: "2027-12-14T00:00:00.000Z",
    user,
    deletionCancelled: false,
    ...extra,
  };
}

/** A bound store with nothing unsent, sync on, whose wipe succeeds. */
function port(over: Partial<LocalDataPort> = {}): LocalDataPort {
  return {
    unsent: async () => 0,
    push: async () => {},
    mode: async () => ({ syncMode: "cloud", dataHome: false }),
    wipe: async () => {},
    ...over,
  };
}

function setup(
  options: {
    stored?: Record<string, string>;
    answer?: SignInResponse | ApiError;
    google?: AuthDeps["google"];
    local?: LocalDataPort;
    deleteError?: ApiError;
    logoutAllError?: ApiError;
    session?: ApiError | User;
  } = {},
) {
  const store = vault(options.stored);
  const calls: { route: string; token: string | null; body?: unknown }[] = [];
  const answer = options.answer ?? signedInAs(OWNER);
  const local = options.local ?? port();
  const client = (token: string | null) => ({
    authGoogleToken: async ({ body }: { body: unknown }) => {
      calls.push({ route: "authGoogleToken", token, body });
      if (answer instanceof ApiError) throw answer;
      return answer;
    },
    authDev: async ({ body }: { body: unknown }) => {
      calls.push({ route: "authDev", token, body });
      if (answer instanceof ApiError) throw answer;
      return answer;
    },
    authLogout: async () => {
      calls.push({ route: "authLogout", token });
      return { ok: true as const };
    },
    authLogoutAll: async () => {
      calls.push({ route: "authLogoutAll", token });
      if (options.logoutAllError) throw options.logoutAllError;
      return { ok: true as const };
    },
    authSession: async () => {
      calls.push({ route: "authSession", token });
      const session = options.session ?? OWNER;
      if (session instanceof ApiError) throw session;
      return {
        client: "mobile" as const,
        expiresAt: "2027-12-14T00:00:00.000Z",
        user: session,
        deviceId: null,
      };
    },
    meDelete: async () => {
      calls.push({ route: "meDelete", token });
      if (options.deleteError) throw options.deleteError;
      return { ok: true as const };
    },
  });
  const forgotGoogle = vi.fn(async () => {});
  const auth = createAuth({
    vault: store,
    client,
    google:
      options.google ?? (async () => ({ idToken: "google-id-token" }) as const),
    nonce: () => "n".repeat(43),
    webClientId: "web-client.apps.googleusercontent.com",
    forgetGoogle: forgotGoogle,
    local: () => local,
  });
  return { auth, store, calls, forgotGoogle };
}

const STORED_OWNER = {
  "pocket.session-token": "token-1",
  "pocket.session-user": JSON.stringify(OWNER),
};

describe("Restoring the session at launch", () => {
  it("is signed out with nothing stored: the sign-in screen", async () => {
    const { auth } = setup();
    expect(auth.getState()).toEqual({ status: "loading" });
    await auth.restore();
    expect(auth.getState()).toEqual({ status: "signedOut" });
    expect(routeFor(auth.getState())).toBe("signIn");
  });

  it("is signed in with a token and its user", async () => {
    const { auth } = setup({ stored: STORED_OWNER });
    await auth.restore();
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
    expect(await auth.getToken()).toBe("token-1");
    expect(routeFor(auth.getState())).toBe("app");
  });

  it("is expired with the user but no token, and the app still opens", async () => {
    const { auth } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
    });
    await auth.restore();
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(await auth.getToken()).toBeNull();
    expect(routeFor(auth.getState())).toBe("app");
  });

  it("keeps the app (never the sign-in screen) while still reading", () => {
    expect(routeFor({ status: "loading" })).toBe("app");
  });

  // The keys at launch ask the relay (`GET me`) only for someone signed in:
  // while the session is read, nobody is yet (no 401 before the sign-in).
  it("has a session once a user is there, signed in or expired, not while reading", () => {
    expect(hasSession({ status: "loading" })).toBe(false);
    expect(hasSession({ status: "signedOut" })).toBe(false);
    expect(hasSession({ status: "signedIn", user: OWNER })).toBe(true);
    expect(hasSession({ status: "expired", user: OWNER })).toBe(true);
  });

  it("treats an unreadable user as no user", async () => {
    const { auth } = setup({
      stored: { "pocket.session-token": "t", "pocket.session-user": "{oops" },
    });
    await auth.restore();
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });
});

describe("Signing in with Google (Credential Manager's ID token)", () => {
  it("posts the ID token with its nonce, keeps the token and the user", async () => {
    const { auth, store, calls } = setup();
    await auth.restore();
    const result = await auth.signInWithGoogle();
    expect(result).toEqual({ ok: true, user: OWNER, deletionCancelled: false });
    expect(calls).toEqual([
      {
        route: "authGoogleToken",
        token: null,
        body: {
          idToken: "google-id-token",
          nonce: "n".repeat(43),
          client: "mobile",
        },
      },
    ]);
    expect(store.items.get("pocket.session-token")).toBe("token-1");
    expect(JSON.parse(store.items.get("pocket.session-user") ?? "")).toEqual(
      OWNER,
    );
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
  });

  it("says when the sign-in cancelled a pending deletion", async () => {
    const { auth } = setup({
      answer: signedInAs(OWNER, { deletionCancelled: true }),
    });
    await auth.restore();
    expect(await auth.signInWithGoogle()).toMatchObject({
      ok: true,
      deletionCancelled: true,
    });
  });

  it("stays signed out when the person closes Google's sheet", async () => {
    const { auth, calls } = setup({
      google: async () => ({ cancelled: true }) as const,
    });
    await auth.restore();
    expect(await auth.signInWithGoogle()).toEqual({
      ok: false,
      reason: "cancelled",
    });
    expect(calls).toEqual([]);
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });

  it("reports Google failing as Google, not as the server", async () => {
    const { auth } = setup({
      google: async () => {
        throw new Error("no network");
      },
    });
    await auth.restore();
    expect(await auth.signInWithGoogle()).toEqual({
      ok: false,
      reason: "google",
    });
  });

  it("reports a phone without a Google account apart (Credential Manager's ERR_NO_CREDENTIAL)", async () => {
    const { auth } = setup({
      google: async () => {
        throw Object.assign(new Error("No credential"), {
          code: "ERR_NO_CREDENTIAL",
        });
      },
    });
    await auth.restore();
    expect(await auth.signInWithGoogle()).toEqual({
      ok: false,
      reason: "noAccount",
    });
  });

  it("reports the server's refusal (allowlist, full, offline) with its error", async () => {
    for (const error of [
      new ApiError(
        403,
        "not_allowed",
        "Pocket n’accepte pas encore de nouveaux comptes.",
      ),
      new ApiError(
        403,
        "full",
        "Pocket est complet pour le moment. Réessaie plus tard.",
      ),
      new ApiError(
        0,
        "network",
        "Pocket ne répond pas. Réessaie dans un moment.",
      ),
    ]) {
      const { auth, store } = setup({ answer: error });
      await auth.restore();
      expect(await auth.signInWithGoogle()).toEqual({
        ok: false,
        reason: "server",
        error,
      });
      expect(store.items.size).toBe(0);
      expect(auth.getState()).toEqual({ status: "signedOut" });
    }
  });

  it("signs the same account back in after expiry: the session is back, the data kept", async () => {
    const wipe = vi.fn(async () => {});
    const { auth } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
      local: port({ wipe }),
    });
    await auth.restore();
    const seen: string[] = [];
    auth.subscribe((s) => seen.push(s.status));
    expect(await auth.signInWithGoogle()).toMatchObject({ ok: true });
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
    expect(seen).toEqual(["signedIn"]);
    expect(wipe).not.toHaveBeenCalled();
  });

  it("refuses another Google account while this phone holds the first one's data", async () => {
    const wipe = vi.fn(async () => {});
    const { auth, store, calls } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
      answer: signedInAs(OTHER),
      local: port({ wipe }),
    });
    await auth.restore();
    expect(await auth.signInWithGoogle()).toEqual({
      ok: false,
      reason: "otherAccount",
    });
    // The other account's new session is dropped on the server too.
    expect(calls.map((c) => [c.route, c.token])).toEqual([
      ["authGoogleToken", null],
      ["authLogout", "token-2"],
    ]);
    expect(store.items.get("pocket.session-token")).toBeUndefined();
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(wipe).not.toHaveBeenCalled();
  });

  it("signs in through the dev door with an email (dev builds only)", async () => {
    const { auth, calls } = setup();
    await auth.restore();
    expect(await auth.signInDev("dev@example.test")).toMatchObject({
      ok: true,
    });
    expect(calls[0]).toEqual({
      route: "authDev",
      token: null,
      body: { email: "dev@example.test", client: "mobile" },
    });
  });
});

describe("The dev sign-in door", () => {
  it("is absent from release builds", () => {
    expect(devSignInAvailable(false)).toBe(false);
  });
  it("shows in dev builds", () => {
    expect(devSignInAvailable(true)).toBe(true);
  });
});

describe("A 401 from any call", () => {
  it("device_revoked: this phone was removed from the Pocket; the session ends and the app goes to /revoked, not the expired-session path", async () => {
    const { auth } = setup({ stored: STORED_OWNER });
    await auth.restore();
    auth.unauthorized("device_revoked");
    expect(auth.getState()).toEqual({
      status: "expired",
      user: OWNER,
      revoked: true,
    });
    expect(await auth.getToken()).toBeNull();
    expect(revokedRoute(auth.getState())).toBe("/revoked");
  });

  it("any other 401 (or none named): the expired session, no route", async () => {
    const { auth } = setup({ stored: STORED_OWNER });
    await auth.restore();
    auth.unauthorized("unauthorized");
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(revokedRoute(auth.getState())).toBeNull();
    expect(revokedRoute({ status: "signedIn", user: OWNER })).toBeNull();
  });

  it("an expired session that learns it was revoked goes to /revoked too", async () => {
    const { auth } = setup({ stored: STORED_OWNER });
    await auth.restore();
    auth.unauthorized();
    auth.unauthorized("device_revoked");
    expect(revokedRoute(auth.getState())).toBe("/revoked");
  });

  it("expires the session: token gone, user kept, the app keeps working", async () => {
    const { auth, store } = setup({ stored: STORED_OWNER });
    await auth.restore();
    auth.unauthorized();
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(await auth.getToken()).toBeNull();
    await vi.waitFor(() =>
      expect(store.items.has("pocket.session-token")).toBe(false),
    );
    expect(store.items.has("pocket.session-user")).toBe(true);
    expect(routeFor(auth.getState())).toBe("app");
  });

  it("does nothing when already signed out", async () => {
    const { auth } = setup();
    await auth.restore();
    auth.unauthorized();
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });
});

describe("Checking the session with the server", () => {
  it("expires it when the server answers 401 (deleted elsewhere, signed out everywhere)", async () => {
    const { auth, calls } = setup({
      stored: STORED_OWNER,
      session: new ApiError(401, "unauthorized", "x"),
    });
    await auth.restore();
    await auth.check();
    expect(calls.map((c) => [c.route, c.token])).toEqual([
      ["authSession", "token-1"],
    ]);
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
  });

  it("keeps it offline, and refreshes the name and picture when online", async () => {
    const offline = setup({
      stored: STORED_OWNER,
      session: new ApiError(0, "network", "x"),
    });
    await offline.auth.restore();
    await offline.auth.check();
    expect(offline.auth.getState()).toEqual({
      status: "signedIn",
      user: OWNER,
    });
    const renamed = { ...OWNER, name: "Matthieu M." };
    const online = setup({ stored: STORED_OWNER, session: renamed });
    await online.auth.restore();
    await online.auth.check();
    expect(online.auth.getState()).toEqual({
      status: "signedIn",
      user: renamed,
    });
  });

  it("asks nothing without a token", async () => {
    const { auth, calls } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
    });
    await auth.restore();
    await auth.check();
    expect(calls).toEqual([]);
  });
});

describe("Signing out (design §8.5)", () => {
  it("removes this phone's data, then the session here and on the server", async () => {
    const order: string[] = [];
    const { auth, store, calls, forgotGoogle } = setup({
      stored: STORED_OWNER,
      local: port({
        wipe: async () => {
          order.push("wipe");
        },
      }),
    });
    await auth.restore();
    await auth.signOut();
    expect(order).toEqual(["wipe"]);
    expect(calls.map((c) => [c.route, c.token])).toEqual([
      ["authLogout", "token-1"],
    ]);
    expect(store.items.size).toBe(0);
    expect(forgotGoogle).toHaveBeenCalled();
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });

  it("everywhere: ends every session of the account, then removes this phone's data", async () => {
    const order: string[] = [];
    const { auth, calls } = setup({
      stored: STORED_OWNER,
      local: port({
        wipe: async () => {
          order.push(`wipe after ${calls.length} call`);
        },
      }),
    });
    await auth.restore();
    await auth.signOut({ everywhere: true });
    expect(calls.map((c) => c.route)).toEqual(["authLogoutAll"]);
    expect(order).toEqual(["wipe after 1 call"]);
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });

  it("everywhere: keeps everything and says so when the server doesn't end the sessions", async () => {
    const failure = new ApiError(500, "server", "Pocket ne répond pas.");
    const wipe = vi.fn(async () => {});
    const { auth, store } = setup({
      stored: STORED_OWNER,
      local: port({ wipe }),
      logoutAllError: failure,
    });
    await auth.restore();
    await expect(auth.signOut({ everywhere: true })).rejects.toBe(failure);
    expect(wipe).not.toHaveBeenCalled();
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
    expect(store.items.get("pocket.session-token")).toBe("token-1");
  });

  it("everywhere: a dead session (401) expires here, the data kept, to sign in and retry", async () => {
    const dead = new ApiError(401, "unauthorized", "Session expirée.");
    const wipe = vi.fn(async () => {});
    const { auth } = setup({
      stored: STORED_OWNER,
      local: port({ wipe }),
      logoutAllError: dead,
    });
    await auth.restore();
    await expect(auth.signOut({ everywhere: true })).rejects.toBe(dead);
    expect(wipe).not.toHaveBeenCalled();
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
  });

  it("everywhere: the sessions ended but this phone's data couldn't be removed: expired here, the owner and the data kept, to retry", async () => {
    const stuck = new Error("the store refused");
    const { auth, calls, store } = setup({
      stored: STORED_OWNER,
      local: port({
        wipe: async () => {
          throw stuck;
        },
      }),
    });
    await auth.restore();
    await expect(auth.signOut({ everywhere: true })).rejects.toBe(stuck);
    expect(calls.map((c) => c.route)).toEqual(["authLogoutAll"]);
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(store.items.get("pocket.session-user")).toBe(JSON.stringify(OWNER));
  });

  it("everywhere: asked again once the sessions have ended, the removal ends without the server; signed in again, it is asked", async () => {
    let unsent = 0;
    let stuck = false;
    const wipe = vi.fn(async () => {
      if (stuck) throw new Error("disk");
    });
    const { auth, calls } = setup({
      stored: STORED_OWNER,
      local: port({
        // A change written while the sessions end.
        unsent: async () => (calls.length > 0 ? 1 : unsent),
        wipe,
      }),
    });
    await auth.restore();
    const refused = await auth
      .signOut({ everywhere: true })
      .catch((error: unknown) => error);
    expect(refused).toMatchObject({ plan: { unsent: 1 } });
    const { plan: shown } = refused as { plan: SignOutPlan };
    // The word is still asked for, and a removal that fails is tried again.
    await expect(auth.signOut({ everywhere: true })).rejects.toBeInstanceOf(
      SignOutNeedsConfirmation,
    );
    const again = { everywhere: true, confirm: "SUPPRIMER", shown };
    stuck = true;
    await expect(auth.signOut(again)).rejects.toThrow("disk");
    stuck = false;
    await auth.signOut(again);
    expect(wipe).toHaveBeenCalledTimes(2);
    expect(auth.getState()).toEqual({ status: "signedOut" });
    const ended = () => calls.filter((c) => c.route === "authLogoutAll");
    expect(ended()).toHaveLength(1);

    unsent = 0;
    await auth.signInWithGoogle();
    await auth.signOut(again);
    expect(ended()).toHaveLength(2);
  });

  it("everywhere: needs the session (nothing to end without one)", async () => {
    const wipe = vi.fn(async () => {});
    const { auth, calls } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
      local: port({ wipe }),
    });
    await auth.restore();
    await expect(auth.signOut({ everywhere: true })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(calls).toEqual([]);
    expect(wipe).not.toHaveBeenCalled();
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
  });

  it("never removes unsent changes without SUPPRIMER typed (session expired, 3 unsent)", async () => {
    const wipe = vi.fn(async () => {});
    const { auth, calls } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
      local: port({ unsent: async () => 3, wipe }),
    });
    await auth.restore();
    const refused = auth.signOut();
    await expect(refused).rejects.toBeInstanceOf(SignOutNeedsConfirmation);
    await expect(refused).rejects.toMatchObject({
      plan: { kind: "cloud", unsent: 3 },
    });
    await expect(auth.signOut({ confirm: "supprimer" })).rejects.toBeInstanceOf(
      SignOutNeedsConfirmation,
    );
    expect(wipe).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    await auth.signOut({ confirm: "SUPPRIMER" });
    expect(wipe).toHaveBeenCalledOnce();
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });

  it.each([
    [
      "more unsent changes",
      { unsent: async () => 3 },
      { kind: "cloud", unsent: 2, canExport: false },
      { unsent: 3 },
    ],
    [
      "a change set aside",
      { unsent: async () => 2, keptAside: async () => 1 },
      { kind: "cloud", unsent: 2, canExport: false },
      { aside: 1 },
    ],
    [
      "new words in place since",
      {},
      { kind: "cloud", unsent: 0, canExport: false, waits: "unchanged" },
      { unsent: 0 },
    ],
    [
      "new words nobody noted",
      { unsent: async () => 2, unnotedWords: async () => true },
      { kind: "cloud", unsent: 2, canExport: false },
      { words: true },
    ],
    [
      "the only copy of the budget",
      { mode: async () => ({ syncMode: "local", dataHome: true }) },
      { kind: "cloud", unsent: 2, canExport: false },
      { kind: "dataHome" },
    ],
  ] as [string, Partial<LocalDataPort>, SignOutPlan, object][])(
    "SUPPRIMER typed for another question than what is here now (%s): asked again, nothing gone",
    async (_what, here, shown, plan) => {
      for (const action of ["signOut", "forgetThisPhone"] as const) {
        const wipe = vi.fn(async () => {});
        const { auth } = setup({
          stored: STORED_OWNER,
          local: port({ wipe, ...here }),
        });
        await auth.restore();
        const confirm = "SUPPRIMER";
        const refused = await auth[action]({ confirm, shown }).then(
          () => null,
          (error: unknown) => error,
        );
        expect(refused).toBeInstanceOf(SignOutNeedsConfirmation);
        const said = (refused as { plan: SignOutPlan }).plan;
        expect(said).toMatchObject(plan);
        expect(said).not.toHaveProperty("waits");
        expect(wipe).not.toHaveBeenCalled();
        // Asked again as it is now, and typed: it goes.
        await auth[action]({ confirm, shown: said });
        expect(wipe).toHaveBeenCalledOnce();
      }
    },
  );

  it("a change written between SUPPRIMER and the removal is asked about first", async () => {
    const wipe = vi.fn(async () => {});
    let reads = 0;
    const { auth } = setup({
      stored: STORED_OWNER,
      local: port({ unsent: async () => (reads++ === 0 ? 2 : 3), wipe }),
    });
    await auth.restore();
    await expect(
      auth.signOut({
        confirm: "SUPPRIMER",
        shown: { kind: "cloud", unsent: 2, canExport: false },
      }),
    ).rejects.toMatchObject({ plan: { unsent: 3 } });
    expect(wipe).not.toHaveBeenCalled();
  });

  it("the question asked again keeps what only the server said: another device holds the budget", async () => {
    const { auth } = setup({
      stored: STORED_OWNER,
      local: port({ unsent: async () => 1 }),
    });
    await auth.restore();
    await expect(
      auth.signOut({
        shown: { kind: "cloud", unsent: 0, canExport: false, others: true },
      }),
    ).rejects.toMatchObject({ plan: { unsent: 1, others: true } });
  });

  it("never removes the only copy (data home, sync off) without SUPPRIMER typed", async () => {
    const wipe = vi.fn(async () => {});
    const { auth } = setup({
      stored: STORED_OWNER,
      local: port({
        mode: async () => ({ syncMode: "local", dataHome: true }),
        wipe,
      }),
    });
    await auth.restore();
    await expect(auth.signOut()).rejects.toBeInstanceOf(
      SignOutNeedsConfirmation,
    );
    expect(wipe).not.toHaveBeenCalled();
    await auth.signOut({ confirm: "SUPPRIMER" });
    expect(wipe).toHaveBeenCalledOnce();
  });

  it("signs out offline or expired too: the server call is best effort", async () => {
    const { auth } = setup({
      stored: { "pocket.session-user": JSON.stringify(OWNER) },
    });
    await auth.restore();
    await auth.signOut();
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });

  it("expires the token but retains ownership until legacy cleanup succeeds", async () => {
    const wipe = vi
      .fn(async () => {})
      .mockRejectedValueOnce(new CleanupAfterWipeError(new Error("legacy")));
    const { auth, store } = setup({
      stored: STORED_OWNER,
      local: port({ wipe }),
    });
    await expect(auth.signOut()).rejects.toThrow("legacy");
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
    expect(store.items.get("pocket.session-token")).toBeFalsy();
    expect(store.items.get("pocket.session-user")).toBeTruthy();
    await auth.signOut();
    expect(auth.getState().status).toBe("signedOut");
  });

  it("keeps everything when the data can't be removed", async () => {
    const { auth, store } = setup({
      stored: STORED_OWNER,
      local: port({
        wipe: async () => {
          throw new Error("disk");
        },
      }),
    });
    await auth.restore();
    await expect(auth.signOut()).rejects.toThrow("disk");
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
    expect(store.items.get("pocket.session-token")).toBe("token-1");
  });
});

describe("With no local store bound (fail closed)", () => {
  it("removing the data refuses, never forgetting the owner silently", async () => {
    await expect(UNBOUND_LOCAL_DATA.wipe()).rejects.toThrow();
    const { auth, store } = setup({
      stored: STORED_OWNER,
      local: UNBOUND_LOCAL_DATA,
    });
    await auth.restore();
    await expect(auth.signOut()).rejects.toThrow();
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
    expect(store.items.get("pocket.session-user")).toBe(JSON.stringify(OWNER));
    await expect(auth.forgetThisPhone()).rejects.toThrow();
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
  });
});

describe("Deleting the account", () => {
  it("asks the server, then keeps the data with no session (the default)", async () => {
    const wipe = vi.fn(async () => {});
    const { auth, calls, store } = setup({
      stored: STORED_OWNER,
      local: port({ wipe }),
    });
    await auth.restore();
    await auth.deleteAccount();
    expect(calls.map((c) => [c.route, c.token])).toEqual([
      ["meDelete", "token-1"],
    ]);
    expect(wipe).not.toHaveBeenCalled();
    expect(store.items.has("pocket.session-token")).toBe(false);
    expect(auth.getState()).toEqual({ status: "expired", user: OWNER });
  });

  it("then _Supprimer_ removes this phone's data too", async () => {
    const wipe = vi.fn(async () => {});
    const { auth, store } = setup({
      stored: STORED_OWNER,
      local: port({ wipe }),
    });
    await auth.restore();
    await auth.deleteAccount();
    await auth.forgetThisPhone();
    expect(wipe).toHaveBeenCalledOnce();
    expect(store.items.size).toBe(0);
    expect(auth.getState()).toEqual({ status: "signedOut" });
  });

  it("with 12 words nobody noted: nothing goes until they are, or SUPPRIMER is typed", async () => {
    const wipe = vi.fn(async () => {});
    const { auth } = setup({
      stored: STORED_OWNER,
      local: port({ wipe, unnotedWords: async () => true }),
    });
    await auth.restore();
    await auth.deleteAccount();
    await expect(auth.forgetThisPhone()).rejects.toMatchObject({
      plan: { words: true },
    });
    expect(wipe).not.toHaveBeenCalled();
    await auth.forgetThisPhone({ confirm: "SUPPRIMER" });
    expect(wipe).toHaveBeenCalledOnce();
  });

  it.each([
    ["unsent changes", { unsent: async () => 2 }, { unsent: 2 }],
    [
      "the only copy of the budget",
      { mode: async () => ({ syncMode: "local" as const, dataHome: true }) },
      { kind: "dataHome" },
    ],
  ])(
    "with %s: nothing goes until SUPPRIMER is typed",
    async (_what, here, plan) => {
      const wipe = vi.fn(async () => {});
      const { auth } = setup({
        stored: STORED_OWNER,
        local: port({ wipe, ...here }),
      });
      await auth.restore();
      await auth.deleteAccount();
      await expect(auth.forgetThisPhone()).rejects.toMatchObject({ plan });
      expect(wipe).not.toHaveBeenCalled();
      await auth.forgetThisPhone({ confirm: "SUPPRIMER" });
      expect(wipe).toHaveBeenCalledOnce();
    },
  );

  it("closed between the user and the token: signed out at the next launch, the token gone", async () => {
    const { auth, store } = setup({ stored: { "pocket.session-token": "t" } });
    await auth.restore();
    expect(auth.getState()).toEqual({ status: "signedOut" });
    expect(await auth.getToken()).toBeNull();
    expect(store.items.size).toBe(0);
  });

  it("leaves the session alone when the server refuses", async () => {
    const refusal = new ApiError(0, "network", "Pocket ne répond pas.");
    const { auth, store } = setup({
      stored: STORED_OWNER,
      deleteError: refusal,
    });
    await auth.restore();
    await expect(auth.deleteAccount()).rejects.toBe(refusal);
    expect(store.items.get("pocket.session-token")).toBe("token-1");
    expect(auth.getState()).toEqual({ status: "signedIn", user: OWNER });
  });
});

describe("Planning a sign-out by mode", () => {
  it("with sync on and nothing unsent: the plain dialog", async () => {
    expect(await planSignOut(port(), { canPush: true })).toEqual({
      kind: "cloud",
      unsent: 0,
      canExport: false,
    });
  });

  it("with sync on and unsent changes: pushes first, then lists what is left", async () => {
    let unsent = 3;
    const push = vi.fn(async () => {
      unsent = 1;
    });
    const plan = await planSignOut(port({ unsent: async () => unsent, push }), {
      canPush: true,
    });
    expect(push).toHaveBeenCalledOnce();
    expect(plan).toEqual({ kind: "cloud", unsent: 1, canExport: false });
  });

  it("doesn't try to push without a session, and survives a failed push", async () => {
    const push = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(
      await planSignOut(port({ unsent: async () => 2, push }), {
        canPush: false,
      }),
    ).toEqual({ kind: "cloud", unsent: 2, canExport: false });
    expect(push).not.toHaveBeenCalled();
    expect(
      await planSignOut(port({ unsent: async () => 2, push }), {
        canPush: true,
      }),
    ).toEqual({ kind: "cloud", unsent: 2, canExport: false });
  });

  it("new words not in place yet: finished first when the server can be asked, else said, with SUPPRIMER", async () => {
    let waits: "unsure" | null = "unsure";
    const finishWords = vi.fn(async () => {
      waits = null;
    });
    const over = { finishWords, wordsWait: async () => waits };
    const offline = await planSignOut(port(over), { canPush: false });
    expect(finishWords).not.toHaveBeenCalled();
    expect(offline).toMatchObject({ waits: "unsure" });
    expect(needsTypedConfirmation(offline)).toBe(true);
    const through = await planSignOut(port(over), { canPush: true });
    expect(finishWords).toHaveBeenCalledOnce();
    expect(through).not.toHaveProperty("waits");
    expect(needsTypedConfirmation(through)).toBe(false);
    // Neither the try nor what is kept answers: both sets are to keep.
    const no = async () => {
      throw new Error("keystore");
    };
    expect(
      await planSignOut(port({ finishWords: no, wordsWait: no }), {
        canPush: true,
      }),
    ).toMatchObject({ waits: "unsure" });
  });

  it("the data home counts what was set aside here and never sent", async () => {
    const mode = async () => ({ syncMode: "local" as const, dataHome: true });
    const plan = (n: number) =>
      planSignOut(port({ mode, leftAside: async () => n }), { canPush: true });
    expect(await plan(2)).toEqual({
      kind: "dataHome",
      canBackUp: false,
      aside: 2,
    });
    expect(await plan(0)).toEqual({ kind: "dataHome", canBackUp: false });
  });

  it("rows kept aside: SUPPRIMER; other devices: as the server lists them, else not known", async () => {
    const plan = (over: Partial<LocalDataPort>, canPush = true) =>
      planSignOut(port(over), { canPush });
    const aside = await plan({ keptAside: async () => 2 });
    expect(aside).toMatchObject({ aside: 2 });
    expect(needsTypedConfirmation(aside)).toBe(true);
    for (const others of [true, false])
      expect(await plan({ otherDevices: async () => others })).toMatchObject({
        others,
      });
    const unknown = async () => {
      throw new Error("offline");
    };
    expect(await plan({ otherDevices: unknown })).not.toHaveProperty("others");
    expect(
      await plan({ otherDevices: async () => true }, false),
    ).not.toHaveProperty("others");
  });

  it("words nobody noted, sync on: SUPPRIMER, also when they can't be read; not with sync off", async () => {
    const words = async (over: Partial<LocalDataPort>) =>
      planSignOut(port(over), { canPush: false });
    expect(await words({ unnotedWords: async () => true })).toMatchObject({
      words: true,
    });
    expect(
      await words({
        unnotedWords: async () => {
          throw new Error("keystore");
        },
      }),
    ).toMatchObject({ words: true });
    expect(await words({ unnotedWords: async () => false })).not.toHaveProperty(
      "words",
    );
    expect(
      await words({
        mode: async () => ({ syncMode: "local", dataHome: false }),
        unnotedWords: async () => true,
      }),
    ).not.toHaveProperty("words");
  });

  it("without its key: SUPPRIMER for the only copy, and no file offered that can't be made", async () => {
    const files = {
      saveBackup: async () => true,
      exportPlain: async () => true,
    };
    const locked = (dataHome: boolean, unsent: number) =>
      planSignOut(
        port({
          ...files,
          unsent: async () => unsent,
          mode: async () => ({
            syncMode: dataHome ? "local" : "cloud",
            dataHome,
            locked: true,
          }),
        }),
        { canPush: false },
      );
    const only = await locked(true, 0);
    expect(only).toEqual({ kind: "dataHome", canBackUp: false });
    expect(needsTypedConfirmation(only)).toBe(true);
    expect(await locked(false, 2)).toEqual({
      kind: "cloud",
      unsent: 2,
      canExport: false,
    });
  });

  it("on the data home with sync off: the only copy, backup first and SUPPRIMER", async () => {
    const saveBackup = async () => true;
    expect(
      await planSignOut(
        port({
          mode: async () => ({ syncMode: "local", dataHome: true }),
          saveBackup,
        }),
        { canPush: true },
      ),
    ).toEqual({ kind: "dataHome", canBackUp: true });
    expect(
      await planSignOut(
        port({ mode: async () => ({ syncMode: "local", dataHome: true }) }),
        { canPush: true },
      ),
    ).toEqual({ kind: "dataHome", canBackUp: false });
  });

  it("sync off with the data home elsewhere: nothing here to lose", async () => {
    expect(
      await planSignOut(
        port({ mode: async () => ({ syncMode: "local", dataHome: false }) }),
        { canPush: true },
      ),
    ).toEqual({ kind: "cloud", unsent: 0, canExport: false });
  });

  it("sync off, this phone not the home: the plan names the phone that keeps the budget", async () => {
    expect(
      await planSignOut(
        port({
          mode: async () => ({
            syncMode: "local",
            dataHome: false,
            keptOn: "Pixel 8",
          }),
        }),
        { canPush: true },
      ),
    ).toEqual({
      kind: "cloud",
      unsent: 0,
      canExport: false,
      keptOn: "Pixel 8",
    });
  });

  it("offers the plain export when the store can write one", async () => {
    const exportPlain = async () => true;
    expect(
      await planSignOut(port({ unsent: async () => 3, exportPlain }), {
        canPush: false,
      }),
    ).toEqual({ kind: "cloud", unsent: 3, canExport: true });
  });
});

describe("The typed confirmation", () => {
  it("matches SUPPRIMER only, spaces around it forgiven", () => {
    expect(isConfirmWord("SUPPRIMER")).toBe(true);
    expect(isConfirmWord("  SUPPRIMER ")).toBe(true);
    expect(isConfirmWord("supprimer")).toBe(false);
    expect(isConfirmWord("SUPPRIME")).toBe(false);
    expect(isConfirmWord("")).toBe(false);
  });
});

describe("The nonce", () => {
  it("is 32 random bytes in base64url, no padding", () => {
    const bytes = new Uint8Array(32).map((_, i) => i * 8 + 3);
    const nonce = nonceFrom(bytes);
    expect(nonce).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(nonce).toBe(Buffer.from(bytes).toString("base64url"));
  });
});

describe("session transitions interrupted by storage or logout", () => {
  it("preserves revocation during a profile write", async () => {
    const { auth, store } = setup({ stored: STORED_OWNER });
    await auth.restore();
    const save = store.set;
    store.set = async (k, v) => {
      auth.unauthorized("device_revoked");
      await save(k, v);
    };
    await auth.check();
    expect(auth.getState()).toMatchObject({ status: "expired", revoked: true });
    expect(await auth.getToken()).toBeNull();
  });
  it("keeps the previous owner when the token read fails", async () => {
    const { auth, store } = setup({
      stored: STORED_OWNER,
      answer: signedInAs(OTHER),
    });
    vi.spyOn(store, "get").mockRejectedValueOnce(new Error("vault"));
    await auth.restore();
    expect(await auth.signInWithGoogle()).toEqual({
      ok: false,
      reason: "otherAccount",
    });
  });
  it("never reports success while an offline session can be restored", async () => {
    const { auth, store } = setup({ stored: STORED_OWNER });
    store.delete = async () => {
      throw new Error("vault");
    };
    store.set = async () => {
      throw new Error("vault");
    };
    await expect(auth.signOut()).rejects.toThrow("vault");
    expect(auth.getState().status).not.toBe("signedIn");
  });
  it("asks again if changes appear during sign-out everywhere", async () => {
    const wipe = vi.fn(async () => {});
    let checks = 0;
    const { auth } = setup({
      stored: STORED_OWNER,
      local: port({ unsent: async () => checks++, wipe }),
    });
    await expect(auth.signOut({ everywhere: true })).rejects.toBeInstanceOf(
      SignOutNeedsConfirmation,
    );
    expect(wipe).not.toHaveBeenCalled();
  });
});
