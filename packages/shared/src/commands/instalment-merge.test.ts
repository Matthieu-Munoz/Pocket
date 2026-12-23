import { describe, expect, it } from "vitest";
import { exportJsonSchema } from "../api/export";
import { lineOverrideSchema } from "../domain/lines";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { instalmentProgress } from "../engine/pots";
import { dueDate, instalmentMonths, plannedAmount } from "../engine/schedule";
import { fixtureRecord } from "../fixtures/state-from-world";
import { idFor } from "../local/ids";
import { mergeRecord } from "../local/merge";
import { monthInputFor } from "../views/month-input";
import { exportDataFrom } from "./export";
import { DEVICE_B, Ledger } from "./ledger.testkit";

const january = "2028-01" as MonthKey;
const february = "2028-02" as MonthKey;
const dates = [
  "2028-02-03",
  "2028-03-03",
  "2028-04-03",
  "2028-05-03",
] as IsoDate[];
const split = [10000, 30000, 10000, 10000];

function purchase(
  order: string,
  paid: boolean,
  payments = split,
  beforeMerge?: (creator: Ledger) => void,
) {
  const a = new Ledger([]);
  a.at("2028-01-05" as IsoDate);
  a.ok({ type: "settings.startDay", body: { startDay: 5 } });
  const account = a.ok({
    type: "account.create",
    body: {
      name: "Courant",
      kind: "current",
      startingBalance: 100000,
      startingDate: a.today,
    },
  });
  const group = a.ok({
    type: "group.create",
    body: { name: "Plan", icon: "subscriptions", color: "menthe" },
  });
  a.ok({ type: "setup.patch", body: { done: true } });
  a.at("2028-02-11" as IsoDate);
  const b = a.fork(DEVICE_B);
  const change = () =>
    a.ok({ type: "account.monthStart", id: account.id, body: { startDay: 1 } });
  const create = (book: Ledger) => {
    const { line } = book.ok({
      type: "instalment.create",
      body: {
        name: "Canapé",
        accountId: account.id,
        groupId: group.id,
        dueDay: 3,
        total: payments.reduce((sum, c) => sum + c, 0),
        payments,
        firstMonth: january,
      },
    });
    if (paid) book.ok({ type: "automatic.materialize" });
    return line;
  };
  if (order === "change first") change();
  const parallel = order.startsWith("merge");
  const line = create(parallel ? b : a);
  if (order !== "change first") change();
  if (!parallel) return { book: a, line };
  beforeMerge?.(b);
  const [book, other] =
    order === "merge AB" ? ([a, b] as const) : ([b, a] as const);
  for (const [key, record] of other.records) {
    const previous = book.records.get(key);
    book.records.set(key, previous ? mergeRecord(previous, record) : record);
  }
  expect(book.state.get("account", account.id)?.monthStart).toEqual([
    { fromMonth: february, startDay: 1 },
  ]);
  return { book, line };
}

describe.each(["change first", "purchase first", "merge AB", "merge BA"])(
  "%s",
  (order) => {
    it.each([false, true])(
      "keeps the payments on their original dates (first posted before pull: %s)",
      (paid) => {
        const { book, line } = purchase(order, paid);
        const plan = monthInputFor(book.state, february);
        const months = instalmentMonths(line, plan);
        const amounts = months.map((m) => plannedAmount(line, m, plan));
        expect(months.map((m) => dueDate(line, m, plan))).toEqual(dates);
        expect.soft(amounts).toEqual(split);
        for (const [index, date] of dates.entries()) {
          if (index) book.at(date);
          book.ok({ type: "automatic.materialize" });
          expect(book.run({ type: "automatic.materialize" })).toMatchObject({
            writes: [],
          });
          const postings = book.state
            .all("transaction")
            .filter((t) => t.lineId === line.id)
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((t) => [t.date, t.amount]);
          const {
            made,
            paid: spent,
            toPay,
          } = instalmentProgress(line, monthInputFor(book.state, february));

          expect
            .soft(postings)
            .toEqual(dates.slice(0, index + 1).map((d, i) => [d, split[i]]));
          expect.soft(made).toBe(index + 1);
          expect
            .soft(spent)
            .toBe(split.slice(0, index + 1).reduce((s, c) => s + c, 0));
          expect.soft(spent + toPay).toBe(60000);
        }
      },
    );
  },
);

const march = "2028-03" as MonthKey;
function planned({ book, line }: ReturnType<typeof purchase>) {
  const input = monthInputFor(book.state, february);
  return instalmentMonths(line, input).map((m) =>
    plannedAmount(line, m, input),
  );
}

