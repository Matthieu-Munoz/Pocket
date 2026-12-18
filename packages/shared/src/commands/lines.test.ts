// Ported from the service's lines.test.ts and the line cases of
// pots-and-accounts.test.ts: lines, month overrides and deleting a line with
// history. The SET NULL and CASCADE of the tables become tolerant reads and
// tombstones (design §7.3).
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_MESSAGES, VALIDATION_MESSAGES } from "../api/errors";
import type { Account } from "../domain/accounts";
import type { Group } from "../domain/groups";
import type { Pot } from "../domain/pots";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { countLineTransactions, transactionsOf } from "../views/rows";
import { archivedFilter, inListOrder } from "../views/support";
import { TestStore, txRow } from "../views/testing";

const WEEKLY_MESSAGE =
  "Seule une dépense au fil du mois peut se prévoir par semaine";
const DAY_MESSAGE = "Seule une ligne prévue par semaine peut avoir un jour";
const JAN = "2027-01" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const unknown = "0193a5b2-7c00-7000-8000-00000000dead" as Id;
const nf = { error: "not_found", message: ERROR_MESSAGES.not_found };

let s: TestStore;
let courant: Account;
let vacances: Pot;
let quotidien: Group;
let logement: Group;

beforeEach(() => {
  s = new TestStore(null, TODAY);
  const day = { startingDate: "2026-12-10", startingBalance: 0 };
  courant = s.ok({
    type: "account.create",
    body: { ...day, name: "Compte courant", kind: "current" },
  });
  const livret = s.ok({
    type: "account.create",
    body: { ...day, name: "Livret A", kind: "savings" },
  });
  vacances = s.ok({
    type: "pot.create",
    body: {
      accountId: livret.id,
      name: "Vacances",
      icon: "beach_access",
      startingBalance: 0,
    },
  });
  quotidien = s.ok({
    type: "group.create",
    body: { name: "Quotidien", icon: "shopping_cart", color: "menthe" },
  });
  logement = s.ok({
    type: "group.create",
    body: { name: "Logement", icon: "cottage", color: "ardoise" },
  });
});

const courses = () => ({
  groupId: quotidien.id,
  name: "Courses",
  kind: "spending" as const,
  amount: 3500,
  frequency: "weekly" as const,
  startMonth: "2026-07",
});
const loyer = () => ({
  groupId: logement.id,
  name: "Loyer",
  kind: "bill" as const,
  amount: 80_000,
  frequency: "monthly" as const,
  dueDay: 5,
  startMonth: "2026-01",
  automatic: true,
});

const lines = (archived?: boolean) =>
  inListOrder(s.all("line").filter(archivedFilter(archived)));
/** The overrides of the lines listed (`listLines`' second half). */
const overrides = (archived?: boolean) => {
  const ids = new Set(lines(archived).map((l) => l.id));
  return s.all("lineOverride").filter((o) => ids.has(o.lineId));
};
const put = (lineId: Id, month: MonthKey, amount: number) =>
  s.run({ type: "lineOverride.put", lineId, month, body: { amount } });

