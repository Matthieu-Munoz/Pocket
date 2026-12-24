// The checks every write makes in its own transaction (guard.ts): the
// caller is still a device of the Pocket with a live session when the write
// runs, whatever happened since the request came in; and the locks of the
// writes, the removals and the console's commands never cross.
import { fileURLToPath } from "node:url";
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiRouteName,
  apiRoutes,
  type DevicePlatform,
  type Id,
} from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createSession, deleteUserSessions } from "@/server/auth/sessions";
import { createTestAccount } from "@/server/auth/testing";
import { LIVE_DEVICES_MAX } from "@/server/devices/devices";
import { resetUserBuckets } from "@/server/rate/user-bucket";
import { resetRelayRate } from "@/server/relay/rate";
import { RELAY_SLOTS, withRelaySlot } from "@/server/relay/slots";
import {
  addDevice,
  call,
  confirmKey,
  failure,
  hlcAt,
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

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  resetRelayRate();
  resetUserBuckets();
});

async function world() {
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
  const other = await addDevice(t.db, owner, "android", "Pixel 6");
  await confirmKey(t.db, owner.pocketId);
  return { owner, phone, other };
}
type World = Awaited<ReturnType<typeof world>>;

const register = (token: string, platform: DevicePlatform = "web") =>
  call("devicesRegister", {
    headers: { Authorization: `Bearer ${token}` },
    body: { platform, label: "Nouveau", publicKey: randomB64(32) },
  });
const revoke = (by: TestDevice, device: TestDevice) =>
  call("devicesRevoke", { headers: by.bearer, id: device.deviceId });
const pushBody = (device: TestDevice) => ({
  records: [
    {
      slot: randomB64(16),
      epoch: 1,
      hlc: hlcAt(Date.now() - 1_000, device.deviceId),
      blob: randomB64(64),
    },
  ],
  proof: PROOF,
});

/** Every write with a body, as `device` sends it. */
const writes = (w: World, device: TestDevice, pairingId: string) =>
  [
    ["syncPush", "sync/changes", pushBody(device)],
    [
      "keysEnvelopePut",
      "keys/envelope",
      { kind: "recovery", epoch: 1, blob: randomB64(72), proof: PROOF },
    ],
    [
      "keysRotate",
      "keys/rotate",
      {
        phase: "begin",
        epoch: 2,
        proof: PROOF,
        next: verifier(randomB64(32)),
      },
    ],
    [
      "pocketSyncMode",
      "pocket/sync-mode",
      { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
    ],
    ["pocketHome", "pocket/home", { proof: PROOF }],
    ["devicesKey", "devices/key", { epoch: 1, proof: PROOF }],
    ["devicesUpdate", "devices/[id]", { label: "Autre nom" }, w.phone.deviceId],
    ["pairingsApprove", "pairings/[id]", { payload: randomB64(64) }, pairingId],
  ] as [ApiRouteName, string, object, string?][];

/**
 * Sends the headers, runs `meanwhile` once the session has been checked, then
 * the body.
 */
async function heldBody(
  device: TestDevice,
  [name, path, body, id]: [ApiRouteName, string, object, string?],
  meanwhile: () => Promise<unknown>,
) {
  const text = new TextEncoder().encode(JSON.stringify(body));
  let send = () => {};
  const asked = new Promise<void>((bodyAsked) => {
    send = bodyAsked;
  });
  let release: (() => void) | undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const stream = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        send();
        await released;
        controller.enqueue(text);
        controller.close();
      },
    },
    { highWaterMark: 0 },
  );
  const { method } = apiRoutes[name];
  const file = fileURLToPath(
    new URL(`../../app/api/${path}/route.ts`, import.meta.url),
  );
  const mod = (await import(/* @vite-ignore */ file)) as Record<
    string,
    (request: Request, context: unknown) => Promise<Response>
  >;
  const answer = mod[method]?.(
    new Request(`http://localhost:3000/api/${path}`, {
      method,
      headers: {
        ...device.bearer,
        "Content-Type": "application/json",
        "Content-Length": String(text.length),
      },
      body: stream,
      duplex: "half",
    } as RequestInit),
    { params: Promise.resolve({ id }) },
  );
  await asked;
  await meanwhile();
  release?.();
  const res = await answer;
  if (!res) throw new Error(`${name}: no ${method}`);
  return `${res.status} ${(await res.json()).error?.code}`;
}

