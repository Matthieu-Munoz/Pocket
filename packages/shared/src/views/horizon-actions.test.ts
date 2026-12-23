// What À venir's and Abonnements' rows open and offer (actions round, lane
// horizon): a month's figures made of lines, its pots and loans, the actions
// of a subscription's row, _Juste cette fois_ and a name already in the plan.
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import {
  exampleIds as ids,
  exampleWorld as world,
} from "../fixtures/example-world";
import { slipsView } from "../ui/objects/slips";
import { subscriptionActions } from "../ui/subscriptions";
import { monthDetails, monthPlaces, outlook, readColumn } from "./outlook";
import { matchingBills, renewals, subscriptionRowKey } from "./renewals";
import { logAutomaticForTest, TestStore } from "./testing";

const today = "2026-12-10" as IsoDate;
const newStore = (day = today) => {
  const store = new TestStore(world, day);
  logAutomaticForTest(store, day);
  return store;
};
function year(s: TestStore) {
  const view = outlook(s.state, today);
  if (view.kind !== "plan") throw Error("empty");
  return view;
}
function subs(s: TestStore, day = today) {
  const view = renewals(s.state, day);
  if (!view) throw Error("empty");
  return view;
}
const kinds = (r: Parameters<typeof subscriptionActions>[0], testing = false) =>
  subscriptionActions(r, testing).map((a) => a.kind);

describe("a coming month's figures", () => {
  it("are made of lines whose amounts add up to them, every month", () => {
    for (const m of year(newStore()).months) {
      const sum = (kind: keyof typeof m.lines) =>
        m.lines[kind].reduce((a, l) => a + (l.amount ?? 0), 0);
      expect([
        sum("income"),
        sum("bill"),
        sum("spending"),
        sum("savings"),
      ]).toEqual([m.income, m.bills, m.spending, m.savings]);
    }
  });

  it("list a bill its pot pays, without an amount, and count only what the pot can't pay", () => {
    const s = newStore();
    const july = () => {
      const m = year(s).months.find((m) => m.month === "2027-07");
      if (!m) throw Error("no July");
      return m;
    };
    const auto = () =>
      monthDetails(july())
        .find((r) => r.kind === "bill")
        ?.lines.find((l) => l.id === ids.lines.assuranceAuto);
    expect(auto()).toMatchObject({
      name: "Assurance auto",
      value: "avec sa poche",
    });
    expect(july().notes).toContainEqual({
      text: expect.stringContaining("est payée par sa poche."),
      potId: ids.pots.provision,
    });
    const line = s.state.get("line", ids.lines.assuranceAuto);
    s.put("line", { ...line, amount: 100000 });
    expect(auto()?.value).toMatch(/^−/);
    const sum = july().lines.bill.reduce((a, l) => a + (l.amount ?? 0), 0);
    expect(sum).toBe(july().bills);
    // Archived, it has no page to open.
    const pot = s.state.get("pot", ids.pots.provision);
    s.put("pot", { ...pot, archivedAt: "2026-12-09T09:00:00.000Z" });
    const about = july().notes.filter((n) => n.text.includes("sa poche"));
    expect(about.length).toBeGreaterThan(0);
    expect(about.every((n) => n.potId === null)).toBe(true);
  });

  it("add up its pots and loans, those empty or repaid left out", () => {
    const v = year(newStore());
    const [january] = v.months;
    if (!january) throw Error("no January");
    const places = monthPlaces(january, v.projections);
    expect(places.map((p) => [p.kind, p.name])).toEqual([
      ...january.pots
        .filter((p) => p.balance)
        .map((p) => ["pot", v.projections.find((x) => x.id === p.potId)?.name]),
      ...january.loans.map((l) => [
        "loan",
        v.projections.find((x) => x.id === l.accountId)?.name,
      ]),
    ]);
    expect(places.some((p) => p.kind === "loan")).toBe(true);
    const empty = {
      pots: january.pots.map((p) => ({ ...p, balance: 0 })),
      loans: january.loans.map((l) => ({ ...l, remaining: 0 })),
    };
    expect(monthPlaces(empty, v.projections)).toEqual([]);
  });

  it("name the line each row of Ligne par ligne stands for, none for a section", () => {
    const { rows } = year(newStore()).timeline;
    for (const r of rows) {
      expect(r.lineId).toBe(r.children || r.id === "off" ? undefined : r.id);
      for (const child of r.children ?? []) expect(child.lineId).toBe(child.id);
    }
  });

  it("read the month of an address, and none that isn't one of the thirteen", () => {
    const v = year(newStore());
    expect(readColumn(v, "2026-12")).toBe(0);
    expect(readColumn(v, "2027-03")).toBe(3);
    for (const month of ["2026-11", "2028-01", "mars", "", null])
      expect(readColumn(v, month)).toBeNull();
  });
});

describe("a subscription's actions", () => {
  it("are the open row's buttons, then its operations once it was paid", () => {
    const row = subs(newStore()).rows.find(
      (r) => r.line.id === ids.lines.netflix,
    );
    if (!row) throw Error("no Netflix");
    const paid = { ...row, since: "2026-10-15" as IsoDate };
    expect(kinds(paid)).toEqual(["trial", "price", "edit", "operations"]);
    expect(subscriptionActions(row, true)[0]?.label).toBe("Le garder");
    expect(kinds({ ...row, since: undefined })).toEqual([
      "trial",
      "price",
      "edit",
    ]);
  });
  it("are fewer for a last payment, an earlier one and a stopped line", () => {
    const [row] = subs(newStore()).rows;
    if (!row) throw Error("no row");
    const paid = { ...row, since: "2026-10-15" as IsoDate };
    expect(kinds({ ...paid, final: true })).toEqual([
      "resume",
      "edit",
      "operations",
    ]);
    expect(kinds({ ...paid, readOnly: true })).toEqual(["operations"]);
    expect(kinds({ ...paid, since: undefined, readOnly: true })).toEqual([]);
    expect(subscriptionActions({ ...paid, stopped: true })).toEqual([
      { kind: "resume", label: "Reprendre" },
      { kind: "edit", label: "Modifier" },
      { kind: "operations", label: "Voir les opérations" },
    ]);
  });
});

