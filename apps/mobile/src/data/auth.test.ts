import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// expo-secure-store is a native module: an in-memory stand-in.
const store = new Map<string, string>();
// react-native can't load in Node; the API module only needs AppState.
vi.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
}));

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async (key: string) => store.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => {
    store.set(key, value);
  }),
  deleteItemAsync: vi.fn(async (key: string) => {
    store.delete(key);
  }),
}));

type Call = { url: string; init: RequestInit };
let calls: Call[];
let reply: (call: Call) => {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
};

function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return { status, body, headers };
}

beforeEach(() => {
  store.clear();
  calls = [];
  reply = () => json(200, { ok: true });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const call = { url, init };
    calls.push(call);
    const r = reply(call);
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: { "Content-Type": "application/json", ...r.headers },
    });
  });
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const LOGIN_OK = {
  client: "mobile",
  token: "tok-123",
  expiresAt: "2027-12-08T10:00:00.000Z",
};

async function load() {
  const auth = await import("./auth");
  const api = await import("./api");
  return { ...auth, ...api };
}

describe("restoreSession", () => {
  it("is signed out when no token is stored", async () => {
    const { restoreSession, getSession } = await load();
    expect(getSession()).toEqual({ status: "loading", expired: false });
    await restoreSession();
    expect(getSession()).toEqual({ status: "signedOut", expired: false });
  });

  it("is signed in when a token is stored", async () => {
    store.set("pocket.session-token", "tok-old");
    const { restoreSession, getSession, getToken } = await load();
    await restoreSession();
    expect(getSession()).toEqual({ status: "signedIn", expired: false });
    expect(await getToken()).toBe("tok-old");
  });
});

describe("signIn", () => {
  it("posts the password as the mobile client and keeps the token in secure storage", async () => {
    reply = () => json(200, LOGIN_OK);
    const { restoreSession, signIn, getSession, getToken } = await load();
    await restoreSession();
    await signIn("mot-de-passe");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      `${process.env.EXPO_PUBLIC_API_URL ?? "https://pocket.matthieu-mnz.fr"}/api/auth/login`,
    );
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      password: "mot-de-passe",
      client: "mobile",
    });
    expect(store.get("pocket.session-token")).toBe("tok-123");
    expect(await getToken()).toBe("tok-123");
    expect(getSession()).toEqual({ status: "signedIn", expired: false });
  });

  it("stays signed out on a wrong password, without calling it an expired session", async () => {
    reply = () =>
      json(401, {
        error: { code: "bad_password", message: "Mot de passe incorrect" },
      });
    const { restoreSession, signIn, getSession } = await load();
    await restoreSession();
    await expect(signIn("faux")).rejects.toMatchObject({
      status: 401,
      code: "bad_password",
      message: "Mot de passe incorrect",
    });
    expect(getSession()).toEqual({ status: "signedOut", expired: false });
    expect(store.has("pocket.session-token")).toBe(false);
  });

  it("rejects an empty password before calling the server", async () => {
    const { signIn } = await load();
    await expect(signIn("")).rejects.toMatchObject({
      code: "invalid",
      message: "Indique ton mot de passe",
    });
    expect(calls).toHaveLength(0);
  });

  it("treats a login answer without a token as a server problem", async () => {
    reply = () =>
      json(200, { client: "mobile", expiresAt: LOGIN_OK.expiresAt });
    const { signIn, getSession } = await load();
    await expect(signIn("mot-de-passe")).rejects.toMatchObject({
      code: "bad_response",
      message: "Le serveur ne répond pas. Réessaie dans un moment.",
    });
    expect(getSession().status).not.toBe("signedIn");
  });
});

describe("expired session", () => {
  it("a 401 from any API call clears the token and flags the session as expired", async () => {
    store.set("pocket.session-token", "tok-old");
    reply = () =>
      json(401, {
        error: {
          code: "unauthorized",
          message: "Ta session a expiré. Reconnecte-toi.",
        },
      });
    const { restoreSession, api, getSession, getToken } = await load();
    await restoreSession();

    await expect(api.settingsGet()).rejects.toMatchObject({ status: 401 });
    expect(new Headers(calls[0]?.init.headers).get("Authorization")).toBe(
      "Bearer tok-old",
    );
    expect(getSession()).toEqual({ status: "signedOut", expired: true });
    expect(await getToken()).toBeNull();
    expect(store.has("pocket.session-token")).toBe(false);
  });

  it("signing in again clears the expired flag", async () => {
    store.set("pocket.session-token", "tok-old");
    let expired = true;
    reply = (call) =>
      call.url.endsWith("/api/auth/login")
        ? json(200, LOGIN_OK)
        : expired
          ? json(401, { error: { code: "unauthorized", message: "x" } })
          : json(200, {});
    const { restoreSession, api, signIn, getSession } = await load();
    await restoreSession();
    await api.settingsGet().catch(() => {});
    expect(getSession().expired).toBe(true);

    expired = false;
    await signIn("mot-de-passe");
    expect(getSession()).toEqual({ status: "signedIn", expired: false });
  });

  it("notifies subscribers when the session changes", async () => {
    store.set("pocket.session-token", "tok-old");
    reply = () => json(401, { error: { code: "unauthorized", message: "x" } });
    const { restoreSession, api, subscribeSession } = await load();
    const seen: string[] = [];
    subscribeSession((s) => seen.push(`${s.status}${s.expired ? "!" : ""}`));
    await restoreSession();
    await api.settingsGet().catch(() => {});
    expect(seen).toEqual(["signedIn", "signedOut!"]);
  });
});

describe("signOut", () => {
  it("revokes the session on the server and forgets the token", async () => {
    store.set("pocket.session-token", "tok-old");
    const { restoreSession, signOut, getSession } = await load();
    await restoreSession();
    await signOut();

    expect(calls[0]?.url).toMatch(/\/api\/auth\/logout$/);
    expect(new Headers(calls[0]?.init.headers).get("Authorization")).toBe(
      "Bearer tok-old",
    );
    expect(store.has("pocket.session-token")).toBe(false);
    expect(getSession()).toEqual({ status: "signedOut", expired: false });
  });

  it("forgets the token even when the server can't be reached", async () => {
    store.set("pocket.session-token", "tok-old");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Network request failed");
    });
    const { restoreSession, signOut, getSession } = await load();
    await restoreSession();
    await signOut();
    expect(store.has("pocket.session-token")).toBe(false);
    expect(getSession()).toEqual({ status: "signedOut", expired: false });
  });
});
