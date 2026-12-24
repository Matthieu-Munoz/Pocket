// The homes of a Pocket and their keys (design §8.4): who may take a budget
// back, in what order, and what a phone's first run without sync sends.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id } from "@pocket/shared";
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
  b64,
  call,
  confirmKey,
  failure,
  hlcAt,
  ok,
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
afterEach(() => resetRelayRate());

/** The keys of four budgets, by the phone that made them. */
const K = { a: randomB64(32), b: randomB64(32), c: randomB64(32) };
const NEXT = randomB64(32);

async function world() {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const a: TestDevice = {
    deviceId: owner.deviceId as Id,
    sessionId: owner.sessionId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  const phone = (label: string) => addDevice(t.db, owner, "android", label);
  // Added first: the order of the homes isn't the order of the devices.
  const c = await phone("Pixel 4");
  const b = await phone("Pixel 6");
  return { pocketId: owner.pocketId, a, b, c, phone };
}
type World = Awaited<ReturnType<typeof world>>;

const off = (by: TestDevice, home: TestDevice, proof?: string) =>
  call("pocketSyncMode", {
    headers: by.bearer,
    body: { mode: "local", homeDeviceId: home.deviceId, proof },
  });
const on = (by: TestDevice, proof?: string) =>
  call("pocketSyncMode", {
    headers: by.bearer,
    body: { mode: "cloud", proof },
  });
const makeHome = (by: TestDevice, proof: string) =>
  call("pocketHome", { headers: by.bearer, body: { proof } });
const showKey = (by: TestDevice, proof: string, epoch: number) =>
  call("devicesKey", { headers: by.bearer, body: { proof, epoch } });
const push = (by: TestDevice, proof: string, epoch: number) =>
  call("syncPush", {
    headers: by.bearer,
    body: {
      records: [
        {
          slot: randomB64(16),
          epoch,
          hlc: hlcAt(Date.now() - 1_000, by.deviceId),
          blob: randomB64(96),
        },
      ],
      proof,
    },
  });
const pull = (by: TestDevice, after: number) =>
  call("syncPull", { headers: by.bearer, query: { after: String(after) } });

/** The home key of each phone, as `a@1`; `?@1` before it showed one, `-` for none. */
async function homes(w: World) {
  const rows = await t.db
    .select()
    .from(schema.devices)
    .where(sql`${schema.devices.pocketId} = ${w.pocketId}`);
  const names = new Map(
    Object.entries({ ...K, next: NEXT }).map(([name, proof]) => [
      verifier(proof),
      name,
    ]),
  );
  return Object.fromEntries(
    (["a", "b", "c"] as const).map((key) => {
      const row = rows.find((r) => r.id === w[key].deviceId);
      return [
        key,
        row?.homeKeyVerifier
          ? `${names.get(b64(row.homeKeyVerifier))}@${row.homeKeyEpoch}`
          : row && row.homeKeyEpoch !== null
            ? `?@${row.homeKeyEpoch}`
            : "-",
      ];
    }),
  );
}

/** A is the home with its key, as after its first run. */
async function firstHome() {
  const w = await world();
  await confirmKey(t.db, w.pocketId, K.a);
  ok("pocketSyncMode", await off(w.a, w.a, K.a));
  expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
  return w;
}

describe("a phone's first run, « Sur ce téléphone seulement »", () => {
  async function firstRun() {
    const w = await world();
    const me = ok("me", await call("me", { headers: w.a.bearer }));
    expect(me.pocket).toMatchObject({ syncMode: "cloud", keyEpoch: 1 });
    const { envelope } = ok(
      "keysEnvelopeGet",
      await call("keysEnvelopeGet", { headers: w.a.bearer }),
    );
    expect(envelope).toBeNull();
    return w;
  }

  it("names itself the home of a new Pocket, with the key it just made", async () => {
    const w = await firstRun();
    for (let i = 0; i < 2; i++) {
      // Sent again after a lost answer: the same.
      const info = ok("pocketSyncMode", await off(w.a, w.a, K.a));
      expect(info).toMatchObject({ syncMode: "local", keyEpoch: 1 });
      expect(info.homeDevice?.id).toBe(w.a.deviceId);
    }
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
    expect(ok("pocketSyncMode", await on(w.a, K.a)).keyEpoch).toBe(1);
    ok("syncPush", await push(w.a, K.a, 1));
  });

  it("only itself, only with its key, and only while the Pocket holds nothing", async () => {
    const w = await firstRun();
    expect(failure(await off(w.a, w.b, K.a))).toBe("409 key_unconfirmed");
    expect(failure(await off(w.a, w.a))).toBe("409 key_unconfirmed");
    ok(
      "keysEnvelopePut",
      await call("keysEnvelopePut", {
        headers: w.b.bearer,
        body: { kind: "recovery", epoch: 1, blob: randomB64(72) },
      }),
    );
    expect(failure(await off(w.a, w.a, K.a))).toBe("409 key_unconfirmed");
  });
});

describe("taking a budget back", () => {
  it("the first home gets its own back whatever the later homes did", async () => {
    const w = await firstHome();
    expect(ok("pocketHome", await makeHome(w.b, K.b)).keyEpoch).toBe(2);
    expect(ok("pocketHome", await makeHome(w.c, K.c)).keyEpoch).toBe(3);
    expect(await homes(w)).toEqual({ a: "a@1", b: "b@2", c: "c@3" });
    // B returns, by `pocket/home`: it ends C's way back, never A's.
    expect(ok("pocketHome", await makeHome(w.b, K.b)).keyEpoch).toBe(4);
    expect(await homes(w)).toEqual({ a: "a@1", b: "b@2", c: "-" });
    // Again and again, its number stays.
    expect(ok("pocketHome", await makeHome(w.c, K.c)).keyEpoch).toBe(5);
    expect(ok("pocketHome", await makeHome(w.b, K.b)).keyEpoch).toBe(6);
    expect(await homes(w)).toEqual({ a: "a@1", b: "b@2", c: "-" });
    // B syncs, writes, and turns sync off: A's copy isn't B's to freeze.
    ok("pocketSyncMode", await on(w.b, K.b));
    const { seq } = ok("syncPush", await push(w.b, K.b, 6));
    ok("syncPull", await pull(w.b, seq));
    ok("pocketSyncMode", await off(w.b, w.b, K.b));
    ok("pocketSyncMode", await on(w.b, K.b));
    ok("syncPush", await push(w.b, K.b, 6));
    const back = ok("pocketSyncMode", await off(w.a, w.a, K.a));
    expect(back).toMatchObject({ syncMode: "local", keyEpoch: 7 });
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
    ok("pocketSyncMode", await on(w.a, K.a));
    ok("syncPush", await push(w.a, K.a, 7));
    expect(failure(await off(w.b, w.b, K.b))).toBe("403 key_refused");
  });

  it("isn't stopped by a mark, nor by rows of the other budget it pulled", async () => {
    const w = await firstHome();
    ok("pocketHome", await makeHome(w.b, K.b));
    ok("pocketSyncMode", await on(w.b, K.b));
    const { seq } = ok("syncPush", await push(w.b, K.b, 2));
    ok("syncPush", await push(w.b, K.b, 2));
    ok("syncPull", await pull(w.a, seq));
    await t.db
      .update(schema.devices)
      .set({ stoppedAt: new Date() })
      .where(sql`${schema.devices.id} = ${w.a.deviceId}`);
    ok("pocketSyncMode", await off(w.a, w.a, K.a));
    ok("pocketSyncMode", await on(w.a, K.a));
    ok("syncPush", await push(w.a, K.a, 3));
  });

  it("a home from before proofs keeps its way back when another replaces it", async () => {
    const w = await world();
    // Sync off since before proofs: no key on record, and the phone says
    // which one it holds after its update.
    await t.db
      .update(schema.pockets)
      .set({ syncMode: "local", homeDeviceId: w.a.deviceId, lastSeq: 9 })
      .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    ok("devicesKey", await showKey(w.a, K.a, 1));
    expect(ok("pocketHome", await makeHome(w.b, K.b)).keyEpoch).toBe(2);
    expect(await homes(w)).toEqual({ a: "a@1", b: "b@2", c: "-" });
    expect(ok("pocketHome", await makeHome(w.a, K.a)).keyEpoch).toBe(3);
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
  });

  /** An older Pocket, sync off: A is the home and its app shows no key yet. B starts again and syncs. */
  async function replacedBeforeUpdate() {
    const w = await world();
    await t.db
      .update(schema.pockets)
      .set({ syncMode: "local", homeDeviceId: w.a.deviceId, lastSeq: 9 })
      .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    expect(ok("pocketHome", await makeHome(w.b, K.b)).keyEpoch).toBe(2);
    expect(await homes(w)).toEqual({ a: "?@1", b: "b@2", c: "-" });
    ok("pocketSyncMode", await on(w.b, K.b));
    const { seq } = ok("syncPush", await push(w.b, K.b, 2));
    ok("syncPull", await pull(w.b, seq));
    return w;
  }

  it("a home replaced before its app showed a key takes its budget back once it does", async () => {
    const w = await replacedBeforeUpdate();
    // Sync goes off and on meanwhile: A's copy isn't B's to freeze.
    ok("pocketSyncMode", await off(w.b, w.b, K.b));
    ok("pocketSyncMode", await on(w.b, K.b));
    // Updated, it shows its key under the epoch it knows.
    expect(failure(await showKey(w.a, K.a, 1))).toBe("409 epoch_stale");
    expect(await homes(w)).toEqual({ a: "a@1", b: "b@2", c: "-" });
    expect(ok("pocketSyncMode", await off(w.a, w.a, K.a)).keyEpoch).toBe(3);
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
    ok("pocketSyncMode", await on(w.a, K.a));
    expect(failure(await off(w.b, w.b, K.b))).toBe("403 key_refused");
  });

  it("the same when taking it back is the first thing it does, with sync on or off", async () => {
    const w = await replacedBeforeUpdate();
    ok("pocketSyncMode", await off(w.a, w.a, K.a));
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
    const v = await replacedBeforeUpdate();
    ok("pocketSyncMode", await off(v.b, v.b, K.b));
    ok("pocketHome", await makeHome(v.a, K.a));
    expect(await homes(v)).toEqual({ a: "a@1", b: "-", c: "-" });
  });

  it("a way back that ended doesn't open again with the next key shown", async () => {
    const w = await firstHome();
    ok("pocketHome", await makeHome(w.b, K.b));
    ok("pocketHome", await makeHome(w.a, K.a));
    ok("pocketSyncMode", await on(w.a, K.a));
    expect(failure(await showKey(w.b, K.b, 3))).toBe("403 key_refused");
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
    expect(failure(await off(w.b, w.b, K.b))).toBe("403 key_refused");
    // `restart` with a refused key notes nothing.
    const [before] = await t.db
      .select()
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${w.c.deviceId}`);
    const restart = await call("devicesKey", {
      headers: w.c.bearer,
      body: { proof: K.c, epoch: 1, restart: true },
    });
    expect(failure(restart)).toBe("409 epoch_stale");
    const [after] = await t.db
      .select()
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${w.c.deviceId}`);
    expect(after?.keyVerifier).toEqual(before?.keyVerifier);
  });

  it("a budget keeps its place on another phone that has its key", async () => {
    const w = await firstHome();
    ok("pocketHome", await makeHome(w.b, K.b));
    // C, paired with A before, brings A's budget back.
    expect(ok("pocketHome", await makeHome(w.c, K.a)).keyEpoch).toBe(3);
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "a@1" });
    ok("pocketSyncMode", await on(w.c, K.a));
    expect(failure(await off(w.b, w.b, K.b))).toBe("403 key_refused");
  });

  it("goes with the key it opens: a rotation ends the outgoing key's, and no other", async () => {
    const w = await firstHome();
    ok("pocketHome", await makeHome(w.b, K.b));
    ok("pocketSyncMode", await on(w.b, K.b));
    expect(await homes(w)).toEqual({ a: "a@1", b: "b@2", c: "-" });
    const step = (body: object) =>
      call("keysRotate", { headers: w.b.bearer, body: { epoch: 3, ...body } });
    ok(
      "keysRotate",
      await step({ phase: "begin", proof: K.b, next: verifier(NEXT) }),
    );
    ok(
      "keysEnvelopePut",
      await call("keysEnvelopePut", {
        headers: w.b.bearer,
        body: { kind: "recovery", epoch: 3, blob: randomB64(72), proof: NEXT },
      }),
    );
    ok("keysRotate", await step({ phase: "commit", proof: NEXT }));
    expect(await homes(w)).toEqual({ a: "a@1", b: "-", c: "-" });
    expect(ok("pocketSyncMode", await off(w.a, w.a, K.a)).keyEpoch).toBe(4);
  });

  it("turning sync off stops the copies of that budget, not the former homes of others", async () => {
    const w = await firstHome();
    ok("pocketHome", await makeHome(w.b, K.b));
    ok("pocketSyncMode", await on(w.b, K.b));
    // C has B's budget. An older home, D, hasn't shown its key yet.
    ok("devicesKey", await showKey(w.c, K.b, 2));
    const d = await w.phone("Pixel 3");
    await t.db
      .update(schema.devices)
      .set({ homeKeyEpoch: 1 })
      .where(sql`${schema.devices.id} = ${d.deviceId}`);
    ok("pocketSyncMode", await off(w.b, w.b, K.b));
    const rows = await t.db
      .select()
      .from(schema.devices)
      .where(sql`${schema.devices.pocketId} = ${w.pocketId}`);
    const stopped = [w.a, w.b, w.c, d].map(
      (phone) =>
        rows.find((row) => row.id === phone.deviceId)?.stoppedAt !== null,
    );
    expect(stopped).toEqual([false, false, true, false]);
  });

  it("ends for a phone that joins the budget in place", async () => {
    const w = await firstHome();
    ok("pocketHome", await makeHome(w.b, K.b));
    ok("pocketSyncMode", await on(w.b, K.b));
    ok("devicesKey", await showKey(w.a, K.b, 2));
    expect(await homes(w)).toEqual({ a: "-", b: "b@2", c: "-" });
    expect(failure(await off(w.a, w.a, K.a))).toBe("403 key_refused");
    // As any copy of this budget, it freezes when sync goes off.
    ok("pocketSyncMode", await off(w.b, w.b, K.b));
    const me = ok("me", await call("me", { headers: w.b.bearer }));
    const stopped = (d: TestDevice) =>
      me.devices.find((row) => row.id === d.deviceId)?.stoppedAt;
    expect(stopped(w.a)).not.toBeNull();
    expect(stopped(w.c)).not.toBeNull();
  });
});

it("a phone that shows another key is refused, and what it holds is noted for the operator", async () => {
  const w = await firstHome();
  expect(failure(await showKey(w.b, K.b, 1))).toBe("403 key_refused");
  const claim = async () => {
    const [row] = await t.db
      .select({ key: schema.devices.keyVerifier })
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${w.b.deviceId}`);
    return row?.key && b64(row.key);
  };
  expect(await claim()).toBe(verifier(K.b));
  // It still can't be named the home.
  ok("pocketSyncMode", await on(w.a, K.a));
  expect(failure(await off(w.a, w.b, K.a))).toBe("409 home_not_caught_up");
});

it("with sync off and no live home, `me` says so and any Android phone may become it", async () => {
  const w = await firstHome();
  await t.db
    .update(schema.devices)
    .set({ revokedAt: new Date() })
    .where(sql`${schema.devices.id} = ${w.a.deviceId}`);
  const me = ok("me", await call("me", { headers: w.b.bearer }));
  expect(me.pocket).toMatchObject({ syncMode: "local", homeDevice: null });
  const info = ok("pocketHome", await makeHome(w.b, K.b));
  expect(info.homeDevice?.id).toBe(w.b.deviceId);
});