describe("line.create", () => {
  it("creates with defaults, last in its group", () => {
    const a = s.ok({ type: "line.create", body: courses() });
    expect(a).toMatchObject({
      ...courses(),
      anchorMonth: null,
      dueDay: null,
      endMonth: null,
      automatic: false,
      subscription: false,
      rollover: false,
      potId: null,
      sortOrder: 0,
      archivedAt: null,
    });
    const b = s.ok({
      type: "line.create",
      body: { ...courses(), name: "Pharmacie" },
    });
    const c = s.ok({ type: "line.create", body: loyer() });
    expect(b.sortOrder).toBe(1);
    expect(c.sortOrder).toBe(0);
  });

  it("a weekly bill: 400 with the weekly message", () => {
    expect(
      s.run({ type: "line.create", body: { ...loyer(), frequency: "weekly" } }),
    ).toEqual({ error: "invalid", message: WEEKLY_MESSAGE });
  });

  it("a savings line without potId: 400 Choisis la poche", () => {
    const savings = {
      ...loyer(),
      name: "Vacances",
      kind: "savings" as const,
      amount: 10_000,
    };
    expect(s.run({ type: "line.create", body: savings })).toEqual({
      error: "invalid",
      message: "Choisis la poche",
    });
    expect(
      s.ok({ type: "line.create", body: { ...savings, potId: vacances.id } })
        .potId,
    ).toBe(vacances.id);
  });

  it("a groupId or pot that doesn't exist: 404", () => {
    expect(
      s.run({ type: "line.create", body: { ...courses(), groupId: unknown } }),
    ).toEqual(nf);
    expect(
      s.run({
        type: "line.create",
        body: { ...loyer(), kind: "savings", potId: unknown },
      }),
    ).toEqual(nf);
  });

  it("a retry with the client's id answers the stored line and writes nothing", () => {
    const id = "0193a5b2-7c00-7000-8000-00000000abcd" as Id;
    const first = s.ok({ type: "line.create", body: { ...loyer(), id } });
    expect(s.run({ type: "line.create", body: { ...courses(), id } })).toEqual({
      writes: [],
      result: first,
      notes: [],
    });
  });
});

describe("line.patch", () => {
  it("merges the patch into the stored line", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    s.at("2026-12-11" as IsoDate);
    const patched = s.ok({
      type: "line.patch",
      id: line.id,
      body: { amount: 82_000 },
    });
    expect(patched).toEqual({ ...line, amount: 82_000, updatedAt: s.ctx.now });
  });

  it("re-checks the merged line: weekly spending → bill is 400 with the weekly message", () => {
    const line = s.ok({ type: "line.create", body: courses() });
    expect(
      s.run({
        type: "line.patch",
        id: line.id,
        body: { kind: "bill", dueDay: 5 },
      }),
    ).toEqual({ error: "invalid", message: WEEKLY_MESSAGE });
  });

  it("moving to another group puts it last there", () => {
    s.ok({ type: "line.create", body: loyer() });
    const line = s.ok({
      type: "line.create",
      body: { ...courses(), frequency: "monthly" },
    });
    expect(
      s.ok({ type: "line.patch", id: line.id, body: { groupId: logement.id } }),
    ).toMatchObject({ groupId: logement.id, sortOrder: 1 });
  });

  it("unknown line or group: 404", () => {
    expect(
      s.run({ type: "line.patch", id: unknown, body: { amount: 1 } }),
    ).toEqual(nf);
    const line = s.ok({ type: "line.create", body: loyer() });
    expect(
      s.run({ type: "line.patch", id: line.id, body: { groupId: unknown } }),
    ).toEqual(nf);
  });
});

describe("a line's own icon (D14)", () => {
  it("none by default: the group's; set at create, changed, cleared by a patch", () => {
    const a = s.ok({ type: "line.create", body: courses() });
    expect(a.icon ?? null).toBeNull();
    const b = s.ok({
      type: "line.create",
      body: { ...courses(), name: "Pharmacie", icon: "pets" },
    });
    expect(b.icon).toBe("pets");
    expect(
      s.ok({ type: "line.patch", id: b.id, body: { icon: "redeem" } }).icon,
    ).toBe("redeem");
    expect(
      s.ok({ type: "line.patch", id: b.id, body: { icon: null } }).icon,
    ).toBeNull();
  });

  it("refuses an icon outside the curated list (400)", () => {
    expect(
      s.run({
        type: "line.create",
        body: { ...courses(), icon: "not_an_icon" },
      }),
    ).toMatchObject({ error: "invalid" });
    const a = s.ok({ type: "line.create", body: courses() });
    expect(
      s.run({ type: "line.patch", id: a.id, body: { icon: "nope" } }),
    ).toMatchObject({ error: "invalid" });
  });
});

