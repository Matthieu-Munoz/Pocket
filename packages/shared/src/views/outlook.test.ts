import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import {
  exampleIds as ids,
  exampleWorld as world,
} from "../fixtures/example-world";
import { NARROW_NBSP, NBSP } from "../format/money";
import {
  currentPlan,
  endOfMonthParts,
  endOfMonthText,
  lookout,
  outlook,
  projectAccount,
  projectionText,
  projectLimit,
  projectOptions,
} from "./outlook";
import { reminderDay, renewalSlips, renewals, trial } from "./renewals";
import { logAutomaticForTest, TestStore } from "./testing";

const today = "2026-12-10" as IsoDate;
const newStore = () => {
  const store = new TestStore(world, today);
  logAutomaticForTest(store, today);
  return store;
};
function read(s: TestStore) {
  const view = outlook(s.state, today);
  if (view.kind !== "plan") throw Error("empty");
  return view;
}
function subs(s: TestStore, day = today) {
  const view = renewals(s.state, day);
  if (!view) throw Error("empty");
  return view;
}
describe("the year ahead", () => {
  it("requires a fresh choice if a project's savings account disappears", () => {
    const { accounts } = read(newStore());
    const chosen = accounts[0];
    if (!chosen) throw Error("missing savings account");
    const replacement = { ...chosen, id: ids.accounts.compteCourant };
    expect(projectAccount(accounts, chosen.id)).toBe(chosen.id);
    expect(projectAccount([replacement], chosen.id)).toBeUndefined();
    expect(projectAccount([], chosen.id)).toBeUndefined();
    expect(projectAccount([replacement], undefined)).toBeUndefined();
    expect(projectAccount([replacement], replacement.id)).toBe(replacement.id);
  });

  it("uses cumulative margins alone without pots and does not hide a deficit", () => {
    const v = read(newStore());
    const without = { ...v, hasPots: false };
    expect(lookout(without, 0).amount).toBe(0);
    expect(lookout(without, 2).amount).toBe(58235 + 59735);
    expect(lookout(without, null).columns.every((c) => !c.value)).toBe(true);
    const first = without.columns[1];
    if (!first) throw Error();
    first.cumulative = -10;
    expect(lookout(without, 1).amount).toBe(-10);
    expect(lookout(without, 1).columns[1]?.yellow).toBe(0);
    expect(projectOptions(v.months, 10000000)).toEqual([]);
    const limit = projectLimit(v.months);
    expect(limit).toBe(55236 * 12);
    expect(projectOptions(v.months, limit)).toHaveLength(1);
    expect(projectOptions(v.months, limit + 1)).toHaveLength(0);
  });
  it("ties savings and the actual purchase to the preview without adding available margins to the pots", () => {
    const s = newStore(),
      v = read(s);
    expect(v.timeline.months).toHaveLength(18);
    expect(v.months.map((m) => m.margin).slice(0, 3)).toEqual([
      58235, 59735, 55236,
    ]);
    expect(v.columns[12]?.cumulative).toBe(
      v.months.reduce((a, m) => a + m.margin, 0),
    );
    const [o] = projectOptions(v.months, 120000);
    expect(o).toMatchObject({
      monthly: 40000,
      minimum: 15236,
      month: "2027-03",
    });
    if (!o || !v.accounts[0]) throw Error();
    s.ok({
      type: "future.save",
      action: {
        kind: "project",
        accountId: v.accounts[0].id,
        name: "Canapé",
        amount: 120000,
        month: o.month,
      },
    });
    const after = read(s);
    expect(after.months[2]?.margin).toBe(15236);
    expect(after.months[2]?.aside).toBe(v.months[2]?.aside);
    expect(after.months[3]?.margin).toBe(v.months[3]?.margin);
    expect(
      after.months[2]?.tickets.filter((t) => t.line.name === "Canapé"),
    ).toHaveLength(1);
  });
  it("rechecks a spread, preserving the original bill and rounding up to the cent", () => {
    const s = newStore();
    const bill = s.ok<"line.create">({
      type: "line.create",
      body: {
        name: "Taxe",
        kind: "bill",
        groupId: ids.groups.sorties,
        amount: 64000,
        frequency: "yearly",
        startMonth: "2027-03",
        anchorMonth: "2027-03",
        dueDay: 15,
      },
    });
    const { spread, accounts } = read(s);
    expect(spread?.option.monthly).toBe(21334);
    if (!spread || !accounts[0]) throw Error();
    const action = {
      kind: "project" as const,
      accountId: accounts[0].id,
      name: "Taxe",
      billId: bill.id,
      amount: 64000,
      month: spread.option.month,
    };
    s.ok({ type: "future.save", action });
    expect(s.state.get("line", bill.id)?.paidFromPotId).toBeTruthy();
    expect(
      read(s)
        .months.slice(0, 3)
        .map((m) => m.margin),
    ).toEqual(spread.option.margins.map((m) => m.margin));
    expect(s.run({ type: "future.save", action })).toHaveProperty("error");
  });
});
describe("a line's own icon (D14.6)", () => {
  it("Ligne par ligne, the month's tickets and Abonnements show it, the group's otherwise", () => {
    const s = newStore();
    const own = (id: string, icon: string) => {
      const line = s.all("line").find((l) => l.id === id);
      if (!line) throw Error(id);
      s.put("line", { ...line, icon });
    };
    const before = read(s).timeline.rows.find(
      (r) => r.id === ids.lines.sorties,
    );
    expect(before?.icon).toBe(
      world.groups.find(
        (g) =>
          g.id === world.lines.find((l) => l.id === ids.lines.sorties)?.groupId,
      )?.icon,
    );
    own(ids.lines.sorties, "movie");
    own(ids.lines.netflix, "music_note");
    const v = read(s);
    expect(v.timeline.rows.find((r) => r.id === ids.lines.sorties)?.icon).toBe(
      "movie",
    );
    const tickets = v.months.flatMap((m) => m.tickets);
    const anyTicket = tickets[0];
    if (!anyTicket) throw Error("no ticket");
    own(anyTicket.line.id, "flight");
    const again = read(s)
      .months.flatMap((m) => m.tickets)
      .find((t) => t.line.id === anyTicket.line.id);
    expect(again?.icon).toBe("flight");
    expect(
      subs(s).rows.find((r) => r.line.id === ids.lines.netflix)?.icon,
    ).toBe("music_note");
  });
});

