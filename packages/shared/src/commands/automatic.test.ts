// Automatic entries, materialized (Task L2): the service's tests
// (`automatic.test.ts`, `pot-payments.test.ts`'s automatic set-aside bill)
// against the state in memory, and Review Focus 1: two devices'
// materializations are the same records, and a delete beats them.
import { beforeEach, describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { fixtureRecord, recordsFromWorld } from "../fixtures/state-from-world";
import { idFor } from "../local/ids";
import {
  AUTOMATIC_BATCH,
  AUTOMATIC_MONTHS,
  materializeAutomatic,
} from "./automatic";
import { DEC, DEVICE_B, Ledger, NOV, OCT } from "./ledger.testkit";

const A = X.accounts;
const P = X.pots;
const L = X.lines;
const T = X.transactions;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

const on = (day: string) => {
  ledger.today = day as IsoDate;
  return ledger.materialize();
};

/** The automatic rows of a line, deleted ones included, oldest first. */
const automaticRows = (lineId: Id, month?: MonthKey) =>
  ledger
    .transactions()
    .filter(
      (t) =>
        t.lineId === lineId &&
        t.source === "automatic" &&
        (month === undefined || t.occurrenceMonth === month),
    )
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

describe("materializeAutomatic", () => {
  it("on 10 December everything due is already logged: nothing to write", () => {
    expect(materializeAutomatic(ledger.state, "2026-12-10" as IsoDate)).toEqual(
      [],
    );
  });

  it("on 12 December logs Téléphone once, on its due date at its plan, on its account: natural-key id, zero clock", () => {
    const writes = materializeAutomatic(ledger.state, "2026-12-12" as IsoDate);
    const id = idFor("transaction", [L.telephone, DEC]);
    expect(writes).toEqual([
      expect.objectContaining({ kind: "transaction", id, zeroClock: true }),
    ]);
    expect(on("2026-12-12")).toBe(1);
    expect(automaticRows(L.telephone)).toEqual([
      expect.objectContaining({
        id,
        type: "expense",
        amount: 1599,
        date: "2026-12-12",
        countsFor: DEC,
        occurrenceMonth: DEC,
        source: "automatic",
        accountId: A.compteCourant,
        lineId: L.telephone,
        beforePocket: false,
        deletedAt: null,
        toAccountId: null,
        toPotId: null,
        name: null,
        emoji: null,
      }),
    ]);
    expect(ledger.state.record("transaction", id)?.hlc).toBe(
      `0000000000000-0000-${ledger.deviceId}`,
    );
    // Again: nothing more.
    expect(on("2026-12-12")).toBe(0);
    expect(automaticRows(L.telephone)).toHaveLength(1);
  });

  it("the command answers how many it logged", () => {
    ledger.today = "2026-12-12" as IsoDate;
    expect(ledger.ok({ type: "automatic.materialize" })).toEqual({ logged: 1 });
    expect(ledger.ok({ type: "automatic.materialize" })).toEqual({ logged: 0 });
  });

  it("two devices' materializations of Netflix for décembre have the same id and merge", () => {
    const phone = ledger.fork(DEVICE_B);
    on("2026-12-15");
    phone.today = "2026-12-15" as IsoDate;
    phone.materialize();
    const id = idFor("transaction", [L.netflix, DEC]);
    expect(ledger.state.get("transaction", id)).toEqual(
      phone.state.get("transaction", id),
    );
    Ledger.sync(ledger, phone);
    const netflix = (l: Ledger) =>
      l
        .transactions()
        .filter((t) => t.lineId === L.netflix && t.countsFor === DEC);
    expect(netflix(ledger).map((t) => t.id)).toEqual([id]);
    expect(netflix(phone)).toEqual(netflix(ledger));
    expect(ledger.summary(DEC).figures).toEqual(phone.summary(DEC).figures);
  });

  it("a deleted entry is never logged again", () => {
    on("2026-12-12");
    const [entry] = automaticRows(L.telephone);
    if (!entry) throw new Error("no entry");
    ledger.ok({ type: "transaction.delete", id: entry.id });
    ledger.ok({ type: "transaction.delete", id: T.loyer });

    expect(on("2026-12-13")).toBe(0);
    const telephone = automaticRows(L.telephone);
    expect(telephone).toHaveLength(1);
    expect(telephone[0]?.deletedAt).not.toBeNull();
    const loyer = automaticRows(L.loyer, DEC);
    expect(loyer).toHaveLength(1);
    expect(loyer[0]?.deletedAt).not.toBeNull();
  });

  it("a deleted entry stays deleted once its tombstone's data is wiped (the 30 days)", () => {
    on("2026-12-12");
    const id = idFor("transaction", [L.telephone, DEC]);
    ledger.ok({ type: "transaction.delete", id });
    const record = ledger.state.record("transaction", id);
    if (!record) throw new Error("no record");
    ledger.put({ ...record, data: null });
    expect(on("2027-01-13")).toBeGreaterThan(0);
    expect(ledger.state.record("transaction", id)?.data).toBeNull();
    expect(automaticRows(L.telephone, DEC)).toEqual([]);
  });

  it("a deleted entry stays deleted after another device's materialization pass", () => {
    const phone = ledger.fork(DEVICE_B);
    on("2026-12-12");
    const id = idFor("transaction", [L.telephone, DEC]);
    ledger.ok({ type: "transaction.delete", id });
    // The phone, offline, materializes the same entry later.
    phone.today = "2026-12-13" as IsoDate;
    phone.materialize();
    expect(phone.state.get("transaction", id)).not.toBeNull();
    Ledger.sync(ledger, phone);
    for (const device of [ledger, phone]) {
      expect(device.state.get("transaction", id)).toBeNull();
      expect(device.state.record("transaction", id)?.deletedAt).not.toBeNull();
      device.today = "2026-12-13" as IsoDate;
      device.materialize();
      expect(device.state.get("transaction", id)).toBeNull();
    }
    expect(ledger.summary(DEC).figures).toEqual(phone.summary(DEC).figures);
  });

  it("unopened since 20 October with octobre and novembre not closed: both months get their entries", () => {
    // The seed without novembre's rows, octobre and novembre never closed.
    ledger = new Ledger(recordsFromWorld(W));
    ledger.drop("monthClose", X.closes.octobre);
    ledger.drop("monthClose", X.closes.novembre);
    on("2026-10-20");
    const octobreBefore = automaticRows(L.loyer, OCT);
    expect(octobreBefore).toHaveLength(1);

    on("2026-12-10");
    const monthly = [
      [L.loyer, 78000, "-05"],
      [L.pretAuto, 21600, "-10"],
      [L.telephone, 1599, "-12"],
      [L.netflix, 1349, "-15"],
      [L.pretEtudiant, 9500, "-15"],
    ] as const;
    for (const month of [OCT, NOV]) {
      for (const [lineId, amount, day] of monthly) {
        const rows = automaticRows(lineId, month);
        expect(rows, `${lineId} ${month}`).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          amount,
          date: `${month}${day}`,
          countsFor: month,
          deletedAt: null,
        });
      }
    }
    expect(automaticRows(L.loyer, OCT)).toEqual(octobreBefore);
    expect(automaticRows(L.loyer, DEC)).toHaveLength(1);
    expect(automaticRows(L.telephone, DEC)).toHaveLength(0);
  });

  it("a reopened month is never filled in: its missing entry stays to validate", () => {
    ledger.edit("monthClose", X.closes.novembre, {
      reopenedAt: "2026-12-06T08:00:00.000Z",
    });
    on("2026-12-10");
    expect(automaticRows(L.telephone, NOV)).toHaveLength(0);
  });

  it("a closed month is never filled in", () => {
    ledger = new Ledger(recordsFromWorld(W));
    on("2026-12-10");
    expect(automaticRows(L.telephone, NOV)).toHaveLength(0);
  });

  it("no account on the line: the settings' default account; none anywhere: nothing logged", () => {
    ledger.edit("line", L.telephone, { defaultAccountId: null });
    ledger.edit("settings", X.settings, { defaultAccountId: A.livretA });
    expect(on("2026-12-12")).toBe(1);
    expect(automaticRows(L.telephone)[0]?.accountId).toBe(A.livretA);

    ledger = new Ledger();
    ledger.edit("line", L.telephone, { defaultAccountId: null });
    ledger.edit("settings", X.settings, { defaultAccountId: null });
    expect(on("2026-12-12")).toBe(0);
    expect(automaticRows(L.telephone)).toHaveLength(0);
  });

  it("never redirects an archived line account, and only catches up once on restore", () => {
    ledger.edit("settings", X.settings, { defaultAccountId: A.livretA });
    ledger.ok({ type: "account.archive", id: A.compteCourant });
    const balance = ledger.accountBalance(A.compteCourant);
    expect(on("2026-12-20")).toBe(0);
    expect(ledger.accountBalance(A.compteCourant)).toBe(balance);
    expect(automaticRows(L.telephone, DEC)).toHaveLength(0);
    ledger.ok({ type: "account.unarchive", id: A.compteCourant });
    expect(on("2026-12-20")).toBe(3);
    expect(ledger.accountBalance(A.compteCourant)).toBe(
      balance - 1599 - 1349 - 9500,
    );
    expect(on("2026-12-20")).toBe(0);
  });

  it("waits if the only default account has been archived", () => {
    ledger.edit("line", L.telephone, { defaultAccountId: null });
    ledger.ok({ type: "account.archive", id: A.compteCourant });
    expect(on("2026-12-12")).toBe(0);
  });

  it.each(["account", "pot", "same account"] as const)(
    "skips an unavailable savings destination (%s) and still posts unrelated bills",
    (target) => {
      ledger.edit("line", L.provision, { automatic: true });
      if (target === "account")
        ledger.ok({ type: "account.archive", id: A.livretA });
      if (target === "pot") ledger.ok({ type: "pot.archive", id: P.provision });
      if (target === "same account")
        ledger.edit("line", L.provision, { defaultAccountId: A.livretA });
      on("2026-12-28");
      expect(automaticRows(L.provision)).toHaveLength(0);
      expect(automaticRows(L.telephone, DEC)).toHaveLength(1);
    },
  );

  it("an automatic savings line logs a transfer into its pot", () => {
    ledger.edit("line", L.provision, { automatic: true });
    on("2026-12-28");
    expect(automaticRows(L.provision)).toEqual([
      expect.objectContaining({
        type: "transfer",
        amount: 2917,
        date: "2026-12-28",
        accountId: A.compteCourant,
        toAccountId: A.livretA,
        toPotId: P.provision,
      }),
    ]);
  });

  it("before setup's start day there is nothing to log", () => {
    for (const rule of ledger.state.all("monthStartRule")) {
      ledger.drop("monthStartRule", rule.id);
    }
    expect(on("2026-12-12")).toBe(0);
  });

  it("Home's summary: Téléphone counts as settled at its plan", () => {
    ledger.today = "2026-12-12" as IsoDate;
    expect(
      ledger.summary(DEC).due.find((d) => d.lineId === L.telephone),
    ).toMatchObject({ status: "settled", actual: 1599, automatic: true });
  });

  it("a manual expense made offline on an automatic line isn't counted twice", () => {
    const id = ledger.newId();
    ledger.today = "2026-12-13" as IsoDate;
    ledger.ok({
      type: "transaction.upsert",
      id,
      body: {
        type: "expense",
        amount: 1599,
        date: "2026-12-12",
        accountId: A.compteCourant,
        lineId: L.telephone,
      },
    });
    ledger.materialize();
    expect(automaticRows(L.telephone, DEC)).toHaveLength(0);
    expect(
      ledger
        .transactions()
        .filter(
          (t) =>
            t.lineId === L.telephone &&
            t.deletedAt === null &&
            t.date >= "2026-12-01",
        )
        .map((t) => t.id),
    ).toEqual([id]);
  });
});