describe("a write that finishes after its device or session ended", () => {
  const cases = writes(
    { phone: {}, other: {} } as World,
    { deviceId: "" } as TestDevice,
    "",
  ).map(([name], i) => [name, i] as const);

  it.each(cases)("%s changes nothing", async (_name, i) => {
    const w = await world();
    const pairing = ok(
      "pairingsCreate",
      await call("pairingsCreate", { headers: w.phone.bearer }),
    );
    const pick = (device: TestDevice) => {
      const write = writes(w, device, pairing.id)[i];
      if (!write) throw new Error("no such write");
      return write;
    };
    const snapshot = async () => {
      const [row] = await t.db.execute(sql`select
        (select row_to_json(p) from pockets p where id = ${w.owner.pocketId}) as pocket,
        (select json_agg(label order by id) from devices where pocket_id = ${w.owner.pocketId}) as labels,
        (select count(*)::int from sync_records where pocket_id = ${w.owner.pocketId}) as records,
        (select count(*)::int from key_envelopes where pocket_id = ${w.owner.pocketId}) as envelopes,
        (select count(*)::int from pairings where pocket_id = ${w.owner.pocketId} and payload is null) as pairings`);
      return row;
    };
    const before = await snapshot();
    expect(
      await heldBody(w.other, pick(w.other), async () =>
        ok("devicesRevoke", await revoke(w.phone, w.other)),
      ),
    ).toBe("401 device_revoked");
    expect(await snapshot()).toEqual(before);

    const third = await addDevice(t.db, w.owner, "android", "Pixel 6");
    const now = await snapshot();
    // Signed out everywhere: the device itself isn't removed.
    expect(
      await heldBody(third, pick(third), () =>
        deleteUserSessions(t.db, w.owner.userId),
      ),
    ).toBe("401 unauthorized");
    expect(await snapshot()).toEqual(now);
  });
});

describe("removing a device", () => {
  it("ends the account's sessions that have no device yet, and no other", async () => {
    const w = await world();
    const spare = await createSession(t.db, w.owner.userId, "mobile");
    const stranger = await createTestAccount(t.db);
    ok("devicesRevoke", await revoke(w.phone, w.other));
    expect(failure(await register(spare.token))).toBe("401 unauthorized");
    ok("me", await call("me", { headers: w.phone.bearer }));
    ok("me", await call("me", { headers: stranger.bearer }));
  });

  it("and choosing it as the data home at the same moment leaves a home that is a live device", async () => {
    for (let round = 0; round < 8; round++) {
      const w = await world();
      const third = await addDevice(t.db, w.owner, "web", "Firefox");
      const [removed, off] = await Promise.all([
        revoke(w.phone, w.other),
        call("pocketSyncMode", {
          headers: third.bearer,
          body: { mode: "local", homeDeviceId: w.other.deviceId, proof: PROOF },
        }),
      ]);
      expect([removed.status, off.status].sort()).not.toEqual([200, 200]);
      const [row] = await t.db.execute<{ n: number }>(
        sql`select count(*)::int as n from pockets p join devices d on d.id = p.home_device_id
          where p.id = ${w.owner.pocketId} and d.revoked_at is not null`,
      );
      expect(row?.n).toBe(0);
    }
  });
});

describe("a full Pocket", () => {
  it("lets a session with no device yet remove one, then register; nothing else, and not once there is room", async () => {
    const w = await world();
    const fresh = await createSession(t.db, w.owner.userId, "web");
    const second = await createSession(t.db, w.owner.userId, "web");
    const bearer = { Authorization: `Bearer ${fresh.token}` };
    const remove = (headers: Record<string, string>, id: Id) =>
      call("devicesRevoke", { headers, id });
    // Two devices: it registers first, as ever.
    expect(failure(await remove(bearer, w.other.deviceId))).toBe(
      "403 forbidden",
    );
    await t.db.insert(schema.devices).values(
      Array.from({ length: LIVE_DEVICES_MAX - 2 }, () => ({
        pocketId: w.owner.pocketId,
        userId: w.owner.userId,
        platform: "web" as const,
        label: "Firefox",
        publicKey: new Uint8Array(32),
      })),
    );
    // It sees them in `me`, and removes one.
    const me = ok("me", await call("me", { headers: bearer }));
    expect(me.devices).toHaveLength(LIVE_DEVICES_MAX);
    const other = await createTestAccount(t.db);
    expect(failure(await remove(bearer, other.deviceId as Id))).toBe(
      "404 not_found",
    );
    await t.db
      .update(schema.pockets)
      .set({ syncMode: "local", homeDeviceId: w.phone.deviceId })
      .where(sql`${schema.pockets.id} = ${w.owner.pocketId}`);
    expect(failure(await remove(bearer, w.phone.deviceId))).toBe(
      "403 forbidden",
    );
    ok("devicesRevoke", await remove(bearer, w.other.deviceId));
    expect(failure(await remove(bearer, me.devices[5]?.id as Id))).toBe(
      "403 forbidden",
    );
    // Its own session stays; the other one with no device ended.
    expect((await register(fresh.token)).status).toBe(201);
    expect(failure(await register(second.token))).toBe("401 unauthorized");
  });
});

