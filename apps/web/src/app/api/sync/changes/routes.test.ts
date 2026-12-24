// The encrypted relay (local-first plan, Task R2): GET and POST
// sync/changes through their route modules. Blobs are random bytes: the
// server never parses one.

import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  BLOB_MAX_BYTES,
  base64urlToBytes,
  CLOCK_SKEW_MAX_MS,
  clockSkewErrorBodySchema,
  deriveKeys,
  type Id,
  idFor,
  offerRecords,
  openRecord,
  PART_BYTES,
  PUSH_MAX_RECORDS,
  parseRecord,
  pushSealed,
  type SealedRecordWire,
  type SyncPushRequest,
  webCryptoProvider,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { recordsFromWorld } from "@pocket/shared/fixtures/state-from-world";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  RELAY_RATE,
  resetRelayRate,
  takeRelayRequest,
} from "@/server/relay/rate";
import { pullChanges } from "@/server/relay/relay";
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
});
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  resetRelayRate();
  vi.restoreAllMocks();
});

type World = { owner: TestAccount; phone: TestDevice; browser: TestDevice };

async function world(): Promise<World> {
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
  const browser = await addDevice(t.db, owner, "web", "Firefox sur Mac");
  await confirmKey(t.db, owner.pocketId);
  return { owner, phone, browser };
}

let tick = 0;
/** A record sealed "now" (each call a little later), with a random slot and blob. */
function sealed(
  device: TestDevice,
  over: Partial<SealedRecordWire> & { at?: number } = {},
): SealedRecordWire {
  const { at, ...rest } = over;
  tick += 1;
  return {
    slot: randomB64(16),
    epoch: 1,
    hlc: hlcAt(at ?? Date.now() - 60_000 + tick, device.deviceId),
    blob: randomB64(96),
    ...rest,
  };
}

/** How many records the server holds for the Pocket. */
async function storedRecords(pocketId: Id): Promise<number> {
  const [row] = await t.db.execute<{ n: number }>(
    sql`select count(*)::int as n from sync_records where pocket_id = ${pocketId}`,
  );
  return row?.n ?? -1;
}

const push = (device: TestDevice, records: SealedRecordWire[]) =>
  call("syncPush", { headers: device.bearer, body: { records, proof: PROOF } });
const pull = (device: TestDevice, after: number) =>
  call("syncPull", { headers: device.bearer, query: { after: String(after) } });

