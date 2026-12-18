// Ported from the service's export.test.ts: the export from the local state
// is the database's, row for row. fixtures/export.json is `readExport` on the
// seeded database (insertBaselineWorld, exported 10 December 2026 at 18:00),
// taken once by lane commands-plan (P4).
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { type ExportJson, exportJsonSchema } from "../api/export";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { leftToSpend } from "../engine/month";
import { CSV_FILES, csvFiles, exportJsonText, exportZip } from "../export";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import type { Cents } from "../format/money";
import { idFor } from "../local/ids";
import dbExport from "../views/fixtures/export.json";
import { monthInputFor } from "../views/month-input";
import { transactionsOf } from "../views/rows";
import { TestStore, txRow } from "../views/testing";
import { exportDataFrom } from "./export";

const exportedAt = dbExport.exportedAt;
const local = () => exportDataFrom(stateFromWorld(W), { exportedAt });
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));

describe("exportDataFrom (JSON)", () => {
  it("holds every row of every table, as the database export", () => {
    // The database has no unplannedKept (D14, local-first only).
    expect(json(local())).toEqual({ ...dbExport, unplannedKept: [] });
  });

  it("parses with exportJsonSchema, amounts in integer cents", () => {
    const data = local();
    expect(exportJsonSchema.parse(data)).toEqual(data);
    for (const t of data.transactions)
      expect(Number.isInteger(t.amount)).toBe(true);
  });

  it("the same JSON text, CSV files and zip as the database's", () => {
    const db = exportJsonSchema.parse(dbExport);
    expect(exportJsonText(local())).toBe(exportJsonText(db));
    const files = csvFiles(local());
    expect(Object.keys(files)).toEqual([...CSV_FILES]);
    expect(files).toEqual(csvFiles(db));
    // The same files (each zip stamps them with the time it's made).
    expect(unzipSync(exportZip(local()))).toEqual(unzipSync(exportZip(db)));
  });

  it("includes soft-deleted operations with their deletion date; deleted plan rows are gone", () => {
    const s = new TestStore(W, "2026-12-10" as IsoDate);
    s.apply([
      {
        kind: "transaction",
        id: X.transactions.cordonnerie,
        data: null,
        deletedAt: "2026-12-09T08:15:00.000Z" as never,
      },
    ]);
    const data = exportDataFrom(s.state, { exportedAt });
    expect(
      data.transactions.find((t) => t.id === X.transactions.cordonnerie),
    ).toMatchObject({
      deletedAt: "2026-12-09T08:15:00.000Z",
    });
    expect(data.transactions).toHaveLength(dbExport.transactions.length);
  });

  it("before-Pocket rows replaced by a second run of step 6 are gone, as the legacy hard delete; one deleted by hand stays, with its deletion date", () => {
    const s = new TestStore(W, "2026-12-10" as IsoDate);
    const run = (amount: number) =>
      s.ok({
        type: "beforePocket.set",
        body: {
          lines: [{ lineId: X.lines.loyer, amount: amount as Cents }],
          spent: [],
        },
      }).transactions;
    const [replaced] = run(78000);
    const [kept] = run(77000);
    if (!replaced || !kept) throw new Error("no before-Pocket row");
    s.ok({ type: "transaction.delete", id: kept.id });
    const ids = exportDataFrom(s.state, { exportedAt }).transactions.map(
      (t) => [t.id, t.deletedAt !== null],
    );
    expect(ids).not.toContainEqual([replaced.id, true]);
    expect(ids).not.toContainEqual([replaced.id, false]);
    expect(ids).toContainEqual([kept.id, true]);
    expect(transactionsOf(s.state).some((t) => t.id === replaced.id)).toBe(
      false,
    );
  });

  it("round-trips a name and a description with ;, quotes and a line break", () => {
    const s = new TestStore(W, "2026-12-10" as IsoDate);
    const id = "0193a5b2-7c00-7000-8000-000000ee0001" as Id;
    s.put(
      "transaction",
      txRow({
        id,
        accountId: X.accounts.compteCourant,
        amount: 123456 as Cents,
        date: "2026-12-08" as IsoDate,
        name: 'Resto; "Léa"',
        emoji: "🍝",
        description: 'Dîner; "chez Léa"\nà Lyon',
      }),
    );
    const csv = csvFiles(exportDataFrom(s.state, { exportedAt }))[
      "operations.csv"
    ];
    expect(csv).toContain('"Resto; ""Léa"""');
    expect(csv).toContain('"Dîner; ""chez Léa""\nà Lyon"');
  });

  it("an empty store exports its defaults", () => {
    const data = exportDataFrom(new TestStore(null).state);
    expect(data).toMatchObject({
      version: 1,
      rules: [],
      accounts: [],
      transactions: [],
    });
    expect(data.settings.setupStep).toBe("start-day");
  });
});

