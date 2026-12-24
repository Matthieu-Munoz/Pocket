// Decision 11 (actions round): a new command writes only what an app that
// doesn't know it already reads. Commands never travel; records do, each
// sealed, merged by its clock and parsed by its kind's schema. So a new
// command is safe when all it writes is
// - a kind and a version the shipped apps know (another one is quarantined);
// - data with no field their schema lacks (it would be dropped on their next
//   edit);
// - or a tombstone, which has had one shape since local-first shipped.
// Reading is all this proves. An app that doesn't have these commands reads
// the operations of a deleted pot but refuses to edit them (404), and one that
// still holds a deleted tag's id (409, until the tombstone is wiped).
import { beforeEach, describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { mergeRecord } from "../local/merge";
import { parseRecord } from "../local/records";
import type { LocalRecord } from "../local/types";
import { accountsBundle } from "../views/accounts";
import { activityBundle } from "../views/activity";
import { homeBundle } from "../views/home";
import { planBundle } from "../views/plan";
import { TestStore } from "../views/testing";
import { planRestoreOf } from "./plan-restore";
import type { CommandInput, CommandType } from "./types";

const TODAY = "2026-12-10" as IsoDate;

/**
 * The fields of each kind these commands write, as APK 2800 (`d1d1efbd`)
 * knows them. Never add one here: it pins what is already installed.
 */
const ROW = "createdAt id updatedAt";
const KNOWN: Partial<Record<LocalRecord["kind"], string>> = {
  tag: `${ROW} name`,
  account: `${ROW} archivedAt checkedOn kind monthStart name sortOrder starred startingBalance startingDate`,
  pot: `${ROW} accountId archivedAt icon name sortOrder startingBalance targetAmount targetMonth`,
  firstMonth: `${ROW} at day held later made month opening passed`,
  group: `${ROW} archivedAt color icon name sortOrder`,
  line: `${ROW} amount anchorMonth archivedAt automatic catchesUnplanned defaultAccountId dueDay endMonth frequency groupId icon instalmentCount instalmentTotal kind loanAccountId name paidFromPotId potId previousPrice priceChangedOn renewalReminder rollover sortOrder startMonth stoppedDebit subscription weekDay`,
  lineOverride: `${ROW} amount lineId month`,
  transaction: `${ROW} accountId amount beforePocket clientOpId countsFor date deletedAt description emoji lineId name occurrenceMonth paidFromPotId potId source tags toAccountId toPotId type`,
};

let here: TestStore;
let there: TestStore;
beforeEach(() => {
  here = new TestStore(exampleWorld, TODAY);
  there = new TestStore(exampleWorld, TODAY);
});

/** Sends what changed as the relay does: JSON, parsed and merged by the other app. */
function sync() {
  for (const [key, record] of here.records) {
    const before = there.records.get(key);
    if (JSON.stringify(before) === JSON.stringify(record)) continue;
    const parsed = parseRecord(JSON.parse(JSON.stringify(record)));
    if (!parsed.ok) throw new Error(`${key} quarantined: ${parsed.reason}`);
    there.records.set(
      key,
      before ? mergeRecord(parsed.record, before) : parsed.record,
    );
  }
}
const run = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => {
  const before = here.state;
  const outcome = here.run(command);
  if ("error" in outcome) throw new Error(outcome.message);
  for (const w of outcome.writes) {
    expect(Object.keys(KNOWN)).toContain(w.kind);
    const known = KNOWN[w.kind] ?? "";
    if (w.data)
      for (const field of Object.keys(w.data))
        expect(known.split(" "), `${w.kind}.${field}`).toContain(field);
  }
  sync();
  expect([...there.records]).toEqual([...here.records]);
  // Every screen's bundle still reads.
  homeBundle(there.state, { today: TODAY });
  accountsBundle(there.state, { today: TODAY });
  return {
    result: outcome.result,
    undo: planRestoreOf(before, outcome.writes),
  };
};

describe("an app that doesn't know the actions round's commands", () => {
  it("reads a tag renamed, deleted, and both undone", () => {
    const id = X.tags.anniversaireLea;
    const names = () => there.all("tag").map((t) => t.name);
    const renamed = run({ type: "tag.rename", id, body: { name: "Léa" } });
    expect(names()).toEqual(["Léa"]);
    const { undo } = renamed.result;
    if (!undo) throw new Error("no undo");
    run({ type: "tag.undo", ...undo });
    expect(names()).toEqual(["Anniversaire Léa"]);
    run({ type: "tag.delete", id });
    expect(names()).toEqual([]);
    // It can still edit, there, an operation that had the tag.
    const tx = exampleWorld.transactions.find((t) => t.tags.length > 0);
    if (!tx) throw new Error("no tagged operation");
    expect(there.get("transaction", tx.id)?.tags).toEqual([]);
    there.ok({ type: "transaction.delete", id: tx.id });
  });

  it("reads an account and a pot deleted, then restored", () => {
    const account = run({
      type: "account.create",
      body: {
        name: "Livret B",
        kind: "savings",
        startingBalance: 0,
        startingDate: TODAY,
      },
    }).result;
    const pot = run({
      type: "pot.create",
      body: {
        accountId: account.id,
        name: "Vélo",
        icon: "pedal_bike",
        startingBalance: 0,
      },
    }).result;
    run({ type: "pot.delete", id: pot.id });
    run({ type: "account.delete", id: account.id });
    expect(there.get("pot", pot.id)).toBeNull();
    expect(there.get("account", account.id)).toBeNull();
    run({ type: "account.restore", id: account.id });
    run({ type: "pot.restore", id: pot.id });
    expect(there.get("account", account.id)?.name).toBe("Livret B");
    expect(there.get("pot", pot.id)?.name).toBe("Vélo");
  });

  it("keeps an operation written on an account deleted meanwhile", () => {
    const { id } = run({
      type: "account.create",
      body: {
        name: "Espèces 2",
        kind: "cash",
        startingBalance: 0,
        startingDate: TODAY,
      },
    }).result;
    const op = "0193a5b2-7c00-7000-8000-00000000ed01" as Id;
    there.ok({
      type: "transaction.upsert",
      id: op,
      body: { type: "expense", amount: 500, date: TODAY, accountId: id },
    });
    here.ok({ type: "account.delete", id });
    sync();
    expect(there.get("account", id)).toBeNull();
    expect(there.get("transaction", op)?.amount).toBe(500);
    homeBundle(there.state, { today: TODAY });
    accountsBundle(there.state, { today: TODAY });
    activityBundle(there.state, { today: TODAY, query: {} });
    planBundle(there.state, { today: TODAY, month: "2026-12" as MonthKey });
  });

  it("reads one line restored from its group, and a plan save undone", () => {
    const amount = () => there.get("line", X.lines.courses)?.amount;
    const before = amount();
    const { undo } = run({
      type: "line.patch",
      id: X.lines.courses,
      body: { amount: 55_000 },
      scope: { month: "2027-02" as MonthKey, only: false },
    });
    expect(amount()).toBe(55_000);
    if (!undo) throw new Error("no undo");
    run(undo);
    expect(amount()).toBe(before);
    run({ type: "group.archive", id: X.groups.courses });
    run({
      type: "group.unarchive",
      id: X.groups.courses,
      only: X.lines.courses,
    });
    expect(there.get("line", X.lines.courses)?.archivedAt).toBeNull();
  });

  // The sans-date round adds one optional field, `undated`: not in KNOWN,
  // which pins what is installed. An older app reads the line without it, an
  // ordinary _Au fil du mois_ line for the same amount in the same month, and
  // drops it on its next edit of the line: an envelope again, never a loss.
  it("reads a purchase with no date as an envelope, and drops the flag on its edit", () => {
    const made = here.ok({
      type: "line.create",
      body: {
        groupId: X.groups.courses,
        name: "Coiffeur",
        kind: "spending",
        amount: 2500,
        frequency: "once",
        anchorMonth: "2026-12" as MonthKey,
        startMonth: "2026-12" as MonthKey,
        undated: true,
      },
    });
    const moved = here.ok({
      type: "line.postpone",
      id: made.id,
      month: "2026-12" as MonthKey,
    });
    expect(moved.lineId).toBe(made.id);
    const known = (KNOWN.line ?? "").split(" ");
    const { undated, ...rest } = here.get("line", made.id) ?? {};
    expect(undated).toBe(true);
    for (const field of Object.keys(rest)) expect(known).toContain(field);

    // What the older app holds after its strict parse, then its edit.
    sync();
    there.put("line", rest);
    homeBundle(there.state, { today: TODAY });
    planBundle(there.state, { today: TODAY, month: "2027-01" as MonthKey });
    there.ok({ type: "line.patch", id: made.id, body: { amount: 3000 } });
    expect(there.get("line", made.id)).toMatchObject({
      kind: "spending",
      amount: 3000,
      anchorMonth: "2027-01",
    });
    expect(there.get("line", made.id)?.undated).toBeUndefined();
  });
});
