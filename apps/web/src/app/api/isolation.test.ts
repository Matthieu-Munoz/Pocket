// The isolation suite (local-first plan, Task R3): two Pockets, and every
// route of the relay-server lane and the auth-server lane called by one
// against the other's slots, devices, envelopes and pairings. Each answers
// 404 or acts on the caller's own Pocket only; the other's rows don't move.
// The auth-server routes run once their modules exist.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  type Id,
  type SealedRecordWire,
} from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  addDevice,
  call,
  confirmKey,
  failure,
  hlcAt,
  LANE_ROUTES,
  type LaneRoute,
  ok,
  PROOF,
  randomB64,
  type TestDevice,
  verifier,
} from "@/server/relay/testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

type World = {
  owner: TestAccount;
  phone: TestDevice;
  phone2: TestDevice;
  browser: TestDevice;
};

async function world(label: string): Promise<World> {
  const owner = await createTestAccount(t.db, {
    email: `${label}-${Math.random().toString(36).slice(2)}@example.fr`,
    client: "mobile",
    device: { platform: "android", label: `Pixel ${label}` },
  });
  const phone: TestDevice = {
    deviceId: owner.deviceId as Id,
    sessionId: owner.sessionId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  const phone2 = await addDevice(t.db, owner, "android", `Galaxy ${label}`);
  const browser = await addDevice(t.db, owner, "web", `Firefox ${label}`);
  await confirmKey(t.db, owner.pocketId);
  return { owner, phone, phone2, browser };
}

const sealed = (
  device: TestDevice,
  slot = randomB64(16),
): SealedRecordWire => ({
  slot,
  epoch: 1,
  hlc: hlcAt(
    Date.now() - 30_000 + Math.floor(Math.random() * 1000),
    device.deviceId,
  ),
  blob: randomB64(96),
});

let t: TestDb;
let a: World;
let b: World;
let bRecords: SealedRecordWire[];
let bEnvelope: string;
let bPairing: Id;
const covered = new Set<LaneRoute>();
/** The key A rotates to. */
const A_NEXT = randomB64(32);

/** What B's Pocket holds, as B's own devices see it and as the tables say. */
async function snapshotOfB() {
  const me = ok("me", await call("me", { headers: b.phone.bearer }));
  const pulled = ok(
    "syncPull",
    await call("syncPull", {
      headers: b.browser.bearer,
      query: { after: "0" },
    }),
  );
  const envelope = ok(
    "keysEnvelopeGet",
    await call("keysEnvelopeGet", { headers: b.browser.bearer }),
  ).envelope;
  const pairings = await t.db.execute<{ id: Id; payload: boolean }>(
    sql`select id, payload is not null as payload from pairings where pocket_id = ${b.owner.pocketId} order by id`,
  );
  return {
    pocket: me.pocket,
    devices: me.devices.map((d) => [d.id, d.label, d.revokedAt]),
    records: pulled.records,
    seq: pulled.seq,
    envelope: envelope?.blob ?? null,
    pairings: [...pairings],
  };
}

let before: Awaited<ReturnType<typeof snapshotOfB>>;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.spyOn(console, "info").mockImplementation(() => {});
  a = await world("A");
  b = await world("B");
  bRecords = [sealed(b.phone), sealed(b.phone), sealed(b.phone)];
  ok(
    "syncPush",
    await call("syncPush", {
      headers: b.phone.bearer,
      body: { records: bRecords, proof: PROOF },
    }),
  );
  bEnvelope = randomB64(72);
  ok(
    "keysEnvelopePut",
    await call("keysEnvelopePut", {
      headers: b.phone.bearer,
      body: { kind: "recovery", epoch: 1, blob: bEnvelope, proof: PROOF },
    }),
  );
  bPairing = ok(
    "pairingsCreate",
    await call("pairingsCreate", { headers: b.browser.cookie }),
  ).id;
  before = await snapshotOfB();
});
afterAll(async () => {
  await t?.drop();
});

