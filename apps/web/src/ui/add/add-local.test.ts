// Add's data from the browser's store (plan, Task WT1; ported from
// load-add.test.ts): the suggestions look 180 days back, the current month's
// progress gives what's left, and an edit reads its transaction.
import {
  addBundle,
  addDays,
  type Id,
  type IsoDate,
  newId,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  fixtureRecord,
  recordsFromWorld,
  stateFromRecords,
} from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { addDataFrom } from "./add-local";

const A = exampleIds.accounts;
const L = exampleIds.lines;
const today = "2026-12-10" as IsoDate;
const stamp = "2026-12-01T10:00:00.000Z";

function named(date: IsoDate, name: string, deleted = false) {
  const id = newId();
  return {
    id,
    record: fixtureRecord("transaction", {
      id,
      type: "expense",
      amount: 420,
      date,
      countsFor: null,
      accountId: A.compteCourant,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: null,
      description: null,
      name,
      emoji: "🥐",
      paidFromPotId: null,
      source: "manual",
      beforePocket: false,
      occurrenceMonth: null,
      clientOpId: null,
      tags: [],
      createdAt: stamp,
      updatedAt: stamp,
      deletedAt: deleted ? stamp : null,
    }),
  };
}

describe("addDataFrom", () => {
  const in180 = named(addDays(today, -180), "Boulangerie");
  const in181 = named(addDays(today, -181), "Fromagerie");
  const state = stateFromRecords([
    ...recordsFromWorld(exampleWorld),
    in180.record,
    in181.record,
  ]);

  it("reads the rows of the last 180 days, not the 181st, each once", () => {
    const data = addDataFrom(addBundle(state, { today }));
    const ids = new Set(data.transactions.map((tx) => tx.id));
    expect(ids.has(in180.id)).toBe(true);
    expect(ids.has(in181.id)).toBe(false);
    expect(ids.size).toBe(data.transactions.length);
    expect("edit" in data).toBe(false);
  });

  it("the current month's progress: Courses, 13 € left this week", () => {
    const data = addDataFrom(addBundle(state, { today }));
    const courses = data.progress.find((p) => p.lineId === L.courses);
    expect(courses?.week).toMatchObject({ planned: 3500, spent: 2200 });
  });

  it("edit mode: the transaction, or null when unknown or deleted", () => {
    expect(
      addDataFrom(addBundle(state, { today, editId: in180.id })).edit?.id,
    ).toBe(in180.id);
    expect(
      addDataFrom(addBundle(state, { today, editId: newId() as Id })).edit,
    ).toBeNull();
    const gone = named(today, "Pressing", true);
    const withGone = stateFromRecords([
      ...recordsFromWorld(exampleWorld),
      gone.record,
    ]);
    expect(
      addDataFrom(addBundle(withGone, { today, editId: gone.id })).edit,
    ).toBeNull();
  });
});