it("moves adjacent keys together, including equal-valued payments and a one-cent remainder", () => {
  const payments = [101, 150, 150, 101, 101, 102];
  const merged = purchase("merge BA", false, payments);
  expect(planned(merged)).toEqual(payments);
  const { book, line } = merged;
  book.ok({ type: "automatic.materialize" });
  book.ok({
    type: "lineOverride.put",
    lineId: line.id,
    month: march,
    body: { amount: 150 },
  });
  const rows = book.state
    .all("lineOverride")
    .sort((a, b) => a.month.localeCompare(b.month));
  expect(rows.map((o) => [o.month, o.amount, o.instalmentIndex])).toEqual([
    [march, 150, 1],
    ["2028-04", 150, 2],
    ["2028-07", 102, 5],
  ]);
  for (const row of rows)
    expect(row.id).toBe(idFor("lineOverride", [line.id, row.month]));
  expect(planned(merged)).toEqual(payments);
});

it("keeps a genuine one-month edit on the month vacated by a different payment, including delete", () => {
  const merged = purchase("merge AB", false);
  const { book, line } = merged;
  const key = { lineId: line.id, month: february };
  book.ok({ type: "lineOverride.put", ...key, body: { amount: 0 } });
  book.ok({ type: "automatic.materialize" });
  expect(planned(merged)).toEqual([0, 30000, 10000, 10000]);
  expect(book.state.all("transaction")).toEqual([]);
  book.ok({ type: "lineOverride.delete", ...key });
  expect(planned(merged)).toEqual(split);
  book.ok({
    type: "lineOverride.put",
    lineId: line.id,
    month: march,
    body: { amount: 31001 },
  });
  book.at("2028-03-03" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(planned(merged)).toEqual([10000, 31001, 10000, 10000]);
  expect(
    book.state
      .all("transaction")
      .map((t) => t.amount)
      .sort(),
  ).toEqual([10000, 31001]);
});

it.each([undefined, 1])(
  "retains a competing March row and never applies the displaced payment in February (index %s)",
  (instalmentIndex) => {
    const merged = purchase("merge BA", false);
    const { book, line } = merged;
    const row = book.state
      .all("lineOverride")
      .find((o) => o.month === february);
    if (!row) throw new Error("Missing February payment");
    book.put(
      fixtureRecord("lineOverride", {
        ...row,
        id: idFor("lineOverride", [line.id, march]),
        month: march,
        amount: 32123,
        instalmentIndex,
      }),
    );
    const before = book.state.records("lineOverride");
    book.ok({ type: "automatic.materialize" });
    expect(book.state.records("lineOverride")).toEqual(before);
    expect(planned(merged)).toEqual([10000, 32123, 10000, 10000]);
    book.ok({
      type: "lineOverride.put",
      lineId: line.id,
      month: february,
      body: { amount: 8100 },
    });
    expect(planned(merged)).toEqual([8100, 32123, 10000, 10000]);
  },
);

it("does not rewrite an incomplete split during a partial pull", () => {
  const { book } = purchase("merge BA", false);
  const row = book.state.all("lineOverride").find((o) => o.month === february);
  if (!row) throw new Error("Missing February payment");
  book.drop("lineOverride", row.id);
  const before = book.state.records("lineOverride");
  book.ok({ type: "automatic.materialize" });
  expect(book.state.records("lineOverride")).toEqual(before);
});

it("retains an already closed January posting and its snapshot when the calendar arrives", () => {
  const { book, line } = purchase("merge AB", true, split, (creator) =>
    creator.ok({
      type: "month.close",
      month: january,
      body: { leftoverChoice: { kind: "carry" } },
    }),
  );
  const original = book.state.records("transaction");
  expect(original).toHaveLength(1);
  const closed = book.state.records("monthClose");
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(book.state.records("monthClose")).toEqual(closed);
  expect(book.state.records("transaction")).toContainEqual(original[0]);
  expect(book.state.all("transaction")).toHaveLength(4);
  expect(instalmentProgress(line, book.input(february))).toMatchObject({
    made: 4,
    paid: 60000,
    toPay: 0,
  });
});

it("round-trips an unsettled split, with legacy month-only overrides readable after placement", () => {
  const { book, line } = purchase("merge AB", true);
  const data = exportDataFrom(book.state);
  const restored = new Ledger([]);
  restored.at(book.today);
  restored.ok({
    type: "legacy.import",
    body: exportJsonSchema.parse(JSON.parse(JSON.stringify(data))),
  });
  expect(exportDataFrom(restored.state).overrides).toEqual(data.overrides);
  expect(planned({ book: restored, line })).toEqual(split);
  restored.ok({ type: "automatic.materialize" });
  expect(exportDataFrom(restored.state).overrides).toEqual(data.overrides);
  restored.ok({
    type: "lineOverride.put",
    lineId: line.id,
    month: march,
    body: { amount: 30000 },
  });
  const placed = exportDataFrom(restored.state);
  const oldSchema = lineOverrideSchema.omit({ instalmentIndex: true });
  const legacy = {
    ...placed,
    lines: placed.lines.map(({ instalmentOverrideIds: _ids, ...line }) => line),
    overrides: placed.overrides.map((o) => oldSchema.parse(o)),
  };
  expect(legacy.overrides.map((o) => [o.month, o.amount])).toEqual([
    [march, 30000],
    ["2028-05", 10000],
  ]);
  const old = new Ledger([]);
  old.at(book.today);
  old.ok({ type: "legacy.import", body: legacy });
  const legacyLine = old.state.get("line", line.id);
  if (!legacyLine) throw new Error("Missing legacy line");
  expect(legacyLine.instalmentOverrideIds).toBeUndefined();
  expect(planned({ book: old, line: legacyLine })).toEqual(split);
  old.ok({ type: "automatic.materialize" });
  expect(exportDataFrom(old.state).overrides).toEqual(legacy.overrides);
});

it("does not overwrite pending keys when two missing custom amounts cancel out", () => {
  const merged = purchase(
    "merge AB",
    false,
    [100, 120, 80, 150, 50, 100, 100, 100],
  );
  const { book } = merged;
  const delayed = book.state
    .records("lineOverride")
    .filter((r) => r.data && (r.data.amount === 150 || r.data.amount === 50));
  expect(delayed).toHaveLength(2);
  for (const row of delayed) book.drop("lineOverride", row.id);
  const before = book.state.records("lineOverride");
  book.ok({ type: "automatic.materialize" });
  expect(
    book.run({
      type: "lineOverride.delete",
      lineId: merged.line.id,
      month: "2028-04" as MonthKey,
    }),
  ).toMatchObject({ error: "conflict" });
  expect.soft(book.state.records("lineOverride")).toEqual(before);
  for (const row of delayed) {
    const current = book.state.record("lineOverride", row.id);
    book.put(current ? mergeRecord(current, row) : row);
  }
  book.ok({ type: "automatic.materialize" });
  expect(planned(merged)).toEqual([100, 120, 80, 150, 50, 100, 100, 100]);
});

it("a deleted custom payment stays deleted through restore, without blocking automatic postings", () => {
  const { book, line } = purchase("merge BA", true);
  book.ok({ type: "lineOverride.delete", lineId: line.id, month: march });
  const restored = new Ledger([]);
  restored.at("2028-05-04" as IsoDate);
  restored.ok({ type: "legacy.import", body: exportDataFrom(book.state) });
  restored.ok({ type: "automatic.materialize" });
  expect(restored.state.all("lineOverride").map((o) => o.month)).toEqual([
    "2028-05",
  ]);
  expect(restored.state.all("transaction").map((t) => t.amount)).toEqual([
    10000, 10000, 10000, 10000,
  ]);
});

it("going back to the original day after settlement preserves the same payments", () => {
  const merged = purchase("merge BA", true);
  const { book, line } = merged;
  book.ok({ type: "automatic.materialize" });
  if (!line.defaultAccountId) throw new Error("Missing account");
  book.ok({
    type: "account.monthStart",
    id: line.defaultAccountId,
    body: { startDay: null },
  });
  expect(planned(merged)).toEqual(split);
  book.at("2028-05-03" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  const postings = book.state
    .all("transaction")
    .sort((a, b) => a.date.localeCompare(b.date));
  expect(postings.map((t) => t.amount)).toEqual(split);
  expect(postings.map((t) => t.date)).toEqual(dates);
});

it("places three payments posted offline before logging the last one", () => {
  const { book, line } = purchase("merge AB", true, split, (creator) => {
    creator.at("2028-04-04" as IsoDate);
    creator.ok({ type: "automatic.materialize" });
    expect(creator.state.all("transaction")).toHaveLength(3);
  });
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  const postings = book.state
    .all("transaction")
    .sort((a, b) => a.date.localeCompare(b.date));
  expect(postings.map((t) => t.amount)).toEqual(split);
  expect(postings.map((t) => t.date)).toEqual(dates);
  expect(instalmentProgress(line, book.input(february))).toMatchObject({
    made: 4,
    paid: 60000,
    toPay: 0,
  });
});

it("a legacy device already posted the larger payment on the new calendar: keep its keys and do not charge it again", () => {
  const merged = purchase("merge AB", false);
  const { book, line } = merged;
  // A pre-index device reads the same natural keys, but ignores the rank.
  const old = book.fork(DEVICE_B);
  for (const row of old.state.all("lineOverride"))
    old.edit("lineOverride", row.id, { instalmentIndex: undefined });
  old.ok({ type: "automatic.materialize" });
  const original = old.state.records("transaction");
  expect(original).toHaveLength(1);
  expect(original[0]?.data?.amount).toBe(30000);
  book.ok({ type: "automatic.materialize" });
  const own = book.state.records("transaction")[0];
  if (!own || !original[0]) throw new Error("Missing automatic entries");
  expect(own.data?.amount).toBe(10000);
  book.put(mergeRecord(own, original[0]));
  const keys = book.state.records("lineOverride");
  book.ok({ type: "automatic.materialize" });
  expect(book.state.records("lineOverride")).toEqual(keys);
  expect(instalmentProgress(line, book.input(february))).toMatchObject({
    made: 1,
    paid: 30000,
    toPay: 30000,
  });
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(book.state.records("transaction")).toContainEqual(original[0]);
  expect(book.state.all("transaction")).toHaveLength(4);
  expect(instalmentProgress(line, book.input(february))).toMatchObject({
    made: 4,
    paid: 60000,
    toPay: 0,
  });
});

it("closing the first payment's new month cannot strand the next payment there", () => {
  const merged = purchase("merge BA", true);
  const { book, line } = merged;
  book.ok({ type: "automatic.materialize" });
  book.at("2028-03-11" as IsoDate);
  for (const month of [january, february])
    book.ok({
      type: "month.close",
      month,
      body: { leftoverChoice: { kind: "carry" } },
    });
  const closed = book.state.records("monthClose");
  expect.soft(planned(merged)).toEqual(split);
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(book.state.records("monthClose")).toEqual(closed);
  expect(instalmentProgress(line, book.input(february))).toMatchObject({
    made: 4,
    paid: 60000,
    toPay: 0,
  });
});

it("skipping the first occurrence preserves the custom second amount", () => {
  const merged = purchase("merge AB", false);
  const { book, line } = merged;
  const { previous } = book.ok({
    type: "due.skip",
    body: { lineId: line.id, month: february },
  });
  expect.soft(previous).toBeNull();
  expect(planned(merged)).toEqual([0, 30000, 10000, 10000]);
});

it("waits for all custom rows when a push ends after the line and before its amounts", () => {
  const { book } = purchase("merge AB", false);
  const rows = book.state.records("lineOverride");
  expect(rows).toHaveLength(2);
  for (const row of rows) book.drop("lineOverride", row.id);
  book.at("2028-03-11" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect.soft(book.state.all("transaction")).toEqual([]);
  for (const row of rows) book.put(row);
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(
    book.state
      .all("transaction")
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => t.amount),
  ).toEqual(split);
});

it.each(["skip", "put", "delete"])(
  "places a displaced custom row before a %s even after an unrelated individual edit",
  (action) => {
    const payments = [10000, 10000, 30000, 10000, 10000];
    for (const legacy of [true, false]) {
      const merged = purchase("merge AB", false, payments, (creator) => {
        const line = creator.state.all("line")[0];
        if (!line) throw new Error("Missing line");
        const row = creator.ok({
          type: "lineOverride.put",
          lineId: line.id,
          month: "2028-05" as MonthKey,
          body: { amount: 9000 },
        });
        if (legacy)
          creator.edit("lineOverride", row.id, { instalmentIndex: undefined });
      });
      const { book, line } = merged;
      book.ok({ type: "automatic.materialize" });
      const key = { lineId: line.id, month: "2028-03" as MonthKey };
      if (action === "skip")
        expect
          .soft(
            book.ok({ type: "due.skip", pendingOnly: true, body: key })
              .previous,
          )
          .toBeNull();
      else if (action === "put")
        book.ok({ type: "lineOverride.put", ...key, body: { amount: 8100 } });
      else book.ok({ type: "lineOverride.delete", ...key });
      const result = planned(merged);
      const first = [
        10000,
        action === "skip" ? 0 : action === "put" ? 8100 : 10000,
        30000,
      ];
      // An older manual May stays month-keyed. A new one holds its
      // June 3 debit when the account begins on day 1.
      if (legacy) expect(result.slice(0, 4)).toEqual([...first, 9000]);
      else expect(result).toEqual([...first, 10000, 9000]);
    }
  },
);

it("a second device closing January and February before the split arrives still posts the open March amount", () => {
  const merged = purchase("merge AB", false);
  const { book, line } = merged;
  const overrides = book.state.records("lineOverride");
  const lines = book.state.records("line");
  for (const o of overrides) book.drop("lineOverride", o.id);
  book.drop("line", line.id);
  book.at("2028-03-11" as IsoDate);
  for (const month of [january, february])
    book.ok({
      type: "month.close",
      month,
      body: { leftoverChoice: { kind: "carry" } },
    });
  const snapshots = book.state.records("monthClose");
  for (const record of lines) book.put(record);
  for (const o of overrides) book.put(o);
  expect.soft(planned(merged)).toEqual(split);
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(book.state.records("monthClose")).toEqual(snapshots);
  expect(
    book.state
      .all("transaction")
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => [t.date, t.amount]),
  ).toEqual([
    ["2028-03-03", 30000],
    ["2028-04-03", 10000],
    ["2028-05-03", 10000],
  ]);
});

it("while the custom rows are missing the other device cannot skip, replace or freeze a guessed amount", () => {
  const { book, line } = purchase("merge AB", false);
  for (const o of book.state.records("lineOverride"))
    book.drop("lineOverride", o.id);
  book.at("2028-03-11" as IsoDate);
  const key = { lineId: line.id, month: february };
  expect
    .soft(book.run({ type: "due.skip", body: key }))
    .toMatchObject({ error: "conflict" });
  expect
    .soft(
      book.run({ type: "lineOverride.put", ...key, body: { amount: 8100 } }),
    )
    .toMatchObject({ error: "conflict" });
  const body = { leftoverChoice: { kind: "carry" as const } };
  book.ok({ type: "month.close", month: january, body });
  expect(
    book.run({ type: "month.close", month: february, body }),
  ).toMatchObject({ error: "conflict" });
});

it("waits for all payment keys across a calendar edit before the first push", () => {
  const { book, line } = purchase("purchase first", false);
  const rows = book.state
    .records("lineOverride")
    .filter((row) => !row.deletedAt);
  expect(rows).toHaveLength(2);
  for (const row of rows) book.drop("lineOverride", row.id);
  book.at("2028-03-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect.soft(book.state.all("transaction")).toEqual([]);
  for (const row of rows) book.put(row);
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(
    book.state
      .all("transaction")
      .filter((t) => t.lineId === line.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => t.amount),
  ).toEqual(split);
});

it("a skip uses the displayed March amount when a manual April edit wins over a displaced March key", () => {
  const merged = purchase(
    "merge BA",
    false,
    [10000, 10000, 30000, 10000],
    (creator) => {
      const line = creator.state.all("line")[0];
      if (!line) throw new Error("Missing purchase");
      const row = creator.ok({
        type: "lineOverride.put",
        lineId: line.id,
        month: "2028-04" as MonthKey,
        body: { amount: 9000 },
      });
      creator.edit("lineOverride", row.id, { instalmentIndex: undefined });
    },
  );
  const { book, line } = merged;
  book.ok({ type: "automatic.materialize" });
  expect(planned(merged)).toEqual([10000, 10000, 9000, 31000]);
  const key = { lineId: line.id, month: march };
  const skipped = book.ok({ type: "due.skip", body: key, pendingOnly: true });
  expect.soft(skipped.previous).toBeNull();
  expect.soft(skipped.override.instalmentIndex).toBe(1);
  expect.soft(planned(merged)).toEqual([10000, 0, 9000, 41000]);
  book.ok({ type: "lineOverride.delete", ...key });
  expect(planned(merged)).toEqual([10000, 10000, 9000, 31000]);
});

it("cannot report a successful deletion of the displayed payment while another key is missing", () => {
  const { book, line } = purchase("merge AB", false);
  const row = book.state.all("lineOverride").find((o) => o.month === "2028-04");
  if (!row) throw new Error("Missing custom amount");
  book.drop("lineOverride", row.id);
  const prior = book.state.records("lineOverride");
  expect
    .soft(
      book.run({ type: "lineOverride.delete", lineId: line.id, month: march }),
    )
    .toMatchObject({ error: "conflict" });
  expect(book.state.records("lineOverride")).toEqual(prior);
});

it("conditional removal compares the amount shown in the effective month and Undo cannot replace a newer edit", () => {
  const merged = purchase("merge AB", false);
  const { book, line } = merged;
  const key = { lineId: line.id, month: march, requireOpen: true as const };
  const original = book.state
    .all("lineOverride")
    .find((o) => o.month === february);
  if (!original) throw new Error("Missing payment");
  const expected = { ...original, month: march };
  const remove = { type: "lineOverride.delete" as const, ...key, expected };
  expect
    .soft(book.run({ ...remove, expected: { ...expected, amount: 14236 } }))
    .toMatchObject({ error: "conflict" });
  book.ok(remove);
  expect(planned(merged)[1]).toBe(10000);
  const undo = {
    type: "lineOverride.put" as const,
    ...key,
    expected: null,
    body: { amount: 30000 },
  };
  book.ok(undo);
  expect(planned(merged)[1]).toBe(30000);
  book.ok({ type: "lineOverride.put", ...key, body: { amount: 14236 } });
  expect.soft(book.run(remove)).toMatchObject({ error: "conflict" });
  expect.soft(book.run(undo)).toMatchObject({ error: "conflict" });
  expect(planned(merged)[1]).toBe(14236);
});

it("guards an edit or Undo queued into a month which has since closed", () => {
  const { book, line } = purchase("merge AB", false);
  book.at("2028-04-11" as IsoDate);
  for (const month of [january, february, march])
    book.ok({
      type: "month.close",
      month,
      body: { leftoverChoice: { kind: "carry" } },
    });
  const before = book.state.records("lineOverride");
  const key = { lineId: line.id, month: march, requireOpen: true as const };
  expect
    .soft(book.run({ type: "lineOverride.delete", ...key }))
    .toMatchObject({ error: "conflict" });
  expect
    .soft(
      book.run({ type: "lineOverride.put", ...key, body: { amount: 9999 } }),
    )
    .toMatchObject({ error: "conflict" });
  expect(book.state.records("lineOverride")).toEqual(before);
});

it("Undo of a confirmed skip restores the payment rank and refuses a stale second undo", () => {
  const merged = purchase("merge AB", false);
  const { book, line } = merged;
  const key = { lineId: line.id, month: march };
  const skip = book.ok({ type: "due.skip", body: key });
  expect(skip.previous).toBe(30000);
  expect(skip.override.instalmentIndex).toBe(1);
  const undo = {
    type: "lineOverride.put" as const,
    ...key,
    expected: skip.override,
    requireOpen: true as const,
    restoreSkip: true as const,
    body: { amount: 30000 },
  };
  const restored = book.ok(undo);
  expect.soft(restored.instalmentIndex).toBe(1);
  expect(planned(merged)).toEqual(split);
  expect(book.run(undo)).toMatchObject({ error: "conflict" });
});

it("a calendar change with a manual exception keeps all custom amounts at identifiable keys during upload", () => {
  const { book, line } = purchase("merge AB", false, split, (creator) => {
    const target = creator.state.all("line")[0];
    if (!target?.defaultAccountId) throw new Error("Missing purchase");
    creator.ok({
      type: "lineOverride.put",
      lineId: target.id,
      month: "2028-04" as MonthKey,
      body: { amount: 9000 },
    });
    creator.ok({
      type: "account.monthStart",
      id: target.defaultAccountId,
      body: { startDay: 1 },
    });
  });
  const rows = book.state
    .records("lineOverride")
    .filter((row) => !row.deletedAt);
  expect(rows).toHaveLength(2);
  for (const row of rows) book.drop("lineOverride", row.id);
  book.at("2028-03-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect.soft(book.state.all("transaction")).toEqual([]);
  for (const row of rows) book.put(row);
  book.at("2028-05-04" as IsoDate);
  book.ok({ type: "automatic.materialize" });
  expect(planned({ book, line })).toEqual([10000, 30000, 10000, 9000]);
  expect(
    book.state
      .all("transaction")
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => t.amount),
  ).toEqual([10000, 30000, 10000, 9000]);
});

function aprilEdit(order: string, legacy = false) {
  return purchase(
    order,
    false,
    [10000, 20000, 30000, 10000, 10000, 10000],
    (creator) => {
      const target = creator.state.all("line")[0];
      if (!target) throw new Error("Missing purchase");
      const row = creator.ok({
        type: "lineOverride.put",
        lineId: target.id,
        month: "2028-04" as MonthKey,
        body: { amount: 9000 },
      });
      // Simulate a pre-index adjustment without changing the new writer.
      if (legacy)
        creator.edit("lineOverride", row.id, { instalmentIndex: undefined });
    },
  );
}

it.each(["merge AB", "merge BA"])(
  "restores the manual April exception when reverting a competing change (%s)",
  (order) => {
    const merged = aprilEdit(order, true);
    const { book, line } = merged;
    if (!line.defaultAccountId) throw new Error("Missing account");
    expect(planned(merged)).toEqual([10000, 20000, 9000, 10000, 10000, 10000]);
    book.ok({
      type: "account.monthStart",
      id: line.defaultAccountId,
      body: { startDay: 5 },
    });
    const original = [10000, 20000, 30000, 9000, 10000, 10000];
    expect.soft(planned(merged)).toEqual(original);
    const indices = book.state
      .all("lineOverride")
      .flatMap((o) =>
        o.instalmentIndex === undefined ? [] : [o.instalmentIndex],
      );
    expect.soft(new Set(indices).size).toBe(indices.length);
    book.at("2028-07-04" as IsoDate);
    book.ok({ type: "automatic.materialize" });
    expect(
      book.state
        .all("transaction")
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => t.amount),
    ).toEqual(original);
  },
);

it.each(["skip", "remove"])(
  "a March %s targets the visible amount when April masks an adjacent displaced key",
  (action) => {
    const merged = aprilEdit("merge AB", true);
    const { book, line } = merged;
    book.ok({ type: "automatic.materialize" });
    expect(planned(merged).slice(0, 3)).toEqual([10000, 20000, 9000]);
    const key = { lineId: line.id, month: march };
    if (action === "skip")
      expect
        .soft(
          book.ok({ type: "due.skip", body: key, pendingOnly: true }).previous,
        )
        .toBe(20000);
    else {
      const prior = book.state
        .all("lineOverride")
        .find((o) => o.month === february);
      if (!prior) throw new Error("Missing payment");
      book.ok({
        type: "lineOverride.delete",
        ...key,
        expected: { ...prior, month: march },
        requireOpen: true,
      });
    }
    expect(planned(merged).slice(0, 3)).toEqual([
      10000,
      action === "skip" ? 0 : 10000,
      9000,
    ]);
  },
);

describe.each(["merge AB", "merge BA"])(
  "manual payments on competing calendars %s",
  (order) => {
    it.each(["edit", "skip", "unchanged"])(
      "keeps the payment date through reversal after %s",
      (action) => {
        const merged = aprilEdit(order);
        const { book, line } = merged;
        if (!line.defaultAccountId) throw new Error("Missing account");
        // A set April (day 5, paid May 3) to 90. Its payment is May on B.
        expect
          .soft(planned(merged))
          .toEqual([10000, 20000, 30000, 9000, 10000, 10000]);
        const key = { lineId: line.id, month: "2028-05" as MonthKey };
        if (action === "edit")
          book.ok({
            type: "lineOverride.put",
            ...key,
            body: { amount: 16489 },
          });
        if (action === "skip")
          expect
            .soft(
              book.ok({ type: "due.skip", body: key, pendingOnly: true })
                .previous,
            )
            .toBe(9000);
        const may = action === "edit" ? 16489 : action === "skip" ? 0 : 9000;
        const expected = [10000, 20000, 30000, may, 10000, 10000];
        expect.soft(planned(merged)).toEqual(expected);
        book.ok({
          type: "account.monthStart",
          id: line.defaultAccountId,
          body: { startDay: 5 },
        });
        expect.soft(planned(merged)).toEqual(expected);
        book.at("2028-10-04" as IsoDate);
        book.ok({ type: "automatic.materialize" });
        expect(
          book.state
            .all("transaction")
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((t) => [t.date, t.amount]),
        ).toEqual(
          expected
            .map((x, i) => [`2028-0${i + 2}-03`, x])
            .filter(([, x]) => x !== 0),
        );
      },
    );
  },
);

describe.each(["merge AB", "merge BA"])(
  "imported month-only exception %s",
  (order) => {
    it.each(["edit", "skip"])(
      "keeps a later %s of May 3 visible after day reversal",
      (action) => {
        const merged = aprilEdit(order, true);
        const { book, line } = merged;
        if (!line.defaultAccountId) throw new Error("Missing account");
        const key = { lineId: line.id, month: "2028-05" as MonthKey };
        if (action === "edit")
          book.ok({
            type: "lineOverride.put",
            ...key,
            body: { amount: 16489 },
            expected: null,
            requireOpen: true,
          });
        else
          expect(
            book.ok({ type: "due.skip", body: key, pendingOnly: true })
              .previous,
          ).toBeNull();
        const may = action === "edit" ? 16489 : 0;
        expect(planned(merged)[3]).toBe(may);
        book.ok({
          type: "account.monthStart",
          id: line.defaultAccountId,
          body: { startDay: 5 },
        });
        const expected = [10000, 20000, 30000, may, 10000, 10000];
        expect.soft(planned(merged)).toEqual(expected);
        const copy = new Ledger([]);
        copy.at("2028-10-04" as IsoDate);
        copy.ok({
          type: "legacy.import",
          body: exportJsonSchema.parse(
            JSON.parse(JSON.stringify(exportDataFrom(book.state))),
          ),
        });
        expect.soft(planned({ book: copy, line })).toEqual(expected);
        copy.ok({ type: "automatic.materialize" });
        expect(
          copy.state
            .all("transaction")
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((t) => [t.date, t.amount]),
        ).toEqual(
          expected
            .map((x, i) => [`2028-0${i + 2}-03`, x])
            .filter(([, x]) => x !== 0),
        );
      },
    );
  },
);

describe.each(["merge AB", "merge BA"])(
  "replace an older exception, then reverse %s",
  (order) => {
    it.each(["edit", "skip", "remove", "skipSame"])(
      "keeps the replacement separate from an adjacent %s",
      (action) => {
        const merged = aprilEdit(order, true);
        const { book, line } = merged;
        if (!line.defaultAccountId) throw new Error("Missing account");
        const key = { lineId: line.id, month: "2028-04" as MonthKey };
        book.ok({ type: "lineOverride.put", ...key, body: { amount: 15489 } });
        const indices = book.state
          .all("lineOverride")
          .flatMap((o) =>
            o.instalmentIndex === undefined ? [] : [o.instalmentIndex],
          );
        expect.soft(new Set(indices).size).toBe(indices.length);
        book.ok({
          type: "account.monthStart",
          id: line.defaultAccountId,
          body: { startDay: 5 },
        });
        const expected = [10000, 20000, 15489, 10000, 10000, 10000];
        expect.soft(planned(merged)).toEqual(expected);
        if (action === "edit") {
          book.ok({
            type: "lineOverride.put",
            ...key,
            body: { amount: 12345 },
            expected: null,
            requireOpen: true,
          });
          expected[3] = 12345;
        } else if (action === "remove") {
          book.ok({
            type: "lineOverride.delete",
            lineId: line.id,
            month: march,
            requireOpen: true,
          });
          expected[2] = 10000;
        } else {
          const same = action === "skipSame";
          const receipt = book.ok({
            type: "due.skip",
            body: { ...key, month: same ? march : key.month },
            pendingOnly: true,
          });
          expect.soft(receipt.previous).toBe(same ? 15489 : null);
          expected[same ? 2 : 3] = 0;
        }
        expect.soft(planned(merged)).toEqual(expected);
        book.at("2028-10-04" as IsoDate);
        book.ok({ type: "automatic.materialize" });
        expect(
          book.state
            .all("transaction")
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((t) => [t.date, t.amount]),
        ).toEqual(
          expected
            .map((x, i) => [`2028-0${i + 2}-03`, x])
            .filter(([, x]) => x !== 0),
        );
      },
    );
  },
);

describe.each(["merge AB", "merge BA"])("close after %s", (order) => {
  it.each([false, true])(
    "separates unresolved payments from adjacent months (special first amount: %s)",
    (custom) => {
      const amounts = [
        custom ? 12500 : 10000,
        20000,
        30000,
        10000,
        10000,
        10000,
      ];
      const merged = purchase(order, false, amounts, (book) => {
        const [line] = book.state.all("line");
        if (!line) throw new Error("Missing purchase");
        book.ok({
          type: "line.patch",
          id: line.id,
          body: { automatic: false },
        });
      });
      const { book, line } = merged;
      book.at("2028-03-11" as IsoDate);
      const close = (month: MonthKey) =>
        book.ok({
          type: "month.close",
          month,
          body: { leftoverChoice: { kind: "carry" } },
        });
      close(january);
      expect(planned(merged)).toEqual(amounts);
      const result = close(february);
      expect
        .soft(result.close.effects.replacedOverrides)
        .toEqual(custom ? [{ lineId: line.id, amount: 12500 }] : []);
      expect.soft(planned(merged)).toEqual([0, ...amounts.slice(1)]);
      expect.soft(close(february)).toEqual(result);
      book.ok({ type: "month.reopen", month: february });
      expect(planned(merged)).toEqual(amounts);
    },
  );
});
