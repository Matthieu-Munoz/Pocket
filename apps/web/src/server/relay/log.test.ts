// No log line holds a blob, a token, an email or a figure (local-first design
// §9.3; Phase 7 plan, Task S1): every console level is spied on while a
// device signs in, pushes, pulls, puts its envelope, pairs a browser, turns
// sync off and on, and signs out; then the lines are searched for each
// secret, in base64url and as text.
import { inspect } from "node:util";
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { apiRoutes, type Id } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount } from "@/server/auth/testing";
import { resetRelayRate } from "@/server/relay/rate";
import {
  addDevice,
  call,
  confirmKey,
  hlcAt,
  ok,
  PROOF,
  randomB64,
  type TestDevice,
} from "@/server/relay/testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

let t: TestDb;
const lines: string[] = [];

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
}, 60_000);
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  resetRelayRate();
});

function spyOnConsole(): void {
  lines.length = 0;
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map((a) => inspect(a, { depth: 10 })).join(" "));
    });
  }
}

async function devSignIn(email: string, client: "mobile" | "web") {
  const { POST } = await import("@/app/api/auth/dev/route");
  const res = await POST(
    new Request(`http://localhost:3000${apiRoutes.authDev.path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({ email, client }),
    }),
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token?: string };
  const cookie = res.headers.get("set-cookie") ?? "";
  return body.token ?? /pocket_session=([^;]+)/.exec(cookie)?.[1] ?? "";
}

/** `secret` in none of its spellings: base64url, standard base64, the bytes as text. */
function expectAbsent(text: string, secret: string, what: string): void {
  expect(text, what).not.toContain(secret.slice(0, 16));
  const bytes = Buffer.from(secret, "base64url");
  if (bytes.length >= 12) {
    expect(text, what).not.toContain(bytes.toString("base64").slice(0, 16));
    expect(text, what).not.toContain([...bytes.subarray(0, 8)].join(","));
  }
}

describe("the relay and auth suites' log", () => {
  it("holds ids, counts, sizes and codes only", async () => {
    spyOnConsole();
    vi.stubEnv("POCKET_DEV_SIGN_IN", "1");
    vi.stubEnv("IP_HASH_SALT", "sel-de-test");
    const email = "secret-owner@example.fr";
    const mobileToken = await devSignIn(email, "mobile");
    const webToken = await devSignIn(email, "web");
    expect(mobileToken).not.toBe("");
    expect(webToken).not.toBe("");

    const owner = await createTestAccount(t.db, {
      client: "mobile",
      device: { platform: "android", label: "Pixel 8" },
    });
    const phone: TestDevice = {
      deviceId: owner.deviceId as Id,
      sessionId: owner.sessionId as Id,
      token: owner.token,
      bearer: owner.bearer,
      cookie: owner.cookie,
    };
    const browser = await addDevice(t.db, owner, "web", "Firefox");

    await confirmKey(t.db, owner.pocketId);

    const envelope = randomB64(72);
    ok(
      "keysEnvelopePut",
      await call("keysEnvelopePut", {
        headers: phone.bearer,
        body: { kind: "recovery", epoch: 1, blob: envelope, proof: PROOF },
      }),
    );
    ok(
      "keysEnvelopeGet",
      await call("keysEnvelopeGet", { headers: browser.cookie }),
    );

    const blobs = [randomB64(96), randomB64(160)];
    const records = blobs.map((blob, i) => ({
      slot: randomB64(16),
      epoch: 1,
      hlc: hlcAt(Date.now() - 5_000 + i, phone.deviceId),
      blob,
    }));
    ok(
      "syncPush",
      await call("syncPush", {
        headers: phone.bearer,
        body: { records, proof: PROOF },
      }),
    );
    ok(
      "syncPull",
      await call("syncPull", {
        headers: browser.cookie,
        query: { after: "0" },
      }),
    );
    // The phone is up to date, so it can be the home below.
    ok(
      "syncPull",
      await call("syncPull", {
        headers: phone.bearer,
        query: { after: String(records.length) },
      }),
    );

    const pairing = ok(
      "pairingsCreate",
      await call("pairingsCreate", { headers: browser.cookie }),
    );
    const handover = randomB64(200);
    ok(
      "pairingsApprove",
      await call("pairingsApprove", {
        headers: phone.bearer,
        id: pairing.id,
        body: { payload: handover },
      }),
    );
    ok(
      "pairingsPoll",
      await call("pairingsPoll", { headers: browser.cookie, id: pairing.id }),
    );

    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: phone.bearer,
        body: { mode: "local", homeDeviceId: phone.deviceId, proof: PROOF },
      }),
    );
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: phone.bearer,
        body: { mode: "cloud", proof: PROOF },
      }),
    );
    ok("me", await call("me", { headers: phone.bearer }));

    const { POST: logout } = await import("@/app/api/auth/logout/route");
    await logout(
      new Request("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${mobileToken}` },
      }),
    );

    const log = lines.join("\n");
    expect(log).toContain("[relay] push");
    for (const [what, secret] of [
      ["the mobile token", mobileToken],
      ["the web token", webToken],
      ["a device token", owner.token],
      ["the envelope", envelope],
      ["a record's blob", blobs[0] ?? ""],
      ["a record's blob", blobs[1] ?? ""],
      ["the handover", handover],
      ["the key proof", PROOF],
    ] as const) {
      expectAbsent(log, secret, what);
    }
    expect(log).not.toContain(email);
    expect(log).not.toMatch(/"?data"?\s*[:=]/);
  });
});