describe("Pocket A's devices never reach Pocket B", () => {
  it("me lists A's devices only", async () => {
    covered.add("me");
    const me = ok("me", await call("me", { headers: a.browser.cookie }));
    expect(me.pocket.id).toBe(a.owner.pocketId);
    const ids = me.devices.map((d) => d.id);
    expect(ids).toHaveLength(3);
    for (const device of [b.phone, b.phone2, b.browser]) {
      expect(ids).not.toContain(device.deviceId);
    }
  });

  it("devices: registering lands in A's Pocket; B's devices are not found", async () => {
    covered.add("devicesRegister");
    covered.add("devicesUpdate");
    covered.add("devicesRevoke");
    const { createSession } = await import("@/server/auth/sessions");
    const { token } = await createSession(t.db, a.owner.userId, "web");
    const registered = ok(
      "devicesRegister",
      await call("devicesRegister", {
        headers: { Cookie: `pocket_session=${token}` },
        body: { platform: "web", label: "Chrome A", publicKey: randomB64(32) },
      }),
    );
    const [row] = await t.db
      .select({ pocketId: schema.devices.pocketId })
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${registered.id}`);
    expect(row?.pocketId).toBe(a.owner.pocketId);

    for (const device of [b.phone, b.phone2, b.browser]) {
      const rename = await call("devicesUpdate", {
        headers: a.phone.bearer,
        id: device.deviceId,
        body: { label: "Pris" },
      });
      expect(failure(rename)).toBe("404 not_found");
      const revoke = await call("devicesRevoke", {
        headers: a.phone.bearer,
        id: device.deviceId,
      });
      expect(failure(revoke)).toBe("404 not_found");
    }
  });

  it("the relay: A pulls none of B's rows, and A's push into B's slot stays in A", async () => {
    covered.add("syncPull");
    covered.add("syncPush");
    const pulled = ok(
      "syncPull",
      await call("syncPull", {
        headers: a.phone.bearer,
        query: { after: "0" },
      }),
    );
    expect(pulled.records).toEqual([]);
    expect(pulled.seq).toBe(0);

    const [target] = bRecords;
    if (!target) throw new Error("no record");
    const intruder = {
      ...sealed(a.phone, target.slot),
      hlc: hlcAt(Date.now(), a.phone.deviceId),
    };
    expect(
      ok(
        "syncPush",
        await call("syncPush", {
          headers: a.phone.bearer,
          body: { records: [intruder], proof: PROOF },
        }),
      ),
    ).toEqual({ seq: 1, superseded: [] });
    // A's newer HLC for the same slot bytes is A's row, not a win over B's.
    const own = ok(
      "syncPull",
      await call("syncPull", {
        headers: a.browser.bearer,
        query: { after: "0" },
      }),
    );
    expect(own.records).toEqual([intruder]);
  });

  it("keys: A sees no envelope of B's, and A's writes and rotation leave B's epoch", async () => {
    covered.add("keysEnvelopeGet");
    covered.add("keysEnvelopePut");
    covered.add("keysRotate");
    expect(
      ok(
        "keysEnvelopeGet",
        await call("keysEnvelopeGet", { headers: a.phone.bearer }),
      ).envelope,
    ).toBeNull();
    ok(
      "keysEnvelopePut",
      await call("keysEnvelopePut", {
        headers: a.phone.bearer,
        body: { kind: "recovery", epoch: 1, blob: randomB64(72), proof: PROOF },
      }),
    );
    const rotate = (body: object) =>
      call("keysRotate", {
        headers: a.phone.bearer,
        body: { epoch: 2, ...body },
      });
    ok(
      "keysRotate",
      await rotate({ phase: "begin", proof: PROOF, next: verifier(A_NEXT) }),
    );
    ok(
      "keysEnvelopePut",
      await call("keysEnvelopePut", {
        headers: a.phone.bearer,
        body: {
          kind: "recovery",
          epoch: 2,
          blob: randomB64(72),
          proof: A_NEXT,
        },
      }),
    );
    ok("keysRotate", await rotate({ phase: "commit", proof: A_NEXT }));
    covered.add("devicesKey");
    const shown = await call("devicesKey", {
      headers: a.phone2.bearer,
      body: { epoch: 2, proof: A_NEXT },
    });
    expect(ok("devicesKey", shown)).toMatchObject({ confirmed: true });
    const me = ok("me", await call("me", { headers: a.phone.bearer }));
    expect(me.pocket.keyEpoch).toBe(2);
  });

  it("pairing: B's pairing can't be approved or read from A; A's can't be from B", async () => {
    covered.add("pairingsCreate");
    covered.add("pairingsApprove");
    covered.add("pairingsPoll");
    const approve = await call("pairingsApprove", {
      headers: a.phone.bearer,
      id: bPairing,
      body: { payload: randomB64(120) },
    });
    expect(failure(approve)).toBe("404 not_found");
    for (const device of [a.phone, a.browser]) {
      const poll = await call("pairingsPoll", {
        headers: device.bearer,
        id: bPairing,
      });
      expect(failure(poll)).toBe("404 not_found");
    }

    const mine = ok(
      "pairingsCreate",
      await call("pairingsCreate", { headers: a.browser.cookie }),
    );
    const fromB = await call("pairingsApprove", {
      headers: b.phone.bearer,
      id: mine.id,
      body: { payload: randomB64(120) },
    });
    expect(failure(fromB)).toBe("404 not_found");
    expect(
      failure(
        await call("pairingsPoll", { headers: b.browser.cookie, id: mine.id }),
      ),
    ).toBe("404 not_found");
  });

  it("the data home: A can't name B's phone, and turning A's sync off leaves B's copy", async () => {
    covered.add("pocketSyncMode");
    covered.add("pocketHome");
    const foreign = await call("pocketSyncMode", {
      headers: a.phone.bearer,
      body: {
        mode: "local",
        homeDeviceId: b.phone.deviceId,
        proof: A_NEXT,
      },
    });
    expect(failure(foreign)).toBe("404 not_found");
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: a.phone.bearer,
        body: {
          mode: "local",
          homeDeviceId: a.phone.deviceId,
          proof: A_NEXT,
        },
      }),
    );
    const home = ok(
      "pocketHome",
      await call("pocketHome", {
        headers: a.phone2.bearer,
        body: { proof: A_NEXT },
      }),
    );
    expect(home.homeDevice?.id).toBe(a.phone2.deviceId);
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: a.phone2.bearer,
        body: { mode: "cloud", proof: A_NEXT },
      }),
    );
  });

  it("and after all of it, B's Pocket is as it was", async () => {
    const after = await snapshotOfB();
    expect(after).toEqual(before);
    expect(after.records).toEqual(bRecords);
    expect(after.envelope).toBe(bEnvelope);
    expect(after.pairings).toEqual([{ id: bPairing, payload: false }]);
  });

  it("covers every route of the lane", () => {
    expect([...covered].sort()).toEqual([...LANE_ROUTES].sort());
  });
});

// ---- auth-server's routes (they act on the caller's own session and user) ----

type AuthRoute = Extract<
  ApiRouteName,
  "authSession" | "authLogout" | "authLogoutAll" | "meDelete"
>;
const AUTH_ROUTES: Record<AuthRoute, string> = {
  authSession: "./auth/session/route.ts",
  authLogout: "./auth/logout/route.ts",
  authLogoutAll: "./auth/logout-all/route.ts",
  meDelete: "./me/delete/route.ts",
};

async function callAuth(key: AuthRoute, headers: Record<string, string>) {
  const file = fileURLToPath(new URL(AUTH_ROUTES[key], import.meta.url));
  const mod = (await import(/* @vite-ignore */ file)) as Record<
    string,
    ((request: Request) => Promise<Response>) | undefined
  >;
  const route = apiRoutes[key];
  const handler = mod[route.method];
  if (!handler) throw new Error(`${key}: no ${route.method}`);
  const res = await handler(
    new Request(`http://localhost:3000${route.path}`, {
      method: route.method,
      headers,
    }),
  );
  return { status: res.status, text: await res.text() };
}