describe("the surprises line (D14, catchesUnplanned)", () => {
  const surprises = () => ({
    groupId: quotidien.id,
    name: "Achats ponctuels",
    kind: "spending" as const,
    amount: 44000,
    frequency: "monthly" as const,
    startMonth: "2027-01",
    catchesUnplanned: true,
  });

  it("a monthly spending line with no rollover takes the flag", () => {
    const a = s.ok({ type: "line.create", body: surprises() });
    expect(a.catchesUnplanned).toBe(true);
    // A line from before has none.
    expect(
      s.ok({ type: "line.create", body: courses() }).catchesUnplanned ?? false,
    ).toBe(false);
  });

  it("refuses the flag on a weekly, a rolled-over or a dated line (400)", () => {
    for (const body of [
      { ...surprises(), frequency: "weekly" as const },
      { ...surprises(), rollover: true },
      { ...loyer(), catchesUnplanned: true },
    ]) {
      expect(s.run({ type: "line.create", body })).toMatchObject({
        error: "invalid",
      });
    }
    const a = s.ok({ type: "line.create", body: surprises() });
    expect(
      s.run({ type: "line.patch", id: a.id, body: { rollover: true } }),
    ).toMatchObject({ error: "invalid" });
  });

  it("at most one live: a second is a conflict; once the first is archived, allowed", () => {
    const a = s.ok({ type: "line.create", body: surprises() });
    expect(
      s.run({ type: "line.create", body: { ...surprises(), name: "Autre" } }),
    ).toMatchObject({ error: "conflict" });
    const b = s.ok({ type: "line.create", body: courses() });
    expect(
      s.run({
        type: "line.patch",
        id: b.id,
        body: { frequency: "monthly", catchesUnplanned: true },
      }),
    ).toMatchObject({ error: "conflict" });
    s.ok({ type: "line.archive", id: a.id });
    expect(
      s.ok({ type: "line.create", body: { ...surprises(), name: "Autre" } })
        .catchesUnplanned,
    ).toBe(true);
    // Unarchiving the first would make two: refused.
    expect(s.run({ type: "line.unarchive", id: a.id })).toMatchObject({
      error: "conflict",
    });
  });
});

describe("archive, unarchive and the list", () => {
  it("archive sets archivedAt and drops it from the default list; unarchive clears it", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    const other = s.ok({ type: "line.create", body: courses() });
    put(line.id, JAN, 0);
    put(other.id, JAN, 500);

    const archived = s.ok({ type: "line.archive", id: line.id });
    expect(archived.archivedAt).toBe(s.ctx.now);
    expect(lines().map((l) => l.id)).toEqual([other.id]);
    expect(overrides().map((o) => o.lineId)).toEqual([other.id]);
    expect(lines(true).map((l) => l.id)).toEqual([line.id]);
    expect(overrides(true)).toMatchObject([
      { lineId: line.id, month: JAN, amount: 0 },
    ]);

    const back = s.ok({ type: "line.unarchive", id: line.id });
    expect(back.archivedAt).toBeNull();
    expect(lines()).toHaveLength(2);
  });

  it("archiving again keeps the first archive time", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    const first = s.ok({ type: "line.archive", id: line.id });
    s.at("2026-12-11" as IsoDate);
    expect(s.ok({ type: "line.archive", id: line.id }).archivedAt).toBe(
      first.archivedAt,
    );
  });

  it("unknown id: 404", () => {
    expect(s.run({ type: "line.archive", id: unknown })).toEqual(nf);
    expect(s.run({ type: "line.unarchive", id: unknown })).toEqual(nf);
  });
});