// A bill line with `paidFromPotId` (Assurance auto from Provision) is paid
// from its pot when it logs itself: the same potRepay as an upsert.
describe("a pot-paid bill logged automatically writes its potRepay", () => {
  const dueInDecember = () =>
    ledger.edit("line", L.assuranceAuto, { anchorMonth: DEC, dueDay: 11 });
  const assuranceRows = () =>
    ledger.transactions().filter((t) => t.lineId === L.assuranceAuto);
  const live = <R extends { deletedAt: string | null }>(rows: R[]) =>
    rows.filter((r) => r.deletedAt === null);

  it("logged on its day: 350 € from Provision (116,68 €) repays 11 668, once, with a natural-key id", () => {
    dueInDecember();
    on("2026-12-11");
    on("2026-12-11");
    const [row, ...others] = assuranceRows();
    expect(others).toEqual([]);
    if (!row) throw new Error("Not logged");
    expect(row).toMatchObject({
      source: "automatic",
      amount: 35000,
      paidFromPotId: P.provision,
    });
    expect(live(ledger.repaysOf(row.id))).toEqual([
      expect.objectContaining({
        id: idFor("pendingTransfer", ["potRepay", row.id]),
        fromAccountId: A.livretA,
        fromPotId: P.provision,
        toAccountId: A.compteCourant,
        toPotId: null,
        amount: 11668,
        sourceMonth: DEC,
        doneAt: null,
      }),
    ]);
  });

  it("two devices: one row, one repay", () => {
    dueInDecember();
    const phone = ledger.fork(DEVICE_B);
    on("2026-12-11");
    phone.today = "2026-12-11" as IsoDate;
    phone.materialize();
    Ledger.sync(ledger, phone);
    expect(assuranceRows()).toHaveLength(1);
    expect(
      live(ledger.transactions())
        .filter(() => true)
        .flatMap((t) => ledger.repaysOf(t.id))
        .filter((r) => r.fromPotId === P.provision && r.deletedAt === null)
        .map((r) => r.amount),
    ).toEqual([11668]);
  });

  it("from an emptied pot: logged as a plain bill, no repay", () => {
    dueInDecember();
    ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: {
        type: "transfer",
        amount: 11668,
        date: "2026-12-10",
        accountId: A.livretA,
        potId: P.provision,
        toAccountId: A.compteCourant,
      },
    });
    on("2026-12-11");
    const [row] = assuranceRows();
    if (!row) throw new Error("Not logged");
    expect(row.paidFromPotId).toBeNull();
    expect(ledger.repaysOf(row.id)).toEqual([]);
  });

  it("from an archived pot: logged as a plain bill", () => {
    dueInDecember();
    ledger.edit("pot", P.provision, { archivedAt: "2026-12-10T10:00:00.000Z" });
    on("2026-12-11");
    expect(assuranceRows()[0]?.paidFromPotId).toBeNull();
  });
});

