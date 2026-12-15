// Phase 7, Task R2: the hostile cases of Review Focus 1 at the command layer
// (docs/design/states.md § Commands). A double submit of the same command
// writes once; the clock set to 2030 and back; midnight in Europe/Paris on a
// budget month's first day (the automatic materialization, the check-in's
// week, the close). The time zone of the device never matters: every "today"
// is read in Pocket's zone (`todayIn(POCKET_TIME_ZONE, …)`).
import { beforeEach, describe, expect, it } from "vitest";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { POCKET_TIME_ZONE, todayIn } from "../domain/primitives";
import { budgetMonthOf, weekOf } from "../engine/calendar";
import { exampleIds as X } from "../fixtures/example-world";
import { LocalStore } from "../local/store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
} from "../local/test-support";
import { ledgerRules } from "./late-changes";
import { DEC, JAN, Ledger, NOV } from "./ledger.testkit";
import type { CommandInput } from "./types";

const A = X.accounts;
const L = X.lines;
const PT = X.pendingTransfers;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

/**
 * What the records hold (data and tombstones), the clocks and `updatedAt`
 * aside: a second skip may stamp the same record again (one more outbox row
 * for the same record, never a second record).
 */
const contents = () =>
  [...ledger.records.entries()]
    .map(([k, r]) => {
      const { updatedAt: _, ...data } = (r.data ?? {}) as Record<
        string,
        unknown
      >;
      return `${k} ${JSON.stringify(data)} ${r.deletedAt ?? ""}`;
    })
    .sort();

/** Runs a command twice, as a double tap would: the second writes nothing new. */
function twice(command: CommandInput) {
  const first = ledger.run(command as never);
  const after = contents();
  const second = ledger.run(command as never);
  expect(contents()).toEqual(after);
  return { first, second };
}

/** A device's store with the ledger's records pulled, its wall clock at `wallMs`. */
async function storeOf(wallMs: number): Promise<LocalStore> {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  let n = 0;
  const store = await LocalStore.open(new MemoryAdapter(), p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: ledger.deviceId,
    wallMs: () => wallMs,
    today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
    newId: () =>
      `0193a5b2-7c00-7000-8000-0000${(++n).toString(16).padStart(8, "0")}` as Id,
  });
  const rows = await Promise.all(
    [...ledger.records.values()].map((r) =>
      sealedRow({ slotOf, sealRecord }, p, keys, r),
    ),
  );
  await store.applyPulled(rows, 1, { complete: true });
  return store;
}

const expense = (id: Id) =>
  ({
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount: 1599,
      date: "2026-12-09",
      accountId: A.compteCourant,
    },
  }) as CommandInput;

const expense2030 = (id: Id) =>
  ({
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount: 1599,
      date: "2030-06-15",
      accountId: A.compteCourant,
    },
  }) as CommandInput;