describe("the end-of-month sentence (AP-12, avenir index.html:419)", () => {
  type Month = Parameters<typeof endOfMonthText>[0];
  const month = (aside: number, debt: number, loans = debt > 0 ? 1 : 0) =>
    ({
      aside,
      debt,
      loans: Array.from({ length: loans }, () => ({ remaining: debt })),
    }) as unknown as Month;

  it("says both parts with a colon and a verb-less list, as the lock does", () => {
    expect(endOfMonthText(month(683336, 344700))).toBe(
      `À la fin du mois${NBSP}: 6${NARROW_NBSP}833,36${NBSP}€ de côté, 3${NARROW_NBSP}447${NBSP}€ à rembourser.`,
    );
    expect(endOfMonthParts(month(683336, 344700))).toEqual([
      { text: `À la fin du mois${NBSP}: ` },
      { text: `6${NARROW_NBSP}833,36${NBSP}€`, strong: true },
      { text: " de côté, " },
      { text: `3${NARROW_NBSP}447${NBSP}€`, strong: true },
      { text: " à rembourser." },
    ]);
  });

  it("leaves a zero part out", () => {
    expect(endOfMonthText(month(0, 344700))).toBe(
      `À la fin du mois${NBSP}: 3${NARROW_NBSP}447${NBSP}€ à rembourser.`,
    );
    expect(endOfMonthText(month(12000, 0))).toBe(
      `À la fin du mois${NBSP}: 120${NBSP}€ de côté.`,
    );
  });

  it("says a loan just paid off, and nothing at all when neither part has a value", () => {
    expect(endOfMonthText(month(12000, 0, 1))).toBe(
      `À la fin du mois${NBSP}: 120${NBSP}€ de côté, plus rien à rembourser.`,
    );
    expect(endOfMonthText(month(0, 0, 1))).toBeNull();
    expect(endOfMonthParts(month(0, 0))).toBeNull();
  });
});