describe("overrides", () => {
  it("a second put on the same month replaces the first, one record (idFor); delete tombstones it", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    const skip = s.ok({
      type: "lineOverride.put",
      lineId: line.id,
      month: JAN,
      body: { amount: 0 },
    });
    expect(skip).toMatchObject({
      id: idFor("lineOverride", [line.id, JAN]),
      lineId: line.id,
      month: JAN,
      amount: 0,
    });
    const more = s.ok({
      type: "lineOverride.put",
      lineId: line.id,
      month: JAN,
      body: { amount: 5000 },
    });
    expect(more).toMatchObject({ id: skip.id, amount: 5000 });
    expect(overrides()).toEqual([more]);

    expect(
      s.ok({ type: "lineOverride.delete", lineId: line.id, month: JAN }),
    ).toEqual({ ok: true });
    expect(overrides()).toEqual([]);
    // Deleting again is a no-op.
    expect(
      s.run({ type: "lineOverride.delete", lineId: line.id, month: JAN }),
    ).toEqual({ writes: [], result: { ok: true }, notes: [] });
    // Put again: the same record comes back.
    expect(put(line.id, JAN, 100)).toMatchObject({
      result: { id: skip.id, amount: 100 },
    });
  });

  it("two devices putting the same month offline make the same record", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    const other = new TestStore(null, TODAY);
    for (const [k, r] of s.records) other.records.set(k, r);
    const a = put(line.id, JAN, 100);
    const b = other.run({
      type: "lineOverride.put",
      lineId: line.id,
      month: JAN,
      body: { amount: 200 },
    });
    const id = idFor("lineOverride", [line.id, JAN]);
    expect("writes" in a && a.writes.map((w) => w.id)).toEqual([id]);
    expect("writes" in b && b.writes.map((w) => w.id)).toEqual([id]);
  });

  it("an override on an unknown line: 404", () => {
    expect(put(unknown, JAN, 100)).toEqual(nf);
    expect(
      s.run({ type: "lineOverride.delete", lineId: unknown, month: JAN }),
    ).toEqual(nf);
  });

  it("a bad month or amount: 400", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    expect(put(line.id, "2027-13" as MonthKey, 100)).toMatchObject({
      error: "invalid",
    });
    expect(put(line.id, JAN, 1.5)).toMatchObject({ error: "invalid" });
  });

  it("a negative override replaces the amount, so only a weekly line (an extra) takes one", () => {
    const bill = s.ok({ type: "line.create", body: loyer() });
    expect(put(bill.id, JAN, -5000)).toEqual({
      error: "invalid",
      message: VALIDATION_MESSAGES.negativeOverride,
    });
    expect(overrides()).toEqual([]);
    const weekly = s.ok({ type: "line.create", body: courses() });
    expect(put(weekly.id, JAN, -5500)).toMatchObject({
      result: { lineId: weekly.id, amount: -5500 },
    });
  });
});

describe("switching to or from weekly", () => {
  it("drops the line's overrides, whose meaning would change", () => {
    const weekly = s.ok({ type: "line.create", body: courses() });
    put(weekly.id, JAN, -5500);
    s.ok({
      type: "line.patch",
      id: weekly.id,
      body: { frequency: "monthly", amount: 60000 },
    });
    expect(overrides()).toEqual([]);

    const bill = s.ok({ type: "line.create", body: loyer() });
    put(bill.id, JAN, 0);
    s.ok({ type: "line.patch", id: bill.id, body: { amount: 81000 } });
    s.ok({ type: "line.patch", id: bill.id, body: { frequency: "every2" } });
    expect(overrides()).toHaveLength(1);
  });
});