describe("Juste cette fois", () => {
  const day = "2026-12-16" as IsoDate;
  const id = ids.lines.netflix;
  const paid = (amount: number) => {
    const s = newStore(day);
    const payment = s
      .all("transaction")
      .find((t) => t.lineId === id && t.date === "2026-12-15");
    if (!payment) throw Error("no payment");
    s.put("transaction", { ...payment, amount });
    return s;
  };
  const row = (s: TestStore) => subs(s, day).rows.find((r) => r.line.id === id);

  it("gives the paid month its amount: the price stays and the slip goes", () => {
    const s = paid(1499);
    const once = row(s)?.once;
    expect(once).toEqual({
      lineId: id,
      month: "2026-12",
      amount: 1499,
      was: null,
    });
    if (!once) throw Error("no slip");
    s.ok({
      type: "lineOverride.put",
      lineId: once.lineId,
      month: once.month,
      body: { amount: once.amount },
      requireOpen: true,
    });
    expect(row(s)).toMatchObject({
      corrected: null,
      once: null,
      line: { amount: 1349 },
      next: { month: "2027-01", amount: 1349 },
    });
  });
  it("claims no price change once the next payment is back at the price", () => {
    const s = paid(1499);
    const once = row(s)?.once;
    if (!once) throw Error("no slip");
    s.ok({
      type: "lineOverride.put",
      lineId: once.lineId,
      month: once.month,
      body: { amount: once.amount },
      requireOpen: true,
    });
    const later = "2027-01-16" as IsoDate;
    logAutomaticForTest(s.at(later), later);
    expect(
      s
        .all("transaction")
        .filter((t) => t.lineId === id && t.date >= "2026-12-15")
        .map((t) => [t.date, t.amount])
        .sort(),
    ).toEqual([
      ["2026-12-15", 1499],
      ["2027-01-15", 1349],
    ]);
    const paidRow = subs(s, later).rows.find((r) => r.line.id === id);
    expect(paidRow).toMatchObject({ corrected: null, line: { amount: 1349 } });
    expect(paidRow?.previous).toBeUndefined();
  });
  it("still names the price before, when a payment differs with no amount of its own", () => {
    const s = paid(1499);
    const later = "2027-01-16" as IsoDate;
    logAutomaticForTest(s.at(later), later);
    expect(subs(s, later).rows.find((r) => r.line.id === id)?.previous).toBe(
      1499,
    );
  });
  it("is only for a price that went up", () => {
    const fell = row(paid(1199));
    expect(fell?.corrected?.amount).toBe(1199);
    expect(fell?.once).toBeNull();
  });
  it("remembers the amount the month had of its own", () => {
    const s = paid(1499);
    s.ok({
      type: "lineOverride.put",
      lineId: id,
      month: "2026-12" as MonthKey,
      body: { amount: 1400 },
    });
    expect(row(s)?.once?.was).toBe(1400);
  });
  it("leaves a closed month alone", () => {
    const s = paid(1499);
    const [close] = s.all("monthClose");
    if (!close) throw Error("no close to copy");
    s.put("monthClose", {
      ...close,
      id: "01939a00-0000-7000-8000-00000000c012",
      month: "2026-12",
      reopenedAt: null,
    });
    expect(row(s)?.corrected?.amount).toBe(1499);
    expect(row(s)?.once).toBeNull();
  });
});

describe("a name already in the plan", () => {
  it("is found from four letters, at its start, accents and case aside", () => {
    const view = subs(newStore());
    const names = (typed: string) =>
      matchingBills(view, typed).map((b) => b.name);
    expect(names("Loy")).toEqual([]);
    expect(names("rance auto")).toEqual([]);
    expect(names("loye")).toEqual(["Loyer"]);
    expect(names(" ELECTRI")).toEqual(["Électricité"]);
  });
});

describe("the row a link opens", () => {
  it("is named by Accueil's renewal slip", () => {
    const item = { id: ids.lines.netflix, name: "Netflix", detail: "" };
    const { front } = slipsView({
      kind: "current",
      month: "2026-12" as MonthKey,
      monthOver: false,
      today,
      forecast: 50785,
      restart: false,
      due: [],
      lines: [],
      monthToClose: null,
      checkIn: null,
      transfers: [],
      sync: null,
      tipsSeen: [],
      mouse: false,
      later: [],
      renewals: [item],
    });
    expect(front?.action).toEqual({ kind: "renewal", lineId: item.id });
  });
  it("is the subscription's own, stopped ones too, none for another line", () => {
    const s = newStore();
    expect(subscriptionRowKey(subs(s), ids.lines.netflix)).toBe(
      ids.lines.netflix,
    );
    expect(subscriptionRowKey(subs(s), ids.lines.loyer)).toBeNull();
    s.ok({ type: "line.archive", id: ids.lines.netflix });
    expect(subscriptionRowKey(subs(s), ids.lines.netflix)).toBe(
      ids.lines.netflix,
    );
  });
});
