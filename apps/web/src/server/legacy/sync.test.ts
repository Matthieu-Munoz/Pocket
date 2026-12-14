// POST sync once the legacy routes are read-only (local-first plan, Task B1;
// design §11.3): the owner's old queue is accepted once per device, then
// 410; the Phase 6 APK (no session) gets 410 at once; off, nothing changes.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  apiErrorBodySchema,
  apiRoutes,
  ERROR_MESSAGES,
  type Id,
  newId,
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
import { insertBaselineWorld } from "@/server/services/baseline.fixture";
import { legacySyncMark } from "./sync";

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

  it("the owner's device: its queue is applied once; the same batch resent gets its results back; any new op is 410", async () => {
    readOnly();
    const phone = await ownerPhone();
    const ops = [expenseOp(), expenseOp()];
    const first = await post({ ops }, phone.bearer);
    expect(first.status).toBe(200);
    expect(first.json).toEqual({
      results: ops.map((o) => ({ opId: o.opId, status: "ok" })),
    });
    for (const o of ops) expect(await stored(o.id)).toBe(true);

    // A kill between the answer and the phone saving it: the same batch again.
    expect(await post({ ops }, phone.bearer)).toEqual(first);

    const late = expenseOp();
    isMigrated(await post({ ops: [late] }, phone.bearer));
    isMigrated(await post({ ops: [...ops, late] }, phone.bearer));
    isMigrated(await post({ ops: [] }, phone.bearer));
    expect(await stored(late.id)).toBe(false);
  });

  it("a batch that fails (400) doesn't use the device's turn; each device has its own", async () => {
    readOnly();
    const phone = await ownerPhone("Pixel 8a");
    expect((await post("{", phone.bearer)).status).toBe(400);
    const op = expenseOp();
    expect((await post({ ops: [op] }, phone.bearer)).status).toBe(200);
    expect(await stored(op.id)).toBe(true);

    const other = await ownerPhone("Pixel 6");
    expect((await post({ ops: [expenseOp()] }, other.bearer)).status).toBe(200);
  });

  it("the device's mark can't be a client's op id: a UUID of its own", () => {
    const device = "0193a5b2-7c00-7000-8000-00000000d001" as Id;
    const mark = legacySyncMark(device);
    expect(mark).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(legacySyncMark(device)).toBe(mark);
    expect(legacySyncMark(newId())).not.toBe(mark);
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
