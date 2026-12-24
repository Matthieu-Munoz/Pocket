// The migration's rehearsal (local-first plan, Task B2; design §11, "Rehearsal
// before production"): a scratch database holding the seed plus a synthetic
// year (2 000 transactions, juillet → novembre closed), the legacy routes
// read-only, and `migrateFromLegacy` run as the phone runs it, through the
// legacy routes: the old queue sent batch by batch, the export fetched as the owner,
// imported into a real (encrypted) local store, and every month's figures
// and every balance checked against the legacy server to the cent.
import { type Db, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type AccountWithBalance,
  apiRoutes,
  budgetMonthOf,
  deriveKeys,
  exportDataFrom,
  type Id,
  type IsoDate,
  LocalStore,
  type MigrationDeps,
  type MigrationStep,
  type MonthKey,
  type MonthStartRule,
  type MonthSummary,
  migrateFromLegacy,
  newId,
  type PersistenceAdapter,
  type PotWithBalance,
  type SealedRow,
  type SealedSnapshot,
  type StoreCommit,
  type StoredState,
  type StoreMeta,
  SYNC_BATCH_MAX,
  webCryptoProvider,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import {
  SYNTHETIC_YEAR,
  syntheticYear,
} from "@pocket/shared/fixtures/synthetic-year";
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
import { loadLegacyExport } from "./load";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const OWNER = "proprietaire@example.fr";
const TODAY = SYNTHETIC_YEAR.today;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await loadLegacyExport(
    t.db,
    exportDataFrom(stateFromWorld(syntheticYear(1)), {
      exportedAt: `${TODAY}T08:00:00.000Z`,
    }),
  );
}, 180_000);
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function env() {
  vi.stubEnv("POCKET_TODAY", TODAY);
  vi.stubEnv("POCKET_SIGNUP_ALLOWLIST", OWNER);
  vi.stubEnv("POCKET_LEGACY_READ_ONLY", "1");
}

// ---- the phone's side ----

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

/** The store's disk, in memory (the platform adapters are mobile-store's and web-store's). */
class Disk implements PersistenceAdapter {
  journal = new Map<string, { seq: number; row: SealedRow }>();
  seq = 0;
  snapshot: SealedSnapshot | null = null;
  outbox = new Map<string, SealedRow>();
  cursor = 0;
  meta: StoreMeta | null = null;
  async open(): Promise<StoredState> {
    return {
      snapshot: this.snapshot,
      rows: await this.readJournal(this.snapshot?.journalSeq ?? 0),
      journalSeq: this.seq,
      outbox: [...this.outbox.values()],
      quarantine: [],
      cursor: this.cursor,
      meta: this.meta && { ...this.meta },
    };
  }
  async readJournal(after: number): Promise<SealedRow[]> {
    return [...this.journal.values()]
      .filter((j) => j.seq > after)
      .sort((a, b) => a.seq - b.seq)
      .map((j) => j.row);
  }
  async writeSnapshot(s: SealedSnapshot): Promise<void> {
    this.snapshot = s;
  }
  async commit(tx: StoreCommit): Promise<void> {
    for (const row of tx.put ?? []) {
      this.journal.set(hex(row.slot), { seq: ++this.seq, row });
    }
    for (const row of tx.outboxPut ?? []) this.outbox.set(hex(row.slot), row);
    for (const slot of tx.outboxDelete ?? []) this.outbox.delete(hex(slot));
    if (tx.cursor !== undefined) this.cursor = tx.cursor;
    if (tx.meta) this.meta = { ...(this.meta as StoreMeta), ...tx.meta };
  }
  async wipe(): Promise<void> {
    this.journal.clear();
    this.outbox.clear();
    this.snapshot = null;
    this.meta = null;
    this.seq = 0;
  }
}

type Handler = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