describe("projectionText (AP-12)", () => {
  it("names the pot or the loan with a colon and what it means", () => {
    const v = read(newStore());
    const m = v.months.find((x) => x.pots.length > 0 || x.loans.length > 0);
    if (!m) throw Error("no pot or loan in the example world");
    for (const focus of v.projections) {
      const text = projectionText(m, focus);
      if (text === null) continue;
      expect(text).not.toContain("·");
      expect(text.startsWith(`${focus.name}${NBSP}: `)).toBe(true);
      expect(text).toMatch(
        focus.hash.startsWith("#loan-") ? / à rembourser$/ : / de côté$/,
      );
    }
  });
});

describe("subscription trial", () => {
  it("names a single long subscription and counts a long pair", () => {
    const s = newStore();
    const name = "Médiathèque de la communauté de communes";
    const line = s.all("line").find((l) => l.id === ids.lines.netflix);
    if (!line) throw Error();
    s.put("line", { ...line, name });
    const v = subs(s);
    expect(trial(v, [line.id], false, null).label).toBe(
      `Par mois, sans ${name}`,
    );
    const pair = [line.id, ids.lines.telephone];
    expect(trial(v, pair, false, null).label).toBe("Par mois, sans ces 2");
  });
  it("explains ordinary, yearly and fully removed debits as the month changes", () => {
    const v = subs(newStore());
    expect(trial(v, [], false, 0).note).toBe("2 paiements");
    expect(trial(v, [], false, 3).note).toContain("Stockage en ligne");
    expect(trial(v, [ids.lines.netflix], false, 3).note).toContain("13,49");
    expect(
      trial(
        v,
        v.rows.map((r) => r.line.id),
        false,
        0,
      ).amount,
    ).toBe(0);
  });
  it("uses the chosen current account instead of whichever account is listed first", () => {
    const s = newStore();
    const settings = s.all("settings")[0];
    const account = s.all("account").find((a) => a.kind === "current");
    if (!settings || !account) throw Error();
    const id = s.ctx.newId();
    s.put("account", { ...account, id, name: "Second", sortOrder: 900 });
    s.put("settings", { ...settings, defaultAccountId: id });
    s.ok({
      type: "future.save",
      action: {
        kind: "new",
        name: "Journal",
        day: 14,
        annualMonth: null,
        amount: 300,
      },
    });
    expect(
      subs(s).rows.find((r) => r.line.name === "Journal")?.line
        .defaultAccountId,
    ).toBe(id);
  });
  it("refuses a stale group stop when a payment moved, without stopping any other line", () => {
    const s = newStore();
    const action = trial(
      subs(s),
      subs(s).rows.map((r) => r.line.id),
      true,
      null,
    ).stop;
    s.ok({
      type: "lineOverride.put",
      lineId: ids.lines.netflix,
      month: "2026-12",
      body: { amount: 0 },
    });
    expect(s.run({ type: "future.save", action })).toHaveProperty("error");
    expect(subs(s).rows.some((r) => r.final)).toBe(false);
  });
  it("prevents a stale price sheet overriding a price just changed elsewhere", () => {
    const s = newStore(),
      id = ids.lines.netflix;
    s.ok({
      type: "future.save",
      action: { kind: "price", id, from: 1349, amount: 1500 },
    });
    expect(
      s.run({
        type: "future.save",
        action: { kind: "price", id, from: 1349, amount: 1800 },
      }),
    ).toHaveProperty("error");
    expect(s.get("line", id)?.amount).toBe(1500);
  });
  it("does not offer one-off purchases as recurring subscriptions", () => {
    const s = newStore();
    const bill = s.ok<"line.create">({
      type: "line.create",
      body: {
        name: "Canapé",
        kind: "bill",
        groupId: ids.groups.sorties,
        amount: 30000,
        frequency: "once",
        startMonth: "2027-01",
        anchorMonth: "2027-01",
        dueDay: 15,
      },
    });
    expect(subs(s).bills.map((b) => b.id)).not.toContain(bill.id);
  });
  it("uses the budget end, usual annual total and individual debit dates", () => {
    const s = newStore(),
      v = subs(s);
    expect(v.end).toBe("2027-01-04");
    expect(trial(v, [], false, null)).toMatchObject({
      amount: 3198,
      due: 2948,
    });
    const test = trial(v, [ids.lines.netflix], false, null);
    expect(test).toMatchObject({ amount: 1849, due: 1599 });
    expect(test.columns[0]?.yellow).toBe(1349);
    expect(trial(v, [ids.lines.netflix], true, null).columns[0]?.yellow).toBe(
      0,
    );
    expect(trial(v, [], false, 3).amount).toBe(5947);
    expect(subs(s)).toEqual(v);
  });
  it("skips paid occurrences, stops after the actual next debit, and can restart", () => {
    const s = newStore(),
      id = ids.lines.netflix;
    s.ok({
      type: "lineOverride.put",
      lineId: id,
      month: "2026-12",
      body: { amount: 0 },
    });
    s.ok({
      type: "future.save",
      action: trial(subs(s), [id], true, null).stop,
    });
    expect(s.state.get("line", id)?.endMonth).toBe("2027-01");
    s.ok({ type: "future.save", action: { kind: "resume", id } });
    expect(s.state.get("line", id)?.endMonth).toBeNull();
    const day = "2027-01-16" as IsoDate;
    logAutomaticForTest(s, day);
    expect(trial(subs(s, day), [id], false, null).columns[0]?.yellow).toBe(0);
  });
  it("keeps a yearly reminder with its line and clamps calendar months", () => {
    const s = newStore();
    s.ok({
      type: "future.save",
      action: { kind: "remind", id: ids.lines.stockageEnLigne, value: "week" },
    });
    const day = "2027-03-13" as IsoDate;
    const input = currentPlan(s.state, day);
    if (!input) throw Error();
    expect(renewalSlips(input, day)).toHaveLength(1);
    expect(renewalSlips(input, today)).toHaveLength(0);
    expect(reminderDay("2027-03-31" as IsoDate, "month")).toBe("2027-02-28");
  });
});