const authReady = (key: AuthRoute) =>
  existsSync(fileURLToPath(new URL(AUTH_ROUTES[key], import.meta.url)));

describe("auth-server's routes never reach another Pocket", () => {
  it.runIf(authReady("authSession"))(
    "auth/session answers the caller only",
    async () => {
      const c = await world("C");
      const res = await callAuth("authSession", c.phone.bearer);
      expect(res.text).not.toContain(b.owner.userId);
      expect(res.text).not.toContain(b.owner.pocketId);
    },
  );

  for (const key of ["authLogout", "authLogoutAll", "meDelete"] as const) {
    it.runIf(authReady(key))(
      `${key} leaves the other Pocket's sessions and user`,
      async () => {
        const c = await world("C");
        await callAuth(key, c.phone.bearer);
        expect(
          ok("me", await call("me", { headers: b.phone.bearer })).user.id,
        ).toBe(b.owner.userId);
        const [user] = await t.db
          .select({ deletion: schema.users.deletionRequestedAt })
          .from(schema.users)
          .where(sql`${schema.users.id} = ${b.owner.userId}`);
        expect(user?.deletion).toBeNull();
      },
    );
  }
});

// ---- routes added since wave LA (Phase 7, S1) ----

describe("the legacy export answers its owner only", () => {
  it("another Pocket's owner gets 403 and no data, whichever Pocket is the legacy owner's", async () => {
    vi.stubEnv("POCKET_TODAY", "2026-12-15");
    vi.stubEnv("POCKET_LEGACY_OWNER", b.owner.email);
    const { GET } = (await import("./legacy/export.json/route")) as {
      GET: (request: Request) => Promise<Response>;
    };
    const res = await GET(
      new Request("http://localhost:3000/api/legacy/export.json", {
        headers: a.phone.bearer,
      }),
    );
    expect(res.status).toBe(403);
    const text = await res.text();
    expect(text).not.toContain(b.owner.pocketId);
    expect(Object.keys(JSON.parse(text))).toEqual(["error"]);
    vi.unstubAllEnvs();
  });

  it("every route of apiRoutes with a session rule is in one of the isolation lists", () => {
    const covered = new Set<string>([
      ...LANE_ROUTES,
      ...Object.keys(AUTH_ROUTES),
      "legacyExport",
    ]);
    const localFirst = (Object.keys(apiRoutes) as ApiRouteName[]).filter(
      (key) =>
        /^\/api\/(me|devices|pocket|keys|pairings|sync\/changes|auth\/(session|logout)|legacy)/.test(
          apiRoutes[key].path,
        ),
    );
    expect(localFirst.filter((key) => !covered.has(key))).toEqual([]);
  });
});