async function callRoute(
  owner: TestAccount,
  mod: Promise<Record<string, unknown>>,
  method: string,
  path: string,
  opts: { body?: unknown; params?: Record<string, string> } = {},
): Promise<Response> {
  const handler = (await mod)[method] as Handler;
  return handler(
    new Request(`http://localhost:3000${path}`, {
      method,
      headers: {
        ...owner.bearer,
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
    { params: Promise.resolve(opts.params ?? {}) },
  );
}

async function ok<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/**
 * The owner's phone (its own account and Pocket): its deps, wired to the
 * legacy routes, and a log of its calls.
 */
async function phone(queue: unknown[]) {
  const owner = await createTestAccount(t.db, {
    email: OWNER,
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const call = (
    mod: Promise<Record<string, unknown>>,
    method: string,
    path: string,
    opts?: { body?: unknown; params?: Record<string, string> },
  ) => callRoute(owner, mod, method, path, opts);
  const p = webCryptoProvider(globalThis.crypto);
  const keys = await deriveKeys(p, p.randomBytes(32), 1);
  const disk = new Disk();
  let store: LocalStore | null = null;
  let saved: MigrationStep | "done" | null = null;
  const calls: string[] = [];
  const syncResults: unknown[] = [];
  const deps: MigrationDeps = {
    today: () => TODAY,
    progress: {
      load: async () => saved,
      save: async (next) => {
        saved = next;
      },
    },
    async flushQueue() {
      calls.push("flushQueue");
      // Batch after batch, as the phone's queue sends it.
      while (queue.length > 0) {
        const ops = queue.slice(0, SYNC_BATCH_MAX);
        const res = await call(
          import("@/app/api/sync/route"),
          "POST",
          apiRoutes.sync.path,
          { body: { ops } },
        );
        syncResults.push(await ok(res));
        queue.splice(0, ops.length);
      }
    },
    async fetchExport() {
      calls.push("fetchExport");
      const res = await call(
        import("@/app/api/legacy/export.json/route"),
        "GET",
        apiRoutes.legacyExport.path,
      );
      return apiRoutes.legacyExport.response.parse(await ok(res));
    },
    async store() {
      store ??= await LocalStore.open(disk, p, keys, {
        pocketId: owner.pocketId,
        deviceId: owner.deviceId as Id,
        wallMs: () => Date.parse(`${TODAY}T09:00:00.000Z`),
        today: () => TODAY,
        newId,
      });
      return store;
    },
    legacy: {
      async summary(month: MonthKey) {
        const res = await call(
          import("@/app/api/months/[month]/summary/route"),
          "GET",
          `/api/months/${month}/summary`,
          { params: { month } },
        );
        return ok<MonthSummary>(res);
      },
      async accounts() {
        const mod = import("@/app/api/accounts/route");
        const a = await ok<{ accounts: AccountWithBalance[] }>(
          await call(mod, "GET", "/api/accounts"),
        );
        const b = await ok<{ accounts: AccountWithBalance[] }>(
          await call(mod, "GET", "/api/accounts?archived=true"),
        );
        return [...a.accounts, ...b.accounts];
      },
      async pots() {
        const mod = import("@/app/api/pots/route");
        const a = await ok<{ pots: PotWithBalance[] }>(
          await call(mod, "GET", "/api/pots"),
        );
        const b = await ok<{ pots: PotWithBalance[] }>(
          await call(mod, "GET", "/api/pots?archived=true"),
        );
        return [...a.pots, ...b.pots];
      },
    },
    async discardImport() {
      calls.push("discardImport");
      store?.close();
      store = null;
      await disk.wipe();
    },
    async makeKey() {
      calls.push("makeKey");
      // The phrase's envelope (keys-ux makes it; its bytes don't matter here).
      await ok(
        await call(
          import("@/app/api/keys/envelope/route"),
          "PUT",
          apiRoutes.keysEnvelopePut.path,
          {
            body: {
              kind: "recovery",
              epoch: 1,
              blob: Buffer.from(p.randomBytes(60)).toString("base64url"),
            },
          },
        ),
      );
    },
    async upload() {
      calls.push("upload");
    },
  };
  return {
    owner,
    call,
    deps,
    calls,
    syncResults,
    disk,
    close: () => store?.close(),
    state: () => store?.state,
  };
}

const expenseOp = (amount: number) => ({
  opId: newId(),
  kind: "tx.upsert",
  id: newId(),
  body: {
    type: "expense",
    amount,
    date: "2027-06-20",
    accountId: exampleIds.accounts.compteCourant,
    lineId: exampleIds.lines.courses,
  },
});

describe("the rehearsal: seed plus a synthetic year, in a scratch database", () => {
  it("the old queue sent batch after batch, the export imported, every month and balance equal to the cent", async () => {
    env();
    // 150 queued ops: two batches (100, then 50).
    const queue = Array.from({ length: 150 }, (_, i) => expenseOp(4321 + i));
    const d = await phone([...queue]);
    try {
      const result = await migrateFromLegacy(d.deps);
      expect(result.status, JSON.stringify(result)).toBe("done");
      expect(d.calls).toEqual([
        "flushQueue",
        "fetchExport",
        "makeKey",
        "upload",
      ]);
      expect(d.syncResults).toEqual([
        {
          results: queue
            .slice(0, SYNC_BATCH_MAX)
            .map((o) => ({ opId: o.opId, status: "ok" })),
        },
        {
          results: queue
            .slice(SYNC_BATCH_MAX)
            .map((o) => ({ opId: o.opId, status: "ok" })),
        },
      ]);
      // Every queued expense reached the store through the legacy server.
      for (const [i, o] of queue.entries()) {
        expect(d.state()?.get("transaction", o.id as Id)).toMatchObject({
          amount: 4321 + i,
        });
      }
      // Every record is sealed on the disk, waiting in the outbox for upload.
      expect(d.disk.outbox.size).toBe(d.disk.journal.size);
      expect(d.disk.journal.size).toBeGreaterThan(2000);
      // The migration is past its check (the key is made): one more op is refused.
      const again = await d.call(
        import("@/app/api/sync/route"),
        "POST",
        apiRoutes.sync.path,
        { body: { ops: [expenseOp(100)] } },
      );
      expect(again.status).toBe(410);
    } finally {
      d.close();
    }
  }, 300_000);

  it("a figure that differs stops the check on its month: the import is discarded; an expense logged then is sent on Réessayer", async () => {
    env();
    // The phone had one expense queued at the first run.
    const queue: unknown[] = [expenseOp(500)];
    const d = await phone(queue);
    // The legacy server moves after the export was fetched: a June expense
    // 1 cent more. The store's copy no longer matches.
    const fetch = d.deps.fetchExport;
    let tampered: { date: IsoDate; rules: MonthStartRule[] } | null = null;
    d.deps.fetchExport = async () => {
      const x = await fetch();
      const row = x.transactions.find(
        (r) =>
          r.type === "expense" &&
          r.lineId === null &&
          r.deletedAt === null &&
          r.countsFor === null &&
          !r.beforePocket &&
          r.date.startsWith("2027-06-1"),
      );
      if (!row) throw new Error("no June expense");
      tampered = { date: row.date, rules: x.rules };
      await t.db.execute(
        sql`update transactions set amount = amount + 1 where id = ${row.id}`,
      );
      return x;
    };
    try {
      const result = await migrateFromLegacy(d.deps);
      if (result.status !== "checkFailed" || !tampered) {
        throw new Error(`expected a failed check, got ${result.status}`);
      }
      const { date, rules } = tampered as {
        date: IsoDate;
        rules: MonthStartRule[];
      };
      // A hors plan expense: what the month spent moved by 1 cent.
      expect(result.difference).toMatchObject({
        kind: "month",
        month: budgetMonthOf(date, rules),
        field: "spent",
      });
      if (result.difference.kind !== "month") throw new Error("month");
      expect(
        (result.difference.legacy as number) -
          (result.difference.local as number),
      ).toBe(1);
      expect(d.calls.slice(0, 3)).toEqual([
        "flushQueue",
        "fetchExport",
        "discardImport",
      ]);
      expect(d.disk.journal.size).toBe(0);

      // Pocket works as before: the owner logs 12,90 €, queued in the Phase 6
      // data path, then taps Réessayer. The tamper is in the next export.
      d.deps.fetchExport = fetch;
      const late = expenseOp(1290);
      queue.push(late);
      const retry = await migrateFromLegacy(d.deps);
      expect(retry.status, JSON.stringify(retry)).toBe("done");
      expect(d.calls.slice(3)).toEqual([
        "flushQueue",
        "fetchExport",
        "makeKey",
        "upload",
      ]);
      expect(d.syncResults).toHaveLength(2);
      expect(d.syncResults[1]).toEqual({
        results: [{ opId: late.opId, status: "ok" }],
      });
      expect(d.state()?.get("transaction", late.id as Id)).toMatchObject({
        amount: 1290,
      });
    } finally {
      d.close();
    }
  }, 300_000);
});