describe("subscription changes and undo", () => {
  it("keeps a corrected debit when accepting its price and when undoing", () => {
    const s = newStore(),
      id = ids.lines.netflix;
    const day = "2026-12-16" as IsoDate;
    logAutomaticForTest(s.at(day), day);
    const payment = s
      .all("transaction")
      .find((t) => t.lineId === id && t.date === "2026-12-15");
    if (!payment) throw Error();
    s.put("transaction", { ...payment, amount: 1499 });
    const row = () => subs(s, day).rows.find((r) => r.line.id === id);
    expect(row()?.corrected?.amount).toBe(1499);
    const { undo } = s.ok<"future.save">({
      type: "future.save",
      action: { kind: "price", id, from: 1349, amount: 1499 },
    });
    expect(row()).toMatchObject({
      corrected: null,
      previous: 1349,
      next: { amount: 1499 },
    });
    expect(row()?.columns[0]).toMatchObject({ real: 1499, unpaid: 0 });
    if (!undo) throw Error();
    s.ok({ type: "future.save", action: undo });
    expect(row()?.corrected?.amount).toBe(1499);
    expect(row()?.next?.amount).toBe(1349);
  });
  it("starts a yearly charge on its calendar date even across the budget boundary", () => {
    const s = newStore();
    s.ok({
      type: "future.save",
      action: {
        kind: "new",
        name: "Cinéma",
        amount: 7000,
        day: 3,
        annualMonth: 1,
      },
    });
    const row = subs(s).rows.find((r) => r.line.name === "Cinéma");
    expect(row?.next).toMatchObject({ date: "2027-01-03", month: "2026-12" });
    expect(row?.columns[0]?.unpaid).toBe(7000);
    expect(row?.annual).toBe(7000);
  });
  it("keeps the first debit of each line when deferring a group stop", () => {
    const s = newStore();
    const v = subs(s);
    const tried = v.rows.map((r) => r.line.id);
    const preview = trial(v, tried, true, null);
    expect(preview.columns[0]).toMatchObject({ value: 2948, yellow: 0 });
    expect(preview.columns[3]?.value).toBe(2999);
    s.ok({
      type: "future.save",
      action: preview.stop,
    });
    const saved = subs(s);
    expect(saved.rows.every((r) => r.final)).toBe(true);
    expect(trial(saved, [], false, null).columns.map((c) => c.value)).toEqual(
      preview.columns.map((c) => c.value),
    );
  });
  it("restores a skipped payment and the exact exception with one undo", () => {
    const s = newStore(),
      id = ids.lines.netflix;
    s.ok({
      type: "lineOverride.put",
      lineId: id,
      month: "2026-12",
      body: { amount: 789 },
    });
    const { undo } = s.ok<"future.save">({
      type: "future.save",
      action: trial(subs(s), [id], false, null).stop,
    });
    expect(subs(s).stopped.map((r) => r.line.id)).toContain(id);
    if (!undo) throw Error();
    s.ok({ type: "future.save", action: undo });
    expect(subs(s).rows.find((r) => r.line.id === id)?.next?.amount).toBe(789);
    expect(s.run({ type: "future.save", action: undo })).toHaveProperty(
      "error",
    );
  });
  it("keeps skipped months out of the automatic logger when restarting later", () => {
    const s = newStore(),
      id = ids.lines.netflix;
    s.ok({
      type: "future.save",
      action: trial(subs(s), [id], false, null).stop,
    });
    const later = "2027-02-20" as IsoDate;
    s.at(later).ok({ type: "future.save", action: { kind: "resume", id } });
    logAutomaticForTest(s, later);
    expect(subs(s, later).rows.find((r) => r.line.id === id)?.next?.date).toBe(
      "2027-03-15",
    );
    expect(
      s.all("transaction").filter((t) => t.lineId === id && t.date >= today),
    ).toHaveLength(0);
  });
  it("invalidates the undo receipt after another change", () => {
    const s = newStore(),
      id = ids.lines.netflix;
    const { undo } = s.ok<"future.save">({
      type: "future.save",
      action: { kind: "price", id, from: 1349, amount: 1500 },
    });
    if (!undo) throw Error();
    s.ok({
      type: "future.save",
      action: { kind: "price", id, from: 1500, amount: 1800 },
    });
    expect(s.run({ type: "future.save", action: undo })).toHaveProperty(
      "error",
    );
    expect(s.get("line", id)).toMatchObject({
      amount: 1800,
      previousPrice: 1500,
    });
  });
  it("undoes a new project as one unit, including its lines and group", () => {
    const s = newStore(),
      v = read(s);
    const account = v.accounts[0];
    if (!account) throw Error();
    const { undo } = s.ok<"future.save">({
      type: "future.save",
      action: {
        kind: "project",
        accountId: account.id,
        name: "Canapé",
        amount: 120000,
        month: "2027-03",
      },
    });
    if (!undo) throw Error();
    s.ok({ type: "future.save", action: undo });
    const restored = read(s);
    expect(restored.timeline).toEqual(v.timeline);
    expect(restored.months.map((m) => [m.aside, m.margin])).toEqual(
      v.months.map((m) => [m.aside, m.margin]),
    );
    expect(s.all("pot").some((p) => p.name === "Canapé")).toBe(false);
    expect(s.all("group").some((g) => g.name === "Projets")).toBe(false);
  });
});
