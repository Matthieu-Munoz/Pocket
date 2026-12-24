// POST sync once the legacy routes are read-only (local-first plan, Task B1;
// design §11.3): the owner's old queue is accepted, batch after batch, until
// the migration has passed its check (their Pocket holds its key), then 410;
// the Phase 6 APK (no session) gets 410 at once; off, nothing changes.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  apiErrorBodySchema,
  apiRoutes,
  ERROR_MESSAGES,
  newId,
  SYNC_BATCH_MAX,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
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
import { confirmKey, PROOF } from "@/server/relay/testing";
import { insertBaselineWorld } from "@/server/services/baseline.fixture";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const OWNER = "proprietaire@example.fr";
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await insertBaselineWorld(t.db);
});
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function readOnly() {
  vi.stubEnv("POCKET_TODAY", "2026-12-10");
  vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", OWNER);
  vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
}

async function post(
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const { POST } = await import("@/app/api/sync/route");
  const res = await POST(
    new Request(`http://localhost:3000${apiRoutes.sync.path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, json: await res.json() };
}

/** One expense of 12,90 € on Animaux, as the Phase 6 queue holds it. */
const expenseOp = () => ({
  opId: newId(),
  kind: "tx.upsert",
  id: newId(),
  body: {
    type: "expense",
    amount: 1290,
    date: "2026-12-09",
    accountId: exampleIds.accounts.compteCourant,
    lineId: exampleIds.lines.animaux,
  },
});

const ownerPhone = (label = "Pixel 8"): Promise<TestAccount> =>
  createTestAccount(t.db, {
    email: OWNER,
    client: "mobile",
    device: { platform: "android", label },
  });

async function stored(id: string): Promise<boolean> {
  const rows = await t.db
    .select({ id: schema.transactions.id })
    .from(schema.transactions)
    .where(sql`${schema.transactions.id} = ${id}`);
  return rows.length === 1;
}

const isMigrated = (r: { status: number; json: unknown }) => {
  expect(r.status).toBe(410);
  expect(apiErrorBodySchema.parse(r.json)).toEqual({
    error: { code: "migrated", message: ERROR_MESSAGES.migrated },
  });
};

describe("POST sync, legacy routes read-only", () => {
  it("the Phase 6 APK (no session): 410 migrated, nothing written", async () => {
    readOnly();
    const op = expenseOp();
    isMigrated(await post({ ops: [op] }));
    expect(await stored(op.id)).toBe(false);
  });

  it("someone else than the legacy owner: 403, nothing written", async () => {
    readOnly();
    const other = await createTestAccount(t.db, {
      email: "autre@example.fr",
      client: "mobile",
      device: { platform: "android", label: "Pixel 7" },
    });
    const op = expenseOp();
    const res = await post({ ops: [op] }, other.bearer);
    expect(res.status).toBe(403);
    expect(await stored(op.id)).toBe(false);
  });

  it("the owner's session with no device yet: 410", async () => {
    readOnly();
    const owner = await createTestAccount(t.db, { email: OWNER });
    isMigrated(await post({ ops: [expenseOp()] }, owner.bearer));
  });

  it("the owner's queue, batch after batch: every batch applied while the migration hasn't passed its check", async () => {
    readOnly();
    const phone = await ownerPhone();
    // 101 queued ops: the phone sends them as 100, then 1 (SYNC_BATCH_MAX).
    const queue = Array.from({ length: SYNC_BATCH_MAX + 1 }, expenseOp);
    const first = await post(
      { ops: queue.slice(0, SYNC_BATCH_MAX) },
      phone.bearer,
    );
    expect(first.status).toBe(200);
    const second = await post(
      { ops: queue.slice(SYNC_BATCH_MAX) },
      phone.bearer,
    );
    expect(second.status).toBe(200);
    expect(second.json).toEqual({
      results: [{ opId: queue[SYNC_BATCH_MAX]?.opId, status: "ok" }],
    });
    for (const o of queue) expect(await stored(o.id)).toBe(true);

    // A failed check leaves the Phase 6 data in use: an expense logged then
    // is queued, and Réessayer sends it through the same route.
    const later = expenseOp();
    expect((await post({ ops: [later] }, phone.bearer)).status).toBe(200);
    expect(await stored(later.id)).toBe(true);
    // An empty queue is fine too.
    expect((await post({ ops: [] }, phone.bearer)).status).toBe(200);
  }, 120_000);

  it("once the owner's Pocket holds its key: any new op is 410; the same batch resent gets its results back", async () => {
    readOnly();
    const phone = await ownerPhone("Pixel 8a");
    const ops = [expenseOp(), expenseOp()];
    const first = await post({ ops }, phone.bearer);
    expect(first.status).toBe(200);
    expect(first.json).toEqual({
      results: ops.map((o) => ({ opId: o.opId, status: "ok" })),
    });

    // The check passed: the phrase's envelope is on the server (makeKey).
    await t.db.insert(schema.keyEnvelopes).values({
      pocketId: phone.pocketId,
      kind: "recovery",
      epoch: 1,
      blob: new Uint8Array(48),
    });
    // A kill between the answer and the phone saving it: the same batch again.
    expect(await post({ ops }, phone.bearer)).toEqual(first);

    const late = expenseOp();
    isMigrated(await post({ ops: [late] }, phone.bearer));
    isMigrated(await post({ ops: [...ops, late] }, phone.bearer));
    isMigrated(await post({ ops: [] }, phone.bearer));
    expect(await stored(late.id)).toBe(false);
  });

  it("a Pocket that has held records, or keeps its data on one device, is past the migration: 410", async () => {
    readOnly();
    const uploaded = await ownerPhone("Pixel 7a");
    await t.db
      .update(schema.pockets)
      .set({ lastSeq: 3 })
      .where(sql`${schema.pockets.id} = ${uploaded.pocketId}`);
    isMigrated(await post({ ops: [expenseOp()] }, uploaded.bearer));

    const local = await ownerPhone("Pixel 6a");
    await t.db
      .update(schema.pockets)
      .set({ syncMode: "local", homeDeviceId: local.deviceId })
      .where(sql`${schema.pockets.id} = ${local.pocketId}`);
    isMigrated(await post({ ops: [expenseOp()] }, local.bearer));
  });

  it("stays closed after sync goes off then on before the first upload (Phase 7, S1)", async () => {
    readOnly();
    const phone = await ownerPhone("Pixel 9");
    // The check passed: the phrase's envelope is on the server, nothing uploaded yet.
    await t.db.insert(schema.keyEnvelopes).values({
      pocketId: phone.pocketId,
      kind: "recovery",
      epoch: 1,
      blob: new Uint8Array(48),
    });
    isMigrated(await post({ ops: [expenseOp()] }, phone.bearer));

    await confirmKey(t.db, phone.pocketId);
    const { POST: syncMode } = await import("@/app/api/pocket/sync-mode/route");
    const turn = (body: unknown) =>
      syncMode(
        new Request("http://localhost:3000/api/pocket/sync-mode", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...phone.bearer },
          body: JSON.stringify({ ...(body as object), proof: PROOF }),
        }),
      );
    expect(
      (await turn({ mode: "local", homeDeviceId: phone.deviceId })).status,
    ).toBe(200);
    expect((await turn({ mode: "cloud" })).status).toBe(200);

    const late = expenseOp();
    isMigrated(await post({ ops: [late] }, phone.bearer));
    expect(await stored(late.id)).toBe(false);
  });
});

describe("POST sync, switch off (the default)", () => {
  it("runs as before: no session needed, every batch applied", async () => {
    vi.stubEnv("POCKET_TODAY", "2026-12-10");
    const a = expenseOp();
    const b = expenseOp();
    expect((await post({ ops: [a] })).status).toBe(200);
    expect((await post({ ops: [b] })).status).toBe(200);
    expect(await stored(a.id)).toBe(true);
    expect(await stored(b.id)).toBe(true);
  });
});
