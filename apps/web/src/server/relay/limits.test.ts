// What one Pocket may use of the server: relay requests at once, database
// connections, storage, and unfinished uploads.
import { randomBytes } from "node:crypto";
import { createDb, type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { apiRoutes, type Id, MAX_PARTS, PART_BYTES } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { deleteUserSessions } from "@/server/auth/sessions";
import { createTestAccount } from "@/server/auth/testing";
import { resetUserBuckets } from "@/server/rate/user-bucket";
import { resetRelayRate } from "./rate";
import { DEVICE_SHARE_BYTES, PULL_SLICE_BYTES } from "./relay";
import { RELAY_SLOTS, withRelaySlot } from "./slots";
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
} from "./testing";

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
  state.db = t.db;
});

async function world() {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  await confirmKey(t.db, owner.pocketId);
  const phone: TestDevice = {
    deviceId: owner.deviceId as Id,
    sessionId: owner.sessionId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  return { owner, pocketId: owner.pocketId, phone };
}
const record = (device: TestDevice, bytes = 64) => ({
  slot: randomB64(16),
  epoch: 1,
  hlc: hlcAt(Date.now() - 1_000, device.deviceId),
  blob: randomB64(bytes),
});
const send = (device: TestDevice, body: object) =>
  call("syncPush", { headers: device.bearer, body: { ...body, proof: PROOF } });
const part = (device: TestDevice, index = 0) => ({
  ...record(device, PART_BYTES),
  digest: randomB64(32),
  index,
  count: 3,
});

describe("a Pocket's slots", () => {
  const POCKET = "0193a0b0-0000-7000-8000-000000000001" as Id;
  const later = () => {
    let done = () => {};
    const promise = new Promise<void>((resolve) => {
      done = resolve;
    });
    return { promise, done };
  };

  it("runs two at once, the next in turn, and refuses past the queue (429)", async () => {
    let running = 0;
    let most = 0;
    const order: number[] = [];
    const gate = later();
    const run = (i: number) =>
      withRelaySlot(POCKET, async () => {
        running += 1;
        most = Math.max(most, running);
        order.push(i);
        await gate.promise;
        running -= 1;
      });
    const room = RELAY_SLOTS.active + RELAY_SLOTS.waiting;
    const all = Array.from({ length: room }, (_, i) => run(i));
    await expect(run(room)).rejects.toMatchObject({ code: "rate_limited" });
    // Another Pocket has its own.
    await withRelaySlot(
      "0193a0b0-0000-7000-8000-000000000002" as Id,
      async () => {},
    );
    gate.done();
    await Promise.all(all);
    expect(most).toBe(RELAY_SLOTS.active);
    expect(order).toEqual(Array.from({ length: room }, (_, i) => i));
  });

  it("frees the slot of a failed run, and drops a request given up while waiting", async () => {
    const gate = later();
    const busy = [0, 1].map(() => withRelaySlot(POCKET, () => gate.promise));
    const left = new AbortController();
    const ran = vi.fn(async () => {});
    const waiting = withRelaySlot(POCKET, ran, left.signal);
    left.abort();
    await expect(waiting).rejects.toBe(left.signal.reason);
    await expect(withRelaySlot(POCKET, ran, left.signal)).rejects.toBe(
      left.signal.reason,
    );
    expect(ran).not.toHaveBeenCalled();
    gate.done();
    await Promise.all(busy);
    for (let i = 0; i < 4; i++) {
      await expect(
        withRelaySlot(POCKET, () => Promise.reject(new Error("no"))),
      ).rejects.toThrow("no");
    }
    await withRelaySlot(POCKET, ran);
    expect(ran).toHaveBeenCalledTimes(1);
  });
});

it("a lock held for too long ends the push with a 429 to retry, and nothing written", async () => {
  const w = await world();
  await t.db.transaction(async (tx) => {
    await tx.execute(
      sql`select 1 from pockets where id = ${w.pocketId} for update`,
    );
    const res = await send(w.phone, { records: [record(w.phone)] });
    expect(failure(res)).toBe("429 rate_limited");
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
  expect(
    ok("syncPush", await send(w.phone, { records: [record(w.phone)] })).seq,
  ).toBe(1);
}, 15_000);

it("sessions and health answer from their own connections while the main pool is full", async () => {
  const w = await world();
  const main = createDb(t.url, { max: 1 });
  const sessions = createDb(t.url, { max: 1 });
  const pools = globalThis as { db?: Db; sessionDb?: Db };
  Object.assign(pools, { db: main, sessionDb: sessions });
  state.db = main;
  let free = () => {};
  const held = new Promise<void>((resolve) => {
    free = resolve;
  });
  const full = main.transaction(async (tx) => {
    await tx.execute(sql`select 1`);
    await held;
  });
  try {
    const { GET: session } = await import("@/app/api/auth/session/route");
    const { GET: health } = await import("@/app/api/health/route");
    const [a, b] = await Promise.all([
      session(
        new Request("http://localhost:3000/", { headers: w.phone.bearer }),
      ),
      health(new Request("http://localhost:3000/")),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
  } finally {
    free();
    await full;
    delete pools.db;
    delete pools.sessionDb;
    await main.$client.end();
    await sessions.$client.end();
  }
});

it("counts a push's records before it reads them", async () => {
  const w = await world();
  const started = performance.now();
  const res = await call("syncPush", {
    headers: w.phone.bearer,
    rawBody: `{"records":[${"{},".repeat(300_000)}{}]}`,
  });
  expect(failure(res)).toBe("413 too_large");
  expect(performance.now() - started).toBeLessThan(1_000);
});

describe("a row larger than a page", () => {
  /** A row of `bytes` in the Pocket, as an upload in parts leaves it. */
  async function largeRow(w: Awaited<ReturnType<typeof world>>, bytes: number) {
    const blob = randomBytes(bytes);
    const row = record(w.phone);
    await t.db.insert(schema.syncRecords).values({
      pocketId: w.pocketId,
      slot: new Uint8Array(Buffer.from(row.slot, "base64url")),
      epoch: 1,
      hlc: row.hlc,
      seq: 1,
      blob: new Uint8Array(blob),
      size: bytes,
    });
    await t.db
      .update(schema.pockets)
      .set({ lastSeq: 1 })
      .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    return { ...row, blob: blob.toString("base64url") };
  }
  const get = async (device: TestDevice, after = 0) => {
    const { GET } = await import("@/app/api/sync/changes/route");
    return GET(
      new Request(
        `http://localhost:3000/api/sync/changes?after=${after}&receipt=initial`,
        { headers: device.bearer },
      ),
    );
  };

  it("arrives whole, in the page's usual form, whatever its size", async () => {
    // Around a whole number of slices: the last one full, short, or empty.
    for (const bytes of [
      2 * PULL_SLICE_BYTES,
      2 * PULL_SLICE_BYTES + 1,
      3 * PULL_SLICE_BYTES - 1,
    ]) {
      const w = await world();
      const row = await largeRow(w, bytes);
      const res = await get(w.phone);
      expect(res.headers.get("content-type")).toBe("application/json");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      const page = apiRoutes.syncPull.response.parse(await res.json());
      expect(page).toMatchObject({ seq: 1, more: false, head: 1 });
      expect(page.receipt).toBeDefined();
      // Not `toEqual`: a failure would print megabytes.
      expect(page.records).toHaveLength(1);
      const { blob, ...rest } = page.records[0] ?? { blob: "" };
      expect(blob === row.blob).toBe(true);
      expect(rest).toEqual({ slot: row.slot, epoch: 1, hlc: row.hlc });
    }
  });

  it("is cut short when the row or the session changes meanwhile", async () => {
    const changes = [
      (w: Awaited<ReturnType<typeof world>>) =>
        t.db
          .update(schema.syncRecords)
          .set({ seq: 2 })
          .where(sql`${schema.syncRecords.pocketId} = ${w.pocketId}`),
      (w: Awaited<ReturnType<typeof world>>) =>
        deleteUserSessions(t.db, w.owner.userId),
    ];
    for (const change of changes) {
      const w = await world();
      await largeRow(w, 6 * PULL_SLICE_BYTES);
      const reader = (await get(w.phone)).body?.getReader();
      expect((await reader?.read())?.done).toBe(false);
      await change(w);
      const rest = async () => {
        while (!(await reader?.read())?.done);
      };
      await expect(rest()).rejects.toThrow(/row or session changed/);
    }
  });
});

describe("a Pocket whose key isn't confirmed yet", () => {
  /** A Pocket from before proofs: the envelope is the phone's; two more devices. */
  async function older() {
    const w = await world();
    await t.db
      .update(schema.pockets)
      .set({ keyVerifier: null, lastSeq: 1 })
      .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    await t.db.insert(schema.keyEnvelopes).values({
      pocketId: w.pocketId,
      kind: "recovery",
      epoch: 1,
      blob: new Uint8Array(72),
      writtenBy: w.phone.deviceId,
    });
    const tablet = await addDevice(t.db, w.owner, "android", "Pixel Tablet");
    const browser = await addDevice(t.db, w.owner, "web", "Firefox");
    return { ...w, tablet, browser };
  }
  const OTHER = randomB64(32);
  const pushAs = (device: TestDevice, proof?: string) =>
    call("syncPush", {
      headers: device.bearer,
      body: { records: [record(device)], proof },
    });
  const fillAs = (pocketId: Id, device: TestDevice, megabytes: number) =>
    t.db.execute(
      sql`insert into sync_records (pocket_id, slot, epoch, hlc, seq, blob, size, device_id)
        select ${pocketId}, decode(md5(random()::text), 'hex'), 1, '0', 0, decode(repeat('00', 1024 * 1024), 'hex'), 1024 * 1024, ${device.deviceId}
        from generate_series(1, ${megabytes}::int)`,
    );
  const rowsOf = async (device: TestDevice) => {
    const [row] = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from sync_records where device_id = ${device.deviceId}`,
    );
    return row?.n;
  };

  it("a device keeps a small share there, the envelope's writer and those with its key the whole", async () => {
    const w = await older();
    for (const device of [w.phone, w.tablet, w.browser]) {
      await fillAs(w.pocketId, device, DEVICE_SHARE_BYTES / 1024 / 1024);
    }
    ok("syncPush", await pushAs(w.phone, PROOF));
    ok("syncPush", await pushAs(w.tablet, PROOF));
    for (const proof of [OTHER, undefined]) {
      expect(failure(await pushAs(w.browser, proof))).toBe("413 too_large");
    }
    // Once the key is confirmed, the Pocket's quota is the only limit.
    await confirmKey(t.db, w.pocketId);
    ok("syncPush", await pushAs(w.browser, PROOF));
  });

  it("removing a device that claims another key removes its rows; one that claims none keeps them", async () => {
    const w = await older();
    ok("syncPush", await pushAs(w.phone, PROOF));
    ok("syncPush", await pushAs(w.browser, OTHER));
    // An app from before proofs.
    ok("syncPush", await pushAs(w.tablet));
    await t.db
      .update(schema.devices)
      .set({ keyVerifier: null })
      .where(sql`${schema.devices.id} = ${w.tablet.deviceId}`);
    for (const device of [w.browser, w.tablet]) {
      ok(
        "devicesRevoke",
        await call("devicesRevoke", {
          headers: w.phone.bearer,
          id: device.deviceId,
        }),
      );
    }
    expect(await rowsOf(w.browser)).toBe(0);
    expect(await rowsOf(w.tablet)).toBe(1);
    expect(await rowsOf(w.phone)).toBe(1);
  });

  it("removes no row while the envelope's writer claims nothing, nor in a confirmed Pocket", async () => {
    const [silent, confirmed] = [await older(), await older()];
    for (const w of [silent, confirmed]) {
      ok("syncPush", await pushAs(w.browser, OTHER));
    }
    await t.db
      .update(schema.devices)
      .set({ keyVerifier: null })
      .where(sql`${schema.devices.id} = ${silent.phone.deviceId}`);
    await t.db.execute(
      sql`update pockets set key_verifier = (select key_verifier from devices where id = ${confirmed.phone.deviceId}) where id = ${confirmed.pocketId}`,
    );
    for (const w of [silent, confirmed]) {
      ok(
        "devicesRevoke",
        await call("devicesRevoke", {
          headers: w.phone.bearer,
          id: w.browser.deviceId,
        }),
      );
      expect(await rowsOf(w.browser)).toBe(1);
    }
  });
});

describe("storage", () => {
  const fill = (pocketId: Id, megabytes: number) =>
    t.db.execute(
      sql`insert into sync_records (pocket_id, slot, epoch, hlc, seq, blob, size)
        select ${pocketId}, decode(md5(random()::text), 'hex'), 1, '0', 0, blob, octet_length(blob)
        from (select decode(repeat('00', 1024 * 1024 * 16), 'hex') as blob from generate_series(1, ${megabytes / 16})) b`,
    );

  it("a Pocket at its quota takes no more bytes, unfinished uploads counted; smaller versions still go through", async () => {
    const w = await world();
    const big = record(w.phone, 60_000);
    ok("syncPush", await send(w.phone, { records: [big] }));
    await fill(w.pocketId, 240);
    const [{ n } = { n: 0 }] = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from sync_records where pocket_id = ${w.pocketId}`,
    );
    expect(n).toBe(16);
    ok("syncPush", await send(w.phone, { records: [record(w.phone)] }));
    await fill(w.pocketId, 16);
    expect(failure(await send(w.phone, { records: [record(w.phone)] }))).toBe(
      "413 too_large",
    );
    expect(
      failure(await send(w.phone, { records: [], part: part(w.phone) })),
    ).toBe("413 too_large");
    const smaller = {
      ...record(w.phone),
      slot: big.slot,
      hlc: hlcAt(Date.now(), w.phone.deviceId),
    };
    ok("syncPush", await send(w.phone, { records: [smaller] }));
  }, 60_000);

  it("drops uploads left unfinished for a day", async () => {
    const [old, recent, now] = [await world(), await world(), await world()];
    for (const w of [old, recent]) {
      ok("syncPush", await send(w.phone, { records: [], part: part(w.phone) }));
    }
    await t.db
      .update(schema.syncParts)
      .set({ createdAt: new Date(Date.now() - 25 * 3_600_000) })
      .where(sql`${schema.syncParts.pocketId} = ${old.pocketId}`);
    ok(
      "syncPush",
      await send(now.phone, { records: [], part: part(now.phone) }),
    );
    const left = await t.db
      .select({ pocketId: schema.syncParts.pocketId })
      .from(schema.syncParts);
    expect(left.map((r) => r.pocketId).sort()).toEqual(
      [recent.pocketId, now.pocketId].sort(),
    );
    expect(MAX_PARTS * PART_BYTES).toBeLessThan(256 * 1024 * 1024);
  });
});