describe("a double submit writes once", () => {
  it("transaction.upsert with one id (Add's Enregistrer tapped twice): one transaction", () => {
    const id = ledger.newId();
    const before = ledger.transactions().length;
    const { first } = twice(expense(id));
    expect("result" in first).toBe(true);
    expect(ledger.transactions()).toHaveLength(before + 1);
  });

  it("transaction.delete, then transaction.restore, each twice", () => {
    const id = ledger.newId();
    ledger.ok(expense(id) as never);
    twice({ type: "transaction.delete", id });
    expect(ledger.tx(id)?.deletedAt).not.toBeNull();
    twice({ type: "transaction.restore", id });
    expect(ledger.tx(id)?.deletedAt).toBeNull();
  });

  it("due.validate with one transactionId: one expense", () => {
    const transactionId = ledger.newId();
    twice({
      type: "due.validate",
      body: {
        lineId: L.electricite,
        month: DEC,
        amount: 7120,
        accountId: A.compteCourant,
        date: "2026-12-10",
        transactionId,
      },
    } as CommandInput);
    expect(
      ledger
        .transactions()
        .filter((t) => t.lineId === L.electricite && t.countsFor === DEC),
    ).toHaveLength(1);
  });

  it("due.skip: one skip", () => {
    twice({ type: "due.skip", body: { lineId: L.electricite, month: DEC } });
  });

  it("transfer.done with one transactionId: one transfer, done once", () => {
    const transactionId = ledger.newId();
    twice({
      type: "transfer.done",
      id: PT.voyageBilletsDeTrain,
      body: { date: "2026-12-10" as IsoDate, transactionId },
    } as CommandInput);
    expect(
      ledger.transactions().filter((t) => t.id === transactionId),
    ).toHaveLength(1);
  });

  it("transfer.delete and transfer.restore, each twice", () => {
    twice({ type: "transfer.delete", id: PT.voyageBilletsDeTrain });
    expect(ledger.pending(PT.voyageBilletsDeTrain).deletedAt).not.toBeNull();
    twice({ type: "transfer.restore", id: PT.voyageBilletsDeTrain });
    expect(ledger.pending(PT.voyageBilletsDeTrain).deletedAt).toBeNull();
  });

  it("checkIn.done: one record, the first doneAt kept", () => {
    twice({ type: "checkIn.done", body: { week: "2026-12-10" as IsoDate } });
    expect(ledger.state.all("checkIn")).toHaveLength(1);
  });

  it("automatic.materialize: the second logs nothing", () => {
    ledger.today = "2026-12-20" as IsoDate;
    const { first, second } = twice({ type: "automatic.materialize" });
    expect(first).toMatchObject({ result: { logged: expect.any(Number) } });
    expect(second).toMatchObject({ result: { logged: 0 } });
  });

  it("month.reopen twice: reopened once, the first time kept", () => {
    twice({ type: "month.reopen", month: NOV });
  });

  it("account.archive and line.archive twice: the first archive time kept", () => {
    twice({ type: "account.archive", id: A.livretA } as CommandInput);
    twice({ type: "line.archive", id: L.netflix } as CommandInput);
  });
});

describe("a repeat that changes nothing writes nothing (R3)", () => {
  /** The repeats, each after the command that makes it one. */
  const repeats: [string, () => CommandInput[]][] = [
    ["account.archive", () => [{ type: "account.archive", id: A.livretA }]],
    [
      "account.unarchive",
      () => [
        { type: "account.archive", id: A.livretA },
        { type: "account.unarchive", id: A.livretA },
      ],
    ],
    ["pot.archive", () => [{ type: "pot.archive", id: X.pots.voyage }]],
    [
      "pot.unarchive",
      () => [
        { type: "pot.archive", id: X.pots.voyage },
        { type: "pot.unarchive", id: X.pots.voyage },
      ],
    ],
    ["group.archive", () => [{ type: "group.archive", id: X.groups.courses }]],
    [
      "group.unarchive",
      () => [
        { type: "group.archive", id: X.groups.courses },
        { type: "group.unarchive", id: X.groups.courses },
      ],
    ],
    ["line.archive", () => [{ type: "line.archive", id: L.netflix }]],
    [
      "line.unarchive",
      () => [
        { type: "line.archive", id: L.netflix },
        { type: "line.unarchive", id: L.netflix },
      ],
    ],
    [
      "transaction.delete",
      () => {
        const id = ledger.newId();
        return [expense(id), { type: "transaction.delete", id }];
      },
    ],
    [
      "transaction.restore",
      () => {
        const id = ledger.newId();
        return [
          expense(id),
          { type: "transaction.delete", id },
          { type: "transaction.restore", id },
        ];
      },
    ],
    [
      "transfer.delete",
      () => [{ type: "transfer.delete", id: PT.voyageBilletsDeTrain }],
    ],
    [
      "transfer.restore",
      () => [
        { type: "transfer.delete", id: PT.voyageBilletsDeTrain },
        { type: "transfer.restore", id: PT.voyageBilletsDeTrain },
      ],
    ],
    ["month.reopen", () => [{ type: "month.reopen", month: NOV }]],
  ];

  it.each(repeats)("%s", (_, make) => {
    const commands = make();
    for (const command of commands) ledger.ok(command as never);
    const last = commands.at(-1) as CommandInput;
    const stored = [...ledger.records.values()];
    expect(ledger.run(last as never)).toMatchObject({ writes: [] });
    expect([...ledger.records.values()]).toEqual(stored);
  });

  it("group.archive again after one line came back: that line alone is written", () => {
    const id = X.groups.courses;
    ledger.ok({ type: "group.archive", id } as never);
    const line = ledger.state.all("line").find((l) => l.groupId === id);
    if (!line) throw new Error("no line in the group");
    ledger.ok({ type: "line.unarchive", id: line.id } as never);
    expect(ledger.run({ type: "group.archive", id } as never)).toMatchObject({
      writes: [{ kind: "line", id: line.id }],
    });
  });

  it("line.delete again: refused, nothing written", () => {
    ledger.ok({ type: "line.delete", id: L.netflix } as never);
    expect(
      ledger.run({ type: "line.delete", id: L.netflix } as never),
    ).toMatchObject({ error: "not_found" });
  });
});