it("a removal takes its turn at once while the relay's slots are busy", async () => {
  const w = await world();
  let free = () => {};
  const gate = new Promise<void>((resolve) => {
    free = resolve;
  });
  const busy = Array.from(
    { length: RELAY_SLOTS.active + RELAY_SLOTS.waiting },
    () => withRelaySlot(w.owner.pocketId, () => gate),
  );
  expect(
    failure(
      await call("syncPull", {
        headers: w.phone.bearer,
        query: { after: "0" },
      }),
    ),
  ).toBe("429 rate_limited");
  ok("devicesRevoke", await revoke(w.phone, w.other));
  free();
  await Promise.all(busy);
});

it("registering and signing out everywhere answer 429 when the account's row stays locked", async () => {
  const w = await world();
  const fresh = await createSession(t.db, w.owner.userId, "web");
  const { POST: logoutAll } = await import("@/app/api/auth/logout-all/route");
  await t.db.transaction(async (tx) => {
    await tx.execute(
      sql`select 1 from users where id = ${w.owner.userId} for update`,
    );
    const [registered, out] = await Promise.all([
      register(fresh.token),
      logoutAll(
        new Request("http://localhost:3000/api/auth/logout-all", {
          method: "POST",
          headers: w.phone.bearer,
        }),
      ),
    ]);
    expect(registered.status).toBe(429);
    expect(out.status).toBe(429);
  });
  ok("me", await call("me", { headers: w.phone.bearer }));
}, 15_000);

it("a Pocket takes no more than its number of devices; a removed one makes room", async () => {
  const w = await world();
  await t.db.insert(schema.devices).values(
    Array.from({ length: LIVE_DEVICES_MAX - 2 }, () => ({
      pocketId: w.owner.pocketId,
      userId: w.owner.userId,
      platform: "web" as const,
      label: "Firefox",
      publicKey: new Uint8Array(32),
    })),
  );
  const session = () => createSession(t.db, w.owner.userId, "web");
  const res = await register((await session()).token);
  expect(failure(res)).toBe("409 conflict");
  expect((res.body as { error: { message: string } }).error.message).toBe(
    "Ton Pocket a déjà 50 appareils. Retires-en un pour ajouter celui-ci.",
  );
  ok("devicesRevoke", await revoke(w.phone, w.other));
  expect((await register((await session()).token)).status).toBe(201);
});

it("writes, removals, registrations and the console's commands at once never deadlock", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  for (let round = 0; round < 6; round++) {
    const w = await world();
    const third = await addDevice(t.db, w.owner, "web", "Firefox");
    const fresh = await createSession(t.db, w.owner.userId, "web");
    const answers = await Promise.all([
      call("syncPush", { headers: w.phone.bearer, body: pushBody(w.phone) }),
      register(fresh.token),
      revoke(w.phone, w.other),
      call("syncPush", { headers: w.other.bearer, body: pushBody(w.other) }),
      call("syncPull", {
        headers: third.bearer,
        query: { after: "0", receipt: "initial" },
      }),
      call("devicesUpdate", {
        headers: third.bearer,
        id: w.phone.deviceId,
        body: { label: "Mon téléphone" },
      }),
      t.db
        .execute(
          sql`select admin.account_command(${w.owner.userId}, ${round % 2 ? "end_all" : "suspend"}, null)`,
        )
        .then(() => ({ status: 200 })),
      deleteUserSessions(t.db, w.owner.userId).then(() => ({ status: 200 })),
    ]);
    for (const res of answers) expect([200, 201, 401]).toContain(res.status);
  }
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});