// The rollback (design §11.5): the legacy tables hold no close's
// `lateChangesIn`, only the late changes carried as rows. So the export writes
// every late change the engine reads, frozen ones and the derived ones into
// the first open month, as the legacy server's `lateChange` rows, and leaves
// a legacy close's baseline out.
describe("exportDataFrom (late changes, for the rollback)", () => {
  const NOV = "2026-11" as MonthKey;
  const DEC = "2026-12" as MonthKey;
  const JAN = "2027-01" as MonthKey;
  const seed = exportJsonSchema.parse(dbExport);
  const legacyCarry = seed.carried.find((c) => c.reason === "lateChange");
  const imported = (x: ExportJson = seed) => {
    const s = new TestStore(null, "2026-12-10" as IsoDate);
    s.ok({ type: "legacy.import", body: x });
    return s;
  };
  const late = (x: ExportJson) =>
    x.carried
      .filter((c) => c.reason === "lateChange")
      .map((c) => [c.fromMonth, c.intoMonth, c.amount]);
  const expense = (date: string, amount: number) => ({
    type: "expense" as const,
    amount: amount as Cents,
    date: date as IsoDate,
    accountId: X.accounts.compteCourant,
  });

  it("a late change that moved since the import goes out with its new amount, as the legacy row", () => {
    const s = imported();
    s.ok({
      type: "transaction.upsert",
      id: "0193a5b2-7c00-7000-8000-0000000ab001" as Id,
      body: expense("2026-11-25", 500),
    });
    const x = exportDataFrom(s.state, { exportedAt });
    expect(late(x)).toEqual([[NOV, DEC, -1700]]);
    expect(x.carried.find((c) => c.reason === "lateChange")).toMatchObject({
      id: legacyCarry?.id,
      createdAt: legacyCarry?.createdAt,
    });
  });

  it("a late change back to 0 goes out as no row (the legacy server deleted it)", () => {
    const s = imported();
    s.ok({
      type: "transaction.delete",
      id: X.transactions.horsPlanApresCloture,
    });
    expect(late(exportDataFrom(s.state, { exportedAt }))).toEqual([]);
  });

  it("a close made here: what it froze and what came after both go out as rows, no baseline in any close", () => {
    const s = imported();
    s.at("2027-01-06" as IsoDate);
    s.ok({
      type: "month.close",
      month: DEC,
      body: { leftoverChoice: { kind: "carry" } },
    });
    s.at("2027-01-10" as IsoDate);
    s.ok({
      type: "transaction.upsert",
      id: "0193a5b2-7c00-7000-8000-0000000ab002" as Id,
      body: expense("2026-12-20", 2500),
    });
    const x = exportDataFrom(s.state, { exportedAt });
    expect(late(x)).toEqual([
      [NOV, DEC, -1200],
      [DEC, JAN, -2500],
    ]);
    expect(
      x.carried.find((c) => c.fromMonth === DEC && c.reason === "lateChange")
        ?.id,
    ).toBe(idFor("carriedEntry", [JAN, "lateChange", DEC]));
    for (const c of x.closes)
      expect(c.lateChangesIn).not.toHaveProperty(c.month);

    // Imported again (the new store, or the legacy tables without
    // lateChangesIn), every month reads the same.
    const legacyShape: ExportJson = {
      ...x,
      closes: x.closes.map((c) => ({ ...c, lateChangesIn: {} })),
    };
    for (const back of [imported(x), imported(legacyShape)]) {
      back.at("2027-01-10" as IsoDate);
      for (const m of ["2026-10", NOV, DEC, JAN] as MonthKey[]) {
        expect(
          leftToSpend(monthInputFor(back.state, m), "2027-01-10" as IsoDate),
          m,
        ).toEqual(
          leftToSpend(monthInputFor(s.state, m), "2027-01-10" as IsoDate),
        );
      }
      expect(exportDataFrom(back.state, { exportedAt }).carried).toEqual(
        x.carried,
      );
    }
  });
});