describe("a budget with years to catch up", () => {
  /** Only Loyer, automatic since 1986, no month closed and nothing logged. */
  const since1986 = () => {
    const from = "1986-12" as MonthKey;
    const rent = W.lines.find((l) => l.id === L.loyer);
    if (!rent) throw new Error("no Loyer");
    const at = "2026-12-01T08:00:00.000Z";
    const rule = idFor("monthStartRule", [from]);
    const records = recordsFromWorld(W).filter(
      (r) =>
        r.kind === "account" || r.kind === "settings" || r.kind === "group",
    );
    return new Ledger([
      ...records,
      fixtureRecord("monthStartRule", {
        id: rule,
        createdAt: at,
        updatedAt: at,
        fromMonth: from,
        startDay: 1,
      }),
      fixtureRecord("line", {
        ...rent,
        startMonth: from,
        anchorMonth: null,
        endMonth: null,
        automatic: true,
      }),
    ]);
  };

  it("looks at the last ten years, a batch at a time, the oldest first", () => {
    ledger = since1986();
    const months = () =>
      ledger
        .transactions()
        .map((t) => t.occurrenceMonth as MonthKey)
        .sort();
    const passes: number[] = [];
    for (let more = true; more; ) {
      const result = ledger.ok({ type: "automatic.materialize" });
      passes.push(result.logged);
      more = result.more === true;
    }
    expect(passes).toEqual([AUTOMATIC_BATCH, AUTOMATIC_BATCH, 0]);
    expect(months()).toHaveLength(AUTOMATIC_MONTHS);
    expect(months()[0]).toBe("2017-01");
    expect(months().at(-1)).toBe(DEC);
  });
});
