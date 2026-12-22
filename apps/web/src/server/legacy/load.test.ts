// `legacy:import` (local-first plan, Task B1; design §11.5, the rollback): an
// export loads into empty legacy tables, export → import → export is
// identity, and an export from the local store, late changes included, gives
// the legacy server the store's figures to the cent.
import { type Db, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  addMonths,
  type CommandContext,
  type CommandInput,
  type ExportJson,
  exportDataFrom,
  type Id,
  type IsoDate,
  importLegacy,
  type LocalState,
  ledgerWithWrites,
  listAccountsOf,
  listPotsOf,
  type MonthKey,
  monthSummaryOf,
  newId,
  runCommand,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { syntheticYear } from "@pocket/shared/fixtures/synthetic-year";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { listAccounts } from "@/server/services/accounts";
import { ensureAutomaticLogged } from "@/server/services/automatic";
import { insertBaselineWorld } from "@/server/services/baseline.fixture";
import { readExport } from "@/server/services/export";
import { getMonthSummary } from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { LegacyTablesNotEmpty, loadLegacyExport } from "./load";

const dbs: TestDb[] = [];
async function fresh(): Promise<Db> {
  const t = await createTestDb();
  dbs.push(t);
  return t.db;
}
afterEach(async () => {
  await Promise.all(dbs.splice(0).map((t) => t.drop()));
});
afterAll(async () => {
  await Promise.all(dbs.splice(0).map((t) => t.drop()));
});

const NOW = new Date("2026-12-10T18:00:00.000Z");
const exportOf = (db: Db) => readExport(db, { now: NOW });
// A line's own icon is kept by the local store only (the `lines` table has no
// icon column yet), so the server round trip drops it on both sides.
const json = <T>(v: T): T => {
  const copy = JSON.parse(JSON.stringify(v));
  for (const line of copy?.lines ?? []) delete line.icon;
  return copy;
};

async function count(db: Db, table: string): Promise<number> {
  const rows = await db.execute<{ n: number }>(
    sql.raw(`select count(*)::int as n from ${table}`),
  );
  return Number(rows[0]?.n ?? 0);
}

describe("loadLegacyExport", () => {
  it("the seed: export → import into empty tables → export is identity", async () => {
    const a = await fresh();
    await insertBaselineWorld(a);
    const x = await exportOf(a);
    const b = await fresh();
    const counts = await loadLegacyExport(b, x);
    expect(counts.transactions).toBe(x.transactions.length);
    expect(json(await exportOf(b))).toEqual(json(x));
  });

  it("a synthetic year from the local store: 2 000 transactions, closes, soft-deleted rows, tags; identity again", async () => {
    const x = exportDataFrom(stateFromWorld(syntheticYear(1)), {
      exportedAt: NOW.toISOString(),
    });
    expect(x.transactions.length).toBeGreaterThan(2000);
    const b = await fresh();
    await loadLegacyExport(b, x);
    const back = await exportOf(b);
    expect(json(back)).toEqual(json(x));
    // And again: what came out goes back in the same.
    const c = await fresh();
    await loadLegacyExport(c, back);
    expect(json(await exportOf(c))).toEqual(json(x));
  });

  it("refuses tables that hold rows, writing nothing; --replace swaps them in one transaction", async () => {
    const a = await fresh();
    await insertBaselineWorld(a);
    const x = await exportOf(a);
    const y = exportDataFrom(stateFromWorld(syntheticYear(2)), {
      exportedAt: NOW.toISOString(),
    });
    const before = await count(a, "transactions");
    await expect(loadLegacyExport(a, y)).rejects.toBeInstanceOf(
      LegacyTablesNotEmpty,
    );
    expect(await count(a, "transactions")).toBe(before);
    expect(json(await exportOf(a))).toEqual(json(x));

    await loadLegacyExport(a, y, { replace: true });
    expect(json(await exportOf(a))).toEqual(json(y));
  });

  it("a fresh install's settings row (made by a first read) doesn't count as data", async () => {
    const a = await fresh();
    await insertBaselineWorld(a);
    const x = await exportOf(a);
    const b = await fresh();
    await exportOf(b); // creates the default settings row
    expect(await count(b, "settings")).toBe(1);
    await loadLegacyExport(b, x);
    expect(json(await exportOf(b))).toEqual(json(x));
  });

  it("refuses a file that isn't an export", async () => {
    const b = await fresh();
    await expect(
      loadLegacyExport(b, { version: 1 } as unknown as ExportJson),
    ).rejects.toThrow();
    expect(await count(b, "accounts")).toBe(0);
  });
});

// ---- the rollback: the store's export, back into the legacy tables ----

const EMPTY: LocalState = {
  get: () => null,
  all: () => [],
  record: () => null,
  records: () => [],
};
const DEVICE = "0193a5b2-7c00-7000-8000-00000000d0aa" as Id;

/** A local store's state, as commands leave it (the store's merge apart). */
class Local {
  state: LocalState = EMPTY;
  today: IsoDate = "2026-12-10" as IsoDate;
  ctx(): CommandContext {
    return {
      today: this.today,
      now: `${this.today}T18:00:00.000Z`,
      deviceId: DEVICE,
      newId: () => newId(),
    } as CommandContext;
  }
  run(command: CommandInput): void {
    const out = runCommand(this.state, command as never, this.ctx());
    if ("error" in out) throw new Error(`${command.type}: ${out.message}`);
    this.state = ledgerWithWrites(this.state, out.writes, this.ctx());
  }
}

const expense = (date: string, amount: number) => ({
  type: "expense" as const,
  amount,
  date,
  accountId: X.accounts.compteCourant,
});

describe("the rollback: the store's export, loaded by legacy:import, gives the legacy server the store's figures", () => {
  it("late changes into a legacy close and into a close made on the store, to the cent", async () => {
    const legacy = await fresh();
    await insertBaselineWorld(legacy);
    await ensureAutomaticLogged(legacy, "2026-12-10" as IsoDate);
    const local = new Local();
    const x0 = await exportOf(legacy);
    local.state = ledgerWithWrites(
      EMPTY,
      importLegacy(x0, local.ctx()),
      local.ctx(),
    );

    // Novembre (closed on the legacy server) moves by 5 €.
    local.run({
      type: "transaction.upsert",
      id: newId(),
      body: expense("2026-11-25", 500),
    } as CommandInput);
    // Décembre closes on the store, then gets 25 € more.
    local.today = "2027-01-06" as IsoDate;
    local.run({ type: "automatic.materialize" } as CommandInput);
    local.run({
      type: "month.close",
      month: "2026-12",
      body: { leftoverChoice: { kind: "carry" } },
    } as CommandInput);
    local.today = "2027-01-10" as IsoDate;
    local.run({
      type: "transaction.upsert",
      id: newId(),
      body: expense("2026-12-20", 2500),
    } as CommandInput);
    local.run({ type: "automatic.materialize" } as CommandInput);

    const x1 = exportDataFrom(local.state, { exportedAt: NOW.toISOString() });
    expect(
      x1.carried
        .filter((c) => c.reason === "lateChange")
        .map((c) => [c.fromMonth, c.intoMonth, c.amount]),
    ).toEqual([
      ["2026-11", "2026-12", -1700],
      ["2026-12", "2027-01", -2500],
    ]);

    const back = await fresh();
    await loadLegacyExport(back, x1);
    const today = local.today;
    const first = x1.rules[0]?.fromMonth as MonthKey;
    let months = 0;
    for (let m = first; m <= ("2027-02" as MonthKey); m = addMonths(m, 1)) {
      const server = await getMonthSummary(back, m, today);
      const mine = monthSummaryOf(local.state, m, today);
      expect(mine?.status, m).toBe(server.status);
      expect(mine?.figures, m).toEqual(server.figures);
      expect(mine?.lateChange, m).toBe(server.lateChange);
      months++;
    }
    expect(months).toBeGreaterThanOrEqual(8);
    const balances = (rows: { id: string; balance: number }[]) =>
      rows.map((r) => [r.id, r.balance]);
    expect(balances(await listAccounts(back, {}))).toEqual(
      balances(listAccountsOf(local.state)),
    );
    expect(balances(await listPots(back, {}))).toEqual(
      balances(listPotsOf(local.state)),
    );
    // Nothing more to log: the store had materialized what was due.
    expect(json(await exportOf(back)).transactions).toEqual(
      json(x1.transactions),
    );
  });
});

it("keeps a rollover loadable after its line was deleted on the local device", async () => {
  const legacy = await fresh();
  await insertBaselineWorld(legacy);
  const local = new Local();
  const original = await exportOf(legacy);
  local.state = ledgerWithWrites(
    EMPTY,
    importLegacy(original, local.ctx()),
    local.ctx(),
  );
  const rollover = original.carried.find((c) => c.reason === "rollover");
  if (!rollover?.lineId) throw new Error("Missing rollover line");
  expect(rollover.amount).toBe(3000);
  local.run({ type: "line.delete", id: rollover.lineId });
  const exported = exportDataFrom(local.state, {
    exportedAt: NOW.toISOString(),
  });
  expect(exported.lines.some((l) => l.id === rollover.lineId)).toBe(false);
  const restored = await fresh();
  await loadLegacyExport(restored, exported);
  const after = await exportOf(restored);
  expect(after.carried.find((c) => c.id === rollover.id)).toEqual({
    ...rollover,
    lineId: null,
  });
  expect(json(after)).toEqual(json(exported));
});

it.each([3199, -1543])(
  "accepts a legacy file with a removed rollover target (%i cents)",
  async (amount) => {
    const original = await fresh();
    await insertBaselineWorld(original);
    const local = new Local();
    const file = await exportOf(original);
    local.state = ledgerWithWrites(
      EMPTY,
      importLegacy(file, local.ctx()),
      local.ctx(),
    );
    const old = file.carried.find((c) => c.reason === "rollover");
    if (!old?.lineId) throw new Error("Missing rollover line");
    local.run({ type: "line.delete", id: old.lineId });
    const portable = exportDataFrom(local.state, {
      exportedAt: NOW.toISOString(),
    });
    const fromOlderApp = {
      ...portable,
      carried: portable.carried.map((c) =>
        c.id === old.id
          ? { ...c, amount: amount as typeof old.amount, lineId: old.lineId }
          : c,
      ),
    };
    const imported = ledgerWithWrites(
      EMPTY,
      importLegacy(fromOlderApp, local.ctx()),
      local.ctx(),
    );
    expect(imported.get("carriedEntry", old.id)).toMatchObject({
      amount,
      lineId: null,
    });
    const restored = await fresh();
    await loadLegacyExport(restored, fromOlderApp);
    const after = await exportOf(restored);
    expect(after.carried.find((c) => c.id === old.id)).toEqual({
      ...old,
      amount,
      lineId: null,
    });
    expect(fromOlderApp.carried.find((c) => c.id === old.id)?.lineId).toBe(
      old.lineId,
    );
  },
);