describe("POST sync/changes", () => {
  it("keeps new records, bumps seq for each, and hands them to the other devices", async () => {
    const w = await world();
    const a = sealed(w.phone);
    const b = sealed(w.phone);
    const res = ok("syncPush", await push(w.phone, [a, b]));
    expect(res).toEqual({ seq: 2, superseded: [] });

    const page = ok("syncPull", await pull(w.browser, 0));
    expect(page).toEqual({ records: [a, b], seq: 2, more: false, head: 2 });
    expect(ok("syncPull", await pull(w.browser, 2))).toEqual({
      records: [],
      seq: 2,
      more: false,
      head: 2,
    });
  });

  it("keeps a version only if its HLC beats the stored one, else answers superseded", async () => {
    const w = await world();
    const now = Date.now() - 10_000;
    const first = sealed(w.phone, { at: now });
    ok("syncPush", await push(w.phone, [first]));

    // An older version of the same slot loses: the server's row stays.
    const older = sealed(w.browser, { slot: first.slot, at: now - 5_000 });
    expect(ok("syncPush", await push(w.browser, [older]))).toEqual({
      seq: 1,
      superseded: [{ slot: first.slot, hlc: first.hlc }],
    });
    // The same version again (a retried push) changes nothing.
    expect(ok("syncPush", await push(w.phone, [first]))).toEqual({
      seq: 1,
      superseded: [],
    });
    // A newer one wins and moves to the end of the log.
    const newer = sealed(w.browser, { slot: first.slot, at: now + 5_000 });
    expect(ok("syncPush", await push(w.browser, [newer]))).toEqual({
      seq: 2,
      superseded: [],
    });
    expect(ok("syncPull", await pull(w.phone, 1)).records).toEqual([newer]);
    const rows = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from sync_records where pocket_id = ${w.owner.pocketId}`,
    );
    expect(rows[0]?.n).toBe(1);
  });

  it("refuses a blob over 64 KB, a push over 500 records or over 1 MB with too_large", async () => {
    const w = await world();
    const big = sealed(w.phone, { blob: randomB64(BLOB_MAX_BYTES + 1) });
    expect(failure(await push(w.phone, [big]))).toBe("413 too_large");
    const atLimit = sealed(w.phone, { blob: randomB64(BLOB_MAX_BYTES) });
    expect(ok("syncPush", await push(w.phone, [atLimit])).seq).toBe(1);

    const many = Array.from({ length: PUSH_MAX_RECORDS + 1 }, () =>
      sealed(w.phone, { blob: randomB64(32) }),
    );
    expect(failure(await push(w.phone, many))).toBe("413 too_large");
    const heavy = Array.from({ length: 17 }, () =>
      sealed(w.phone, { blob: randomB64(BLOB_MAX_BYTES - 1024) }),
    );
    expect(failure(await push(w.phone, heavy))).toBe("413 too_large");
    expect(ok("syncPull", await pull(w.phone, 0)).seq).toBe(1);
  });

  it("refuses an HLC more than 5 minutes ahead with clock_skew and the server's time", async () => {
    const w = await world();
    const ahead = sealed(w.phone, {
      at: Date.now() + CLOCK_SKEW_MAX_MS + 60_000,
    });
    const res = await push(w.phone, [sealed(w.phone), ahead]);
    expect(failure(res)).toBe("409 clock_skew");
    const body = clockSkewErrorBodySchema.parse(res.body);
    expect(
      Math.abs(Date.parse(body.error.serverTime) - Date.now()),
    ).toBeLessThan(10_000);
    // Nothing of the push was kept.
    expect(ok("syncPull", await pull(w.phone, 0)).records).toEqual([]);

    const slightlyAhead = sealed(w.phone, { at: Date.now() + 60_000 });
    expect(ok("syncPush", await push(w.phone, [slightlyAhead])).seq).toBe(1);
  });

  it("accepts the current and the pending epoch only (epoch_stale otherwise), each with its own key's proof", async () => {
    const w = await world();
    const next = randomB64(32);
    const pushed = (epoch: number, proof: string) =>
      call("syncPush", {
        headers: w.phone.bearer,
        body: { records: [sealed(w.phone, { epoch })], proof },
      });
    expect(failure(await pushed(2, next))).toBe("409 epoch_stale");
    ok(
      "keysRotate",
      await call("keysRotate", {
        headers: w.phone.bearer,
        body: {
          phase: "begin",
          epoch: 2,
          proof: PROOF,
          next: verifier(next),
        },
      }),
    );
    ok("syncPush", await pushed(1, PROOF));
    ok("syncPush", await pushed(2, next));
    expect(failure(await pushed(2, PROOF))).toBe("403 key_refused");
    expect(failure(await pushed(1, next))).toBe("403 key_refused");
    await t.db
      .update(schema.pockets)
      .set({ keyEpoch: 2, pendingKeyEpoch: null })
      .where(sql`${schema.pockets.id} = ${w.owner.pocketId}`);
    expect(failure(await pushed(1, PROOF))).toBe("409 epoch_stale");
  });

  it("while Cloud Sync is off, refuses every device's push, the data home's included, and every pull (sync_off)", async () => {
    const w = await world();
    const { seq } = ok("syncPush", await push(w.phone, [sealed(w.phone)]));
    ok("syncPull", await pull(w.phone, seq));
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
      }),
    );
    expect(failure(await push(w.browser, [sealed(w.browser)]))).toBe(
      "409 sync_off",
    );
    expect(failure(await push(w.phone, [sealed(w.phone)]))).toBe(
      "409 sync_off",
    );
    expect(failure(await pull(w.browser, 0))).toBe("409 sync_off");
    expect(failure(await pull(w.phone, 0))).toBe("409 sync_off");
    expect(await storedRecords(w.owner.pocketId)).toBe(0);
  });

  it("keeps nothing the data home flushes after sync went off elsewhere (§8.3 step 3)", async () => {
    // Cloud Sync on; the phone goes offline with 3 records in its outbox;
    // the web turns sync off with the phone as data home; the phone comes
    // back and flushes its outbox.
    const w = await world();
    ok("syncPush", await push(w.phone, [sealed(w.phone)]));
    // Caught up (the home must be, design §8.3 step 1).
    const page = ok("syncPull", await pull(w.phone, 0));
    ok("syncPull", await pull(w.phone, page.seq));
    const outbox = [sealed(w.phone), sealed(w.phone), sealed(w.phone)];
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.browser.cookie,
        body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
      }),
    );
    expect(await storedRecords(w.owner.pocketId)).toBe(0);
    expect(failure(await push(w.phone, outbox))).toBe("409 sync_off");
    expect(await storedRecords(w.owner.pocketId)).toBe(0);
  });

  it("turns sync on in design §8.2's order: the mode, then the home's envelope and records", async () => {
    const w = await world();
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
      }),
    );
    const records = [sealed(w.phone), sealed(w.phone)];
    // While the mode is still local, the home's upload is refused too.
    expect(failure(await push(w.phone, records))).toBe("409 sync_off");
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "cloud", proof: PROOF },
      }),
    );
    ok(
      "keysEnvelopePut",
      await call("keysEnvelopePut", {
        headers: w.phone.bearer,
        body: { kind: "recovery", epoch: 1, blob: randomB64(72), proof: PROOF },
      }),
    );
    // Turning sync off kept `last_seq` at 1 at least (the legacy sync's
    // marker, Phase 7 S1): the relay's first seq is then 2.
    expect(ok("syncPush", await push(w.phone, records))).toEqual({
      seq: 3,
      superseded: [],
    });
    ok(
      "devicesKey",
      await call("devicesKey", {
        headers: w.browser.bearer,
        body: { epoch: 1, proof: PROOF, restart: true },
      }),
    );
    expect(ok("syncPull", await pull(w.browser, 0))).toEqual({
      records,
      seq: 3,
      more: false,
      head: 3,
    });
  });

  it("reads a slot as its 16 bytes: two spellings of the same bytes are one slot", async () => {
    const w = await world();
    // Both pass the wire schema; base64url decodes both to 16 zero bytes.
    const first = sealed(w.phone, { slot: "AAAAAAAAAAAAAAAAAAAAAA" });
    const second = sealed(w.phone, { slot: "AAAAAAAAAAAAAAAAAAAAAB" });
    expect(ok("syncPush", await push(w.phone, [first, second]))).toEqual({
      seq: 1,
      superseded: [],
    });
    expect(ok("syncPull", await pull(w.browser, 0)).records).toEqual([
      { ...second, slot: first.slot },
    ]);
    // An older version under the other spelling loses to the stored one.
    const older = sealed(w.browser, {
      slot: "AAAAAAAAAAAAAAAAAAAAAB",
      at: Date.now() - 3_600_000,
    });
    expect(ok("syncPush", await push(w.browser, [older]))).toEqual({
      seq: 1,
      superseded: [{ slot: first.slot, hlc: second.hlc }],
    });
  });

  it("needs a registered device, and a body that parses", async () => {
    const w = await world();
    const { createSession } = await import("@/server/auth/sessions");
    const { token } = await createSession(t.db, w.owner.userId, "web");
    const unregistered = await call("syncPush", {
      headers: { Cookie: `pocket_session=${token}` },
      body: { records: [sealed(w.phone)] },
    });
    expect(failure(unregistered)).toBe("403 forbidden");
    const badSlot = sealed(w.phone, { slot: randomB64(8) });
    expect(failure(await push(w.phone, [badSlot]))).toBe("400 invalid");
    expect(failure(await push(w.phone, []))).toBe("400 invalid");
    expect(
      failure(
        await call("syncPull", {
          headers: w.phone.bearer,
          query: { after: "-1" },
        }),
      ),
    ).toBe("400 invalid");
  });
});

describe("GET sync/changes", () => {
  it("pages by seq with more, and a cursor that resumes where a page stopped", async () => {
    const w = await world();
    const records = Array.from({ length: 5 }, () => sealed(w.phone));
    ok("syncPush", await push(w.phone, records));

    const pages = [];
    let after = 0;
    for (;;) {
      const page = await pullChanges(t.db, w.owner.pocketId, after, {
        limit: 2,
      });
      pages.push(page.records.length);
      // Every page says the Pocket's newest seq (the first sync's progress).
      expect(page.head).toBe(5);
      after = page.seq;
      if (!page.more) break;
    }
    expect(pages).toEqual([2, 2, 1]);
    expect(after).toBe(5);

    // A page also stops at its byte budget, never empty.
    const byBytes = await pullChanges(t.db, w.owner.pocketId, 0, {
      maxBytes: 100,
    });
    expect(byBytes).toMatchObject({ seq: 1, more: true });
    expect(byBytes.records).toHaveLength(1);
  });

  it("answers the Pocket's seq and nothing when the cursor is ahead of it", async () => {
    const w = await world();
    ok("syncPush", await push(w.phone, [sealed(w.phone)]));
    expect(ok("syncPull", await pull(w.phone, 40))).toEqual({
      records: [],
      seq: 1,
      more: false,
      head: 1,
    });
  });
});

describe("the relay's limits and logs", () => {
  it("rate-limits each device: 429 rate_limited with Retry-After", async () => {
    const w = await world();
    for (let i = 0; i < RELAY_RATE.max; i++) takeRelayRequest(w.phone.deviceId);
    const res = await push(w.phone, [sealed(w.phone)]);
    expect(failure(res)).toBe("429 rate_limited");
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(failure(await pull(w.phone, 0))).toBe("429 rate_limited");
    // The browser has its own budget.
    expect(ok("syncPull", await pull(w.browser, 0)).records).toEqual([]);
  });

  it("never logs a blob or a data field: ids, sizes and codes only", async () => {
    const lines: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(
          args
            .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
            .join(" "),
        );
      });
    }
    const w = await world();
    const kept = sealed(w.phone);
    const records = [kept, sealed(w.phone)];
    ok("syncPush", await push(w.phone, records));
    const loser = sealed(w.browser, {
      slot: kept.slot,
      at: Date.now() - 3_600_000,
    });
    ok("syncPush", await push(w.browser, [loser]));
    ok("syncPull", await pull(w.browser, 0));
    const stale = sealed(w.phone, { epoch: 9 });
    await push(w.phone, [stale]);
    const big = sealed(w.phone, { blob: randomB64(BLOB_MAX_BYTES + 1) });
    await push(w.phone, [big]);

    expect(lines.length).toBeGreaterThan(0);
    const all = lines.join("\n");
    for (const r of [...records, loser, stale, big]) {
      expect(all).not.toContain(r.blob);
      expect(all).not.toContain(r.blob.slice(0, 16));
    }
    expect(all).not.toMatch(/\bdata\b/);
    expect(all).toContain(w.phone.deviceId);
    expect(all).toContain("epoch_stale");
  });
});

describe("the day's totals (docs/admin/03-metrics.md)", () => {
  const totals = async (kind: "push" | "pull") => {
    const [row] = await t.db.execute<{ attempts: number; failures: number }>(
      sql`select attempts::int,failures::int from admin.counters where kind=${kind}`,
    );
    return row ?? { attempts: 0, failures: 0 };
  };

  it("counts each call and each failure, and nothing for a refusal by the limit", async () => {
    const { phone } = await world();
    const before = await totals("pull");
    ok("syncPull", await pull(phone, 0));
    expect(await totals("pull")).toEqual({
      ...before,
      attempts: before.attempts + 1,
    });
    for (let i = 0; i < RELAY_RATE.max; i++) takeRelayRequest(phone.deviceId);
    expect(failure(await pull(phone, 0))).toBe("429 rate_limited");
    expect((await totals("pull")).attempts).toBe(before.attempts + 1);
  });

  it("a held counter delays a call by its limit, never blocks or fails it", async () => {
    const { phone } = await world();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await t.db.transaction(async (tx) => {
      await tx.execute(sql`lock table admin.counters in exclusive mode`);
      expect(ok("syncPull", await pull(phone, 0)).records).toEqual([]);
    });
    expect(warn).toHaveBeenCalledWith("[relay] metrics unavailable");
  });
});

describe("lossless recovery", () => {
  it("hides interrupted parts and checks the exact ciphertext before assigning one sequence", async () => {
    const w = await world();
    const row = sealed(w.phone, { blob: randomB64(2 * PART_BYTES + 1) });
    // This Pocket's key isn't confirmed: the relay takes any proof.
    const proof = randomB64(32);
    const requests: SyncPushRequest[] = [];
    const send = (body: SyncPushRequest) =>
      call("syncPush", {
        headers: w.phone.bearer,
        body: { ...body, proof: PROOF },
      });
    const api = {
      syncPush: async ({ body }: { body: SyncPushRequest }) => {
        requests.push(body);
        expect(JSON.stringify(body).length).toBeLessThan(1048576);
        if (requests.length === 3) throw new Error("disconnect");
        return ok("syncPush", await send(body));
      },
    };
    await expect(pushSealed(api, [row], proof)).rejects.toThrow("disconnect");
    expect(await storedRecords(w.owner.pocketId)).toBe(0);
    const last = requests[2]?.part;
    if (!last) throw new Error("expected last part");
    expect(
      failure(
        await send({ records: [], part: { ...last, digest: randomB64(32) } }),
      ),
    ).toBe("403 forbidden");
    expect(
      failure(
        await call("syncPush", {
          headers: w.browser.bearer,
          body: { records: [], part: last, proof: PROOF },
        }),
      ),
    ).toBe("403 forbidden");
    expect(await storedRecords(w.owner.pocketId)).toBe(0);
    for (let retry = 0; retry < 2; retry++) {
      expect(await pushSealed(api, [row], proof)).toMatchObject({
        seq: 1,
        superseded: [],
        verified: last.digest,
      });
      expect(ok("syncPull", await pull(w.browser, 0)).records).toEqual([row]);
    }
    expect(
      await t.db
        .select()
        .from(schema.syncParts)
        .where(sql`device_id=${w.phone.deviceId}`),
    ).toHaveLength(0);
    const newer = sealed(w.browser, { slot: row.slot });
    await push(w.browser, [newer]);
    expect((await pushSealed(api, [row], proof)).superseded).toEqual([
      { slot: row.slot, hlc: newer.hlc },
    ]);
    expect(ok("syncPull", await pull(w.browser, 0)).records).toEqual([newer]);
  });
  it("detects reused sequence numbers, withholds credit until commit and respects stopped copies", async () => {
    const w = await world();
    const ask = (after: number, receipt: string) =>
      call("syncPull", {
        headers: w.phone.bearer,
        query: { after: String(after), receipt },
      });
    const old = sealed(w.browser);
    await push(w.browser, [old]);
    const before = ok("syncPull", await ask(0, "initial"));
    if (!before.receipt) throw new Error("no receipt");
    const id = sql`${schema.devices.id}=${w.phone.deviceId}`;
    await t.db.update(schema.devices).set({ pullReceipt: null }).where(id);
    await t.db
      .delete(schema.syncRecords)
      .where(sql`pocket_id=${w.owner.pocketId}`);
    await t.db
      .update(schema.pockets)
      .set({ lastSeq: 0 })
      .where(sql`id=${w.owner.pocketId}`);
    const other = sealed(w.browser);
    await push(w.browser, [other]);
    const replay = ok("syncPull", await ask(1, before.receipt));
    expect(replay).toMatchObject({ records: [other], replay: true, seq: 1 });
    expect(replay.receipt).not.toBe(before.receipt);
    const credit = async () =>
      (await t.db.select().from(schema.devices).where(id))[0]?.pulledSeq;
    expect(await credit()).toBe(0);
    if (!replay.receipt) throw new Error("no replay receipt");
    expect(ok("syncPull", await ask(1, replay.receipt)).records).toEqual([]);
    expect(await credit()).toBe(1);
    expect(ok("syncPull", await ask(99, replay.receipt))).toMatchObject({
      replay: true,
      seq: 1,
      records: [other],
    });
    await t.db.update(schema.devices).set({ stoppedAt: new Date() }).where(id);
    expect(failure(await ask(1, before.receipt))).toBe("409 sync_off");
    expect(
      (await t.db.select().from(schema.devices).where(id))[0]?.stoppedAt,
    ).toBeTruthy();
  });
});

it("detects a restore between push and pull, including another push before detection", async () => {
  const w = await world();
  const ask = (receipt: string) =>
    call("syncPull", {
      headers: w.phone.bearer,
      query: { after: "0", receipt },
    });
  const start = ok("syncPull", await ask("initial")).receipt;
  if (!start) throw new Error("expected first receipt");
  const send = async (receipt: string, record: SealedRecordWire) =>
    ok(
      "syncPush",
      await call("syncPush", {
        headers: w.phone.bearer,
        body: { records: [record], receipt, proof: PROOF },
      }),
    );
  const ack = await send(start, sealed(w.phone));
  if (!ack.receipt) throw new Error("expected acknowledged checkpoint");
  expect(ack.receipt).not.toBe(start);
  // Restore the database state before the push, reusing seq=1.
  await t.db
    .update(schema.devices)
    .set({ pullReceipt: start })
    .where(sql`id=${w.phone.deviceId}`);
  await t.db
    .delete(schema.syncRecords)
    .where(sql`pocket_id=${w.owner.pocketId}`);
  await t.db
    .update(schema.pockets)
    .set({ lastSeq: 0 })
    .where(sql`id=${w.owner.pocketId}`);
  const later = sealed(w.phone);
  expect((await send(ack.receipt, later)).receipt).toBeUndefined();
  expect(ok("syncPull", await ask(ack.receipt))).toMatchObject({
    replay: true,
    records: [later],
    seq: 1,
  });
});

it("re-seals a legacy transaction over 1 MiB and a fresh reader opens all fields across page boundaries", async () => {
  const w = await world();
  const provider = webCryptoProvider(globalThis.crypto);
  const keys = await deriveKeys(provider, new Uint8Array(32).fill(9), 1);
  const pocketId = w.owner.pocketId;
  const [first, large, last] = recordsFromWorld(exampleWorld).filter(
    (r) => r.kind === "transaction",
  );
  if (!first || !last || large?.kind !== "transaction" || !large.data)
    throw new Error("expected three transactions");
  const record = {
    ...large,
    data: {
      ...large.data,
      tags: Array.from({ length: 27000 }, (_, i) => idFor("tag", [`tag-${i}`])),
    },
  };
  expect(parseRecord(record).ok).toBe(true);
  const api = {
    syncPush: async ({ body }: { body: SyncPushRequest }) =>
      ok(
        "syncPush",
        await call("syncPush", {
          headers: w.phone.bearer,
          body: { ...body, proof: PROOF },
        }),
      ),
  };
  const offered = [first, record, last];
  await offerRecords({ api, provider, pocketId }, keys, offered);
  let after = 0;
  for (const expected of offered) {
    const page = ok("syncPull", await pull(w.browser, after));
    expect(page.records).toHaveLength(1);
    const row = page.records[0];
    if (!row) throw new Error("missing row");
    const plain = await openRecord(
      provider,
      keys,
      { pocketId, slot: base64urlToBytes(row.slot), hlc: row.hlc },
      base64urlToBytes(row.blob),
    );
    expect(plain).toEqual(expected);
    after = page.seq;
  }
  expect(after).toBe(3);
});

it("clears incomplete ciphertext on sync-off and rejects any continuation", async () => {
  const w = await world();
  const part = {
    ...sealed(w.phone, { blob: randomB64(PART_BYTES) }),
    digest: randomB64(32),
    count: 2,
    index: 0,
  };
  const send = () =>
    call("syncPush", {
      headers: w.phone.bearer,
      body: { records: [], part, proof: PROOF },
    });
  expect(ok("syncPush", await send()).staged).toBe(0);
  const parts = () =>
    t.db
      .select({ index: schema.syncParts.part })
      .from(schema.syncParts)
      .where(sql`device_id=${w.phone.deviceId}`);
  expect(await parts()).toHaveLength(1);
  ok(
    "pocketSyncMode",
    await call("pocketSyncMode", {
      headers: w.phone.bearer,
      body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
    }),
  );
  expect(await parts()).toHaveLength(0);
  expect(failure(await send())).toBe("409 sync_off");
});