describe("a weekly line's day", () => {
  it("a weekly spending line with weekDay 3: stored", () => {
    const row = s.ok({
      type: "line.create",
      body: { ...courses(), weekDay: 3 },
    });
    expect(row).toMatchObject({ ...courses(), weekDay: 3 });
    expect(lines()).toMatchObject([{ id: row.id, weekDay: 3 }]);
  });

  it("a line created without a day stores weekDay null", () => {
    expect(s.ok({ type: "line.create", body: courses() }).weekDay).toBeNull();
  });

  it("a monthly line with weekDay 3: 400 with the message on weekDay", () => {
    expect(
      s.run({ type: "line.create", body: { ...loyer(), weekDay: 3 } }),
    ).toEqual({ error: "invalid", message: DAY_MESSAGE });
    expect(lines()).toEqual([]);
  });

  it("patching only the day keeps the line's overrides", () => {
    const line = s.ok({
      type: "line.create",
      body: { ...courses(), weekDay: 3 },
    });
    put(line.id, JAN, 2000);
    const extra = overrides();
    expect(
      s.ok({ type: "line.patch", id: line.id, body: { weekDay: 5 } }).weekDay,
    ).toBe(5);
    expect(overrides()).toEqual(extra);
    expect(
      s.ok({ type: "line.patch", id: line.id, body: { weekDay: null } })
        .weekDay,
    ).toBeNull();
    expect(overrides()).toEqual(extra);
  });

  it("moving a weekly line with a day to monthly: the day cleared, overrides dropped", () => {
    const line = s.ok({
      type: "line.create",
      body: { ...courses(), weekDay: 3 },
    });
    put(line.id, JAN, 2000);
    expect(
      s.ok({
        type: "line.patch",
        id: line.id,
        body: { frequency: "monthly", amount: 60000 },
      }),
    ).toMatchObject({ frequency: "monthly", amount: 60000, weekDay: null });
    expect(overrides()).toEqual([]);
  });

  it("moving to monthly and naming a day: 400 on weekDay, nothing changed", () => {
    const line = s.ok({
      type: "line.create",
      body: { ...courses(), weekDay: 3 },
    });
    put(line.id, JAN, 2000);
    const extra = overrides();
    expect(
      s.run({
        type: "line.patch",
        id: line.id,
        body: { frequency: "monthly", weekDay: 3 },
      }),
    ).toEqual({ error: "invalid", message: DAY_MESSAGE });
    expect(lines()).toMatchObject([
      { id: line.id, frequency: "weekly", weekDay: 3 },
    ]);
    expect(overrides()).toEqual(extra);
  });

  it("giving a day to a monthly line: 400 on weekDay", () => {
    const line = s.ok({ type: "line.create", body: loyer() });
    expect(
      s.run({ type: "line.patch", id: line.id, body: { weekDay: 2 } }),
    ).toEqual({ error: "invalid", message: DAY_MESSAGE });
  });

  it("a day out of 1…7: 400", () => {
    expect(
      s.run({ type: "line.create", body: { ...courses(), weekDay: 0 } }),
    ).toMatchObject({ error: "invalid" });
    const line = s.ok({ type: "line.create", body: courses() });
    expect(
      s.run({ type: "line.patch", id: line.id, body: { weekDay: 8 } }),
    ).toMatchObject({ error: "invalid" });
  });

  it("an instalment's bill line and a set-aside's two lines have no day", () => {
    const res = s.ok({
      type: "instalment.create",
      body: {
        name: "Canapé",
        groupId: logement.id,
        total: 89999,
        count: 4,
        firstMonth: "2027-01",
        dueDay: 8,
        accountId: courant.id,
      },
    });
    expect(res.line.weekDay).toBeNull();
    const aside = s.ok({
      type: "setAside.create",
      body: {
        billName: "Assurance habitation",
        billAmount: 35000,
        frequency: "yearly",
        billMonth: "2027-07",
        billDueDay: 30,
        billGroupId: logement.id,
        savingsGroupId: quotidien.id,
        accountId: courant.id,
        pot: { potId: vacances.id },
        monthlyAmount: 2917,
        fromMonth: "2026-08",
        savingsDueDay: 28,
      },
    });
    expect(aside.bill.weekDay).toBeNull();
    expect(aside.savings.weekDay).toBeNull();
  });
});

