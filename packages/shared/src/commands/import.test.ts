// The legacy server's export as records (design §5.6): ids kept, the
// export given back row for row, the engine's figures unmoved, and a legacy
// close's late changes frozen in `lateChangesIn`.
import { describe, expect, it } from "vitest";
import { type ExportJson, exportJsonSchema } from "../api/export";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { leftToSpend } from "../engine/month";
import { exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { stateFromWorld } from "../fixtures/state-from-world";
import { syntheticYear } from "../fixtures/synthetic-year";
import dbExport from "../views/fixtures/export.json";
import { monthInputFor } from "../views/month-input";
import { countLineTransactions } from "../views/rows";
import { TestStore, testContext } from "../views/testing";
import { exportDataFrom } from "./export";
import { importLegacy } from "./import";
import { lateChangeCarries } from "./late-changes";

const ctx = testContext("2026-12-10" as IsoDate);
const seed = exportJsonSchema.parse(dbExport);

/** A fresh store holding what `legacy.import` writes for `x`. */
function imported(x: ExportJson): TestStore {
  const s = new TestStore(null, "2026-12-10" as IsoDate);
  s.ok({ type: "legacy.import", body: x });
  return s;
}

describe("importLegacy", () => {
  it("every row is one record, its id kept, zero-clocked", () => {
    const writes = importLegacy(seed, ctx);
    const rows =
      1 +
      seed.rules.length +
      seed.accounts.length +
      seed.pots.length +
      seed.groups.length +
      seed.lines.length +
      seed.overrides.length +
      seed.tags.length +
      seed.transactions.length +
      seed.pendingTransfers.length +
      seed.carried.length +
      seed.closes.length +
      seed.checkIns.length +
      seed.closedMonthEdits.length;
    expect(writes).toHaveLength(rows);
    expect(writes.every((w) => w.zeroClock === true)).toBe(true);
    const tx = writes.find(
      (w) => w.kind === "transaction" && w.id === seed.transactions[0]?.id,
    );
    expect(tx?.data).toMatchObject({ id: seed.transactions[0]?.id });
  });

  it("exportDataFrom(importLegacy(x)) = x for the seed (the database's export)", () => {
    const s = imported(seed);
    expect(exportDataFrom(s.state, { exportedAt: seed.exportedAt })).toEqual(
      seed,
    );
  });

  it("exportDataFrom(importLegacy(x)) = x for syntheticYear (ids, cents, soft-deleted rows, closes with effects)", () => {
    for (const n of [1, 2, 3]) {
      const x = exportDataFrom(stateFromWorld(syntheticYear(n)));
      expect(x.closes.length).toBeGreaterThan(0);
      expect(
        exportDataFrom(imported(x).state, { exportedAt: x.exportedAt }),
      ).toEqual(x);
    }
  });

  it("a soft-deleted transaction or pending transfer comes in as a tombstone with its data, and goes back out the same", () => {
    const deletedAt = "2026-11-20T10:00:00.000Z";
    const tx = seed.transactions.find((t) => t.lineId !== null);
    const transfer = seed.pendingTransfers[0];
    if (!tx?.lineId || !transfer) throw new Error("seed: no lined row");
    const lineId = tx.lineId;
    const live = countLineTransactions(imported(seed).state, lineId);
    const x: ExportJson = {
      ...seed,
      transactions: seed.transactions.map((t) =>
        t.id === tx.id ? { ...t, deletedAt } : t,
      ),
      pendingTransfers: seed.pendingTransfers.map((p) =>
        p.id === transfer.id ? { ...p, deletedAt } : p,
      ),
    };
    const s = imported(x);
    const txRecord = s.state.record("transaction", tx.id);
    expect(txRecord?.deletedAt).toBe(deletedAt);
    expect(txRecord?.data?.deletedAt).toBe(deletedAt);
    expect(s.get("transaction", tx.id)).toBeNull();
    const transferRecord = s.state.record("pendingTransfer", transfer.id);
    expect(transferRecord?.deletedAt).toBe(deletedAt);
    expect(transferRecord?.data?.deletedAt).toBe(deletedAt);
    expect(s.get("pendingTransfer", transfer.id)).toBeNull();
    expect(countLineTransactions(s.state, lineId)).toBe(live - 1);
    expect(exportDataFrom(s.state, { exportedAt: x.exportedAt })).toEqual(x);
  });

  it("the engine's figures for every month of the synthetic year equal the legacy ones", () => {
    const world = syntheticYear(1);
    const s = imported(exportDataFrom(stateFromWorld(world)));
    const first = world.rules[0]?.fromMonth as MonthKey;
    const last = budgetMonthOf(world.today, world.rules);
    let months = 0;
    for (let m = first; m <= last; m = addMonths(m, 1)) {
      expect(leftToSpend(monthInputFor(s.state, m), world.today), m).toEqual(
        leftToSpend(buildMonthInput(world, m), world.today),
      );
      months++;
    }
    expect(months).toBeGreaterThanOrEqual(12);
  });

  it("a legacy close whose rows don't give its snapshot back sends no late change: only what the legacy server carried (design §5.3)", () => {
    // The seed's juillet → octobre have snapshots and no rows, and
    // novembre only the 12 € added after its close: the legacy server
    // carried −12 € from novembre, nothing from the others.
    const s = imported(seed);
    const carries = lateChangeCarries(s.state, "2026-12" as MonthKey);
    expect(carries.map((c) => [c.fromMonth, c.amount])).toEqual([
      ["2026-11", -1200],
    ]);
    // The legacy carry's id and times: the carry the legacy screens showed.
    const legacy = seed.carried.find((c) => c.reason === "lateChange");
    expect(carries[0]).toMatchObject({
      id: legacy?.id,
      createdAt: legacy?.createdAt,
      updatedAt: legacy?.updatedAt,
    });
    // A later write into novembre moves its carry by what it changed.
    s.ok({
      type: "transaction.delete",
      id: X.transactions.horsPlanApresCloture,
    });
    expect(lateChangeCarries(s.state, "2026-12" as MonthKey)).toEqual([]);
  });

  it("a legacy close's stored lateChange carries become lateChangesIn, no figure moving", () => {
    // Décembre closed on the legacy server on 6 January, holding novembre's
    // −12 € late change: its export has the carry and no lateChangesIn.
    const later = "2027-01-06" as IsoDate;
    const s = imported(seed);
    s.at(later);
    s.ok({
      type: "month.close",
      month: "2026-12" as MonthKey,
      body: { leftoverChoice: { kind: "carry" } },
    });
    const closed = exportDataFrom(s.state, { exportedAt: seed.exportedAt });
    const legacy: ExportJson = {
      ...closed,
      closes: closed.closes.map((c) => ({ ...c, lateChangesIn: {} })),
    };
    const late = legacy.carried.filter((c) => c.reason === "lateChange");
    expect(late.map((c) => [c.fromMonth, c.intoMonth, c.amount])).toEqual([
      ["2026-11", "2026-12", -1200],
    ]);
    const back = imported(legacy);
    const dec = back.all("monthClose").find((c) => c.month === "2026-12");
    expect(dec?.lateChangesIn).toEqual({ "2026-11": -1200 });
    // No figure moves: every month reads as before the import.
    for (const m of ["2026-11", "2026-12", "2027-01"] as MonthKey[]) {
      expect(leftToSpend(monthInputFor(back.state, m), later), m).toEqual(
        leftToSpend(monthInputFor(s.state, m), later),
      );
    }
  });
});