describe("a double submit of a create (R2)", () => {
  // Every create body takes the client's id (`id`; a set-aside's `billId`,
  // `savingsLineId` and its new pot's `id`): a retry with that id answers
  // the stored record and writes nothing. The gap is the call sites that
  // send no id (filed to the screen lanes). `plan.move` is the store's (below).
  const creates: [string, () => CommandInput][] = [
    [
      "account.create",
      () => ({
        type: "account.create",
        body: {
          id: ledger.newId(),
          name: "Compte joint",
          kind: "current",
          startingBalance: 10_000,
          startingDate: "2026-12-10",
        },
      }),
    ],
    [
      "pot.create",
      () => ({
        type: "pot.create",
        body: {
          id: ledger.newId(),
          accountId: A.livretA,
          name: "Vélo",
          icon: "savings",
          startingBalance: 0,
        },
      }),
    ],
    [
      "group.create",
      () => ({
        type: "group.create",
        body: {
          id: ledger.newId(),
          name: "Loisirs",
          icon: "sports_esports",
          color: "ardoise",
        },
      }),
    ],
    [
      "line.create",
      () => ({
        type: "line.create",
        body: {
          id: ledger.newId(),
          groupId: X.groups.courses,
          name: "Courses du soir",
          kind: "spending",
          amount: 3500,
          frequency: "weekly",
          startMonth: "2026-07",
        },
      }),
    ],
    [
      "instalment.create",
      () => ({
        type: "instalment.create",
        body: {
          id: ledger.newId(),
          name: "Canapé",
          groupId: X.groups.logement,
          total: 89_999,
          count: 4,
          firstMonth: "2027-01",
          dueDay: 8,
          accountId: A.compteCourant,
        },
      }),
    ],
    [
      "setAside.create",
      () => ({
        type: "setAside.create",
        body: {
          billId: ledger.newId(),
          savingsLineId: ledger.newId(),
          billName: "Assurance habitation",
          billAmount: 35_000,
          frequency: "yearly",
          billMonth: "2027-07",
          billDueDay: 30,
          billGroupId: X.groups.logement,
          savingsGroupId: X.groups.epargne,
          accountId: A.compteCourant,
          pot: {
            newPot: {
              id: ledger.newId(),
              accountId: A.livretA,
              name: "Provision assurance habitation",
              icon: "home",
              startingBalance: 0,
            },
          },
          monthlyAmount: 2917,
          fromMonth: "2026-08",
          savingsDueDay: 28,
        },
      }),
    ],
  ];

  it.each(creates)(
    "%s run twice with the client's id writes once",
    (_, make) => {
      const command = make();
      const before = ledger.records.size;
      const { first, second } = twice(command);
      expect("result" in first).toBe(true);
      expect(second).toMatchObject({ writes: [] });
      expect(ledger.records.size).toBeGreaterThan(before);
    },
  );

  // A move is relative (10 € from Coiffeur to Sorties in décembre: Coiffeur
  // 25 € → 15 €, Sorties 60 € → 70 €): its rule can't tell a repeat, so the
  // store does, by the ids it keeps (`StoreMeta.movesDone`; the store opened
  // again in local/move-once.test.ts).
  it("plan.move run twice with the client's id moves once", async () => {
    const store = await storeOf(Date.parse("2026-12-10T18:00:00.000Z"));
    const command = {
      type: "plan.move",
      body: {
        id: ledger.newId(),
        month: DEC,
        fromLineId: L.coiffeur,
        toLineId: L.sorties,
        amount: 1000,
      },
    } as const;
    const first = await store.run(command);
    const after = store.state.records("lineOverride");
    const second = await store.run(command);
    if ("error" in first || "error" in second) throw new Error("refused");
    expect(first.result.overrides.map((o) => o.amount).sort()).toEqual([
      1500, 7000,
    ]);
    expect(second).toEqual({ result: first.result, writes: [], notes: [] });
    expect(store.state.records("lineOverride")).toEqual(after);
    store.close();
  });
});