describe("default place in the group", () => {
  it("orders new lines income, bills, savings, spending, then due day, then name", () => {
    const mk = (
      name: string,
      kind: "income" | "bill" | "spending",
      dueDay: number | null,
    ) =>
      s.ok({
        type: "line.create",
        body: {
          groupId: logement.id,
          name,
          kind,
          amount: 1000,
          frequency: "monthly",
          dueDay,
          startMonth: "2026-07",
        },
      });
    mk("Courses", "spending", null);
    mk("Loyer", "bill", 5);
    mk("Salaire", "income", 5);
    mk("Eau", "bill", 20);
    mk("Assurance", "bill", 5);
    expect(lines().map((l) => l.name)).toEqual([
      "Salaire",
      "Assurance",
      "Loyer",
      "Eau",
      "Courses",
    ]);
    expect(lines().map((l) => l.sortOrder)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("line.delete", () => {
  it("keeps its transactions, read hors plan; its overrides are tombstoned with it", () => {
    const line = s.ok({ type: "line.create", body: courses() });
    put(line.id, JAN, 1000);
    const ids = [
      "0193a5b2-7c00-7000-8000-0000000000f1",
      "0193a5b2-7c00-7000-8000-0000000000f2",
    ] as Id[];
    for (const [i, id] of ids.entries()) {
      s.put(
        "transaction",
        txRow({
          id,
          accountId: courant.id,
          lineId: line.id,
          amount: 2200,
          date: `2026-12-0${8 + i}` as IsoDate,
        }),
      );
    }
    expect(countLineTransactions(s.state, line.id)).toBe(2);
    expect(s.ok({ type: "line.delete", id: line.id })).toEqual({ ok: true });

    expect(lines()).toEqual([]);
    expect(s.all("lineOverride")).toEqual([]);
    expect(
      s.state.record("lineOverride", idFor("lineOverride", [line.id, JAN]))
        ?.deletedAt,
    ).not.toBeNull();
    const kept = transactionsOf(s.state);
    expect(kept.map((t) => t.id).sort()).toEqual([...ids].sort());
    for (const t of kept) expect(t.lineId).toBeNull();
    expect(countLineTransactions(s.state, line.id)).toBe(0);
  });

  it("unknown id: 404", () => {
    expect(s.run({ type: "line.delete", id: unknown })).toEqual(nf);
  });
});

describe("a line's pot and loan account (pots-and-accounts)", () => {
  const G = X.groups;
  const L = X.lines;
  const A = X.accounts;
  const P = X.pots;
  const savings = (fields: Record<string, unknown>) => ({
    groupId: G.epargne,
    name: "Nouvelle épargne",
    kind: "savings" as const,
    amount: 5000,
    frequency: "monthly" as const,
    startMonth: "2026-07",
    dueDay: 5,
    ...fields,
  });

  it("potId must be a pot: an account's id is a 404 like any unknown pot", () => {
    const w = new TestStore(exampleWorld, TODAY);
    expect(
      w.run({ type: "line.create", body: savings({ potId: A.livretA }) }),
    ).toEqual(nf);
    expect(
      w.run({ type: "line.patch", id: L.voyage, body: { potId: A.livretA } }),
    ).toEqual(nf);
  });

  it("loanAccountId must be a loan account: 400", () => {
    const w = new TestStore(exampleWorld, TODAY);
    expect(
      w.run({
        type: "line.create",
        body: {
          groupId: G.prets,
          name: "Faux prêt",
          kind: "bill",
          amount: 5000,
          frequency: "monthly",
          startMonth: "2026-07",
          dueDay: 10,
          loanAccountId: A.compteCourant,
        },
      }),
    ).toEqual({ error: "invalid", message: ERROR_MESSAGES.invalid });
    expect(
      w.run({
        type: "line.patch",
        id: L.pretAuto,
        body: { loanAccountId: A.livretA },
      }),
    ).toEqual({ error: "invalid", message: ERROR_MESSAGES.invalid });
  });

  it("a real pot and a real loan are fine", () => {
    const w = new TestStore(exampleWorld, TODAY);
    expect(
      w.ok({ type: "line.create", body: savings({ potId: P.voyage }) }).potId,
    ).toBe(P.voyage);
    expect(
      w.ok({
        type: "line.patch",
        id: L.pretAuto,
        body: { loanAccountId: A.pretEtudiant },
      }).loanAccountId,
    ).toBe(A.pretEtudiant);
  });
});
