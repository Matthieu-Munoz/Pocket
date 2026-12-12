// Ported from the service's export.test.ts: the export from the local state
// is the database's, row for row. fixtures/export.json is `readExport` on the
// seeded database (insertBaselineWorld, exported 10 December 2026 at 18:00),
// taken once by lane commands-plan (P4).
import { describe, expect, it } from "vitest";
import { exportJsonSchema } from "../api/export";
import type { Id, IsoDate } from "../domain/primitives";
import { CSV_FILES, csvFiles, exportJsonText, exportZip } from "../export";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import type { Cents } from "../format/money";
import dbExport from "../views/fixtures/export.json";
import { TestStore, txRow } from "../views/testing";
import { exportDataFrom } from "./export";

const exportedAt = dbExport.exportedAt;
const local = () => exportDataFrom(stateFromWorld(W), { exportedAt });
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));

describe("exportDataFrom (JSON)", () => {
  it("holds every row of every table, as the database export", () => {
    expect(json(local())).toEqual(dbExport);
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
    expect(exportZip(local())).toEqual(exportZip(db));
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