describe("the clock", () => {
  it("midnight in Europe/Paris on 1 January: the day turns at 23:00 UTC, whatever the device's zone", () => {
    expect(
      todayIn(POCKET_TIME_ZONE, new Date("2026-12-31T22:59:59.999Z")),
    ).toBe("2026-12-31");
    expect(
      todayIn(POCKET_TIME_ZONE, new Date("2026-12-31T23:00:00.000Z")),
    ).toBe("2027-01-01");
    // Summer time: midnight is 22:00 UTC.
    expect(
      todayIn(POCKET_TIME_ZONE, new Date("2027-06-30T22:00:00.000Z")),
    ).toBe("2027-07-01");
  });

  it("the automatic entries of January log at Paris midnight, not before, and once", () => {
    const janLoyer = () =>
      ledger
        .transactions()
        .filter((t) => t.lineId === L.loyer && t.occurrenceMonth === JAN);
    ledger.today = todayIn(
      POCKET_TIME_ZONE,
      new Date("2026-12-31T22:59:59.999Z"),
    );
    ledger.materialize();
    ledger.today = todayIn(
      POCKET_TIME_ZONE,
      new Date("2026-12-31T23:00:00.000Z"),
    );
    ledger.materialize();
    // Loyer is due on the 5th: nothing yet on the 1st.
    expect(janLoyer()).toHaveLength(0);
    ledger.today = "2027-01-05" as IsoDate;
    ledger.materialize();
    ledger.materialize();
    expect(janLoyer()).toHaveLength(1);
  });

  it("the budget month turns at Paris midnight on its first day (the 5th), the check-in's week on Monday's", () => {
    const rules = ledgerRules(ledger.state);
    const at = (iso: string) => todayIn(POCKET_TIME_ZONE, new Date(iso));
    // Janvier starts on the 5th (start day 5): 4 January 23:00 UTC is the 5th in Paris.
    expect(budgetMonthOf(at("2027-01-04T22:59:59.999Z"), rules)).toBe(DEC);
    expect(budgetMonthOf(at("2027-01-04T23:00:00.000Z"), rules)).toBe(JAN);
    // Monday 4 January 2027 starts in Paris at 3 January 23:00 UTC.
    expect(weekOf(at("2027-01-03T22:59:59.999Z")).start).toBe("2026-12-28");
    expect(weekOf(at("2027-01-03T23:00:00.000Z")).start).toBe("2027-01-04");
    // Two Terminer either side of that midnight: two weeks, one record each.
    ledger.ok({
      type: "checkIn.done",
      body: { week: at("2027-01-03T22:59:59.999Z") },
    });
    ledger.ok({
      type: "checkIn.done",
      body: { week: at("2027-01-03T23:00:00.000Z") },
    });
    ledger.ok({
      type: "checkIn.done",
      body: { week: at("2027-01-03T23:00:00.000Z") },
    });
    expect(
      ledger.state
        .all("checkIn")
        .map((c) => c.week)
        .sort(),
    ).toEqual(["2026-12-28", "2027-01-04"]);
  });

  it("décembre closes once its last day is over (Paris midnight), not a moment before, and once", () => {
    const at = (iso: string) => todayIn(POCKET_TIME_ZONE, new Date(iso));
    const close = () =>
      ledger.run({
        type: "month.close",
        month: DEC,
        body: { leftoverChoice: { kind: "carry" } },
      } as never);
    // Décembre's last moment (4 January, 23:59:59.999 in Paris): not over yet.
    ledger.today = at("2027-01-04T22:59:59.999Z");
    expect(ledger.today).toBe("2027-01-04");
    expect(close()).toMatchObject({ error: "conflict" });
    ledger.today = at("2027-01-04T23:00:00.000Z");
    const first = close();
    expect("result" in first).toBe(true);
    expect(close()).toMatchObject({ writes: [] });
    expect(
      ledger.state.all("monthClose").filter((c) => c.month === DEC),
    ).toHaveLength(1);
  });

  it("the clock set to 2030 and back: nothing is closed and no record is lost", () => {
    const before = ledger.transactions().length;
    ledger.today = "2030-06-15" as IsoDate;
    const logged = ledger.materialize();
    ledger.today = "2026-12-10" as IsoDate;
    expect(ledger.materialize()).toBe(0);
    expect(ledger.transactions().length).toBe(before + logged);
    expect(ledger.state.all("monthClose").every((c) => c.month <= NOV)).toBe(
      true,
    );
  });

  // R4: the store's "today" is its corrected clock (the wall clock plus the
  // offset the relay's `Date` gave), never the device's own date. A phone set
  // to 2030 whose relay says 10 December 2026 logs no automatic entry past
  // décembre and refuses an expense, a validated bill or a done transfer
  // dated in 2030. Before any relay date is known (Cloud Sync off, before the
  // first pull) the device clock stands, as the Ledger's tests above.
  const REAL = Date.parse("2026-12-10T18:00:00.000Z");
  const IN_2030 = Date.parse("2030-06-15T10:00:00.000Z");

  /** A phone whose clock says 2030, the world pulled; the relay's date known or not. */
  async function phoneIn2030(relayDateKnown: boolean): Promise<LocalStore> {
    const store = await storeOf(IN_2030);
    if (relayDateKnown) await store.setClockOffset(REAL - IN_2030);
    return store;
  }
  const real = "2026-12-10";
  const futureOf = (store: LocalStore) =>
    store.state
      .all("transaction")
      .filter((t) => t.deletedAt === null && t.date > real)
      .map((t) => t.date);

  it("the clock set to 2030, the relay's date known: no automatic entry is logged past the real month (R4)", async () => {
    const store = await phoneIn2030(true);
    await store.run({ type: "automatic.materialize" } as never);
    const future = store.state
      .all("transaction")
      .filter(
        (t) =>
          t.source === "automatic" &&
          (t.occurrenceMonth ?? "") > ("2027-01" as MonthKey),
      );
    expect(future).toEqual([]);
    expect(futureOf(store)).toEqual([]);
    store.close();
  });

  it("the clock set to 2030, no relay date known yet: the device clock stands", async () => {
    const store = await phoneIn2030(false);
    await store.run({ type: "automatic.materialize" } as never);
    expect(futureOf(store).length).toBeGreaterThan(0);
    store.close();
  });

  // The dated commands: the future-date guard (`body.date > ctx.today`)
  // reads the corrected today, so a date the device's clock offers (Add
  // defaults its date to today) is refused once the relay's date is known.
  const dated: [string, () => CommandInput][] = [
    ["transaction.upsert (Add)", () => expense2030(ledger.newId())],
    [
      "due.validate",
      () =>
        ({
          type: "due.validate",
          body: {
            lineId: L.electricite,
            month: DEC,
            amount: 7120,
            accountId: A.compteCourant,
            date: "2030-06-15",
            transactionId: ledger.newId(),
          },
        }) as CommandInput,
    ],
    [
      "transfer.done",
      () =>
        ({
          type: "transfer.done",
          id: PT.voyageBilletsDeTrain,
          body: { date: "2030-06-15", transactionId: ledger.newId() },
        }) as CommandInput,
    ],
  ];
  it.each(dated)(
    "the clock set to 2030, the relay's date known: %s refuses a date after the corrected today (R4)",
    async (_, make) => {
      const store = await phoneIn2030(true);
      const outcome = await store.run(make() as never);
      expect("error" in outcome).toBe(true);
      expect(futureOf(store)).toEqual([]);
      store.close();
    },
  );
  it.each(dated)(
    "the clock set to 2030, no relay date known yet: %s is accepted, dated 2030-06-15 (the device clock stands)",
    async (_, make) => {
      const store = await phoneIn2030(false);
      expect("result" in (await store.run(make() as never))).toBe(true);
      expect(futureOf(store)).toEqual(["2030-06-15"]);
      store.close();
    },
  );
});
