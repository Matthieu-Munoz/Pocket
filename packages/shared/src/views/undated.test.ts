// _Sans date fixe_ on every screen (sans-date round).
import { beforeEach, describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { whatSuggestions } from "../engine/what";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { lineProgressView } from "../ui/home";
import { slipsView } from "../ui/objects";
import { activityBundle } from "./activity";
import { planAheadStart } from "./add-choices";
import { homeBundle } from "./home";
import { homeObjects } from "./home-objects";
import { lineHeaderBundle } from "./line-header";
import { monthInputFor } from "./month-input";
import { outlook } from "./outlook";
import { planHistory } from "./plan-board";
import { monthActions } from "./plan-line-menu";
import { TestStore, txRow } from "./testing";

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const LATE = "2027-01-03" as IsoDate;
const plain = (t: string | null | undefined) =>
  t?.replace(/[\u00a0\u202f]/g, " ") ?? null;

let s: TestStore;
beforeEach(() => {
  s = new TestStore(W, TODAY);
});
const create = (over: Partial<Line> = {}): Line =>
  s.ok({
    type: "line.create",
    body: {
      groupId: X.groups.courses,
      name: "Barbier",
      kind: "spending",
      amount: 2500,
      frequency: "once",
      anchorMonth: DEC,
      startMonth: DEC,
      undated: true,
      ...over,
    } as never,
  });
const pay = (lineId: Id, amount = 2200) =>
  s.put(
    "transaction",
    txRow({
      id: "0193a5b2-7c00-7000-8000-00000000cc01" as Id,
      accountId: X.accounts.compteCourant,
      lineId,
      amount,
      date: TODAY,
    }),
  );
const home = (today: IsoDate, month?: MonthKey) => {
  const bundle = homeBundle(s.state, { today, month });
  if (bundle.kind !== "month") throw new Error("setup");
  return homeObjects(s.state, bundle, 0);
};
const barOf = (id: Id, today = TODAY, month?: MonthKey) => {
  const bar = home(today, month).lines.bars.find((b) => b.id === id);
  if (!bar) throw new Error("no bar");
  return {
    level: bar.level,
    end: bar.end,
    spoken: plain(bar.spoken),
    said: plain(bar.panel.sentence.map((p) => p.text).join("")),
    actions: bar.panel.actions.map((a) => a.label.replace("\u2019", "'")),
    usual: bar.panel.history?.usual ?? null,
  };
};
const slips = (today: IsoDate) =>
  slipsView({
    ...home(today).slips,
    sync: null,
    tipsSeen: ["figure", "colour", "purchase"],
    mouse: false,
    later: [],
  }).all.filter((x) => x.key === "undated");

describe("Accueil", () => {
  it("full until made, then done: never _il reste 3 €_", () => {
    const { id } = create();
    expect(barOf(id)).toEqual({
      level: 1,
      end: null,
      spoken: "Barbier, pas encore fait, 25 euros prévus",
      said: "Pas encore fait, 25 € prévus",
      actions: ["Noter l'achat", "Déplacer en janvier"],
      usual: null,
    });
    pay(id);
    expect(barOf(id)).toEqual({
      level: 0,
      end: "fait",
      spoken: "Barbier, fait, 22 euros",
      said: "C’est fait, 22 € sur 25 €",
      actions: ["Ajouter", "Opérations"],
      usual: null,
    });
  });

  it("over its plan reads as any line, with _Rattraper_", () => {
    const { id } = create();
    pay(id, 3000);
    expect(barOf(id)).toMatchObject({ end: "dépassé" });
    expect(barOf(id).actions).toContain("Rattraper");
  });

  it("every month: _Pas ce mois-ci_, since January has its own", () => {
    const { id } = create({ frequency: "monthly", anchorMonth: null });
    expect(barOf(id).actions).toEqual(["Noter l'achat", "Pas ce mois-ci"]);
  });

  it("a month ahead says it has no date", () => {
    const { id } = create({ anchorMonth: JAN, startMonth: JAN });
    expect(barOf(id, TODAY, JAN)).toMatchObject({
      said: "25 € prévus, sans date fixe",
      actions: [],
    });
  });

  it("asks about it in the month's last five days, until it is made", () => {
    const { id } = create();
    expect(slips(TODAY)).toEqual([]);
    expect(slips("2026-12-30" as IsoDate)).toEqual([]);
    expect(slips("2026-12-31" as IsoDate)).toHaveLength(1);
    const [slip] = slips(LATE);
    expect(slip).toMatchObject({ title: "Barbier", button: "Noter" });
    expect(plain(slip?.detail)).toBe("25 € prévus en décembre");
    expect(slip?.more?.choices.map((c) => c.label)).toEqual([
      "Déplacer en janvier",
      "Pas ce mois-ci",
      "Plus tard",
    ]);
    pay(id);
    expect(slips(LATE)).toEqual([]);
  });

  it("the line's own sentence", () => {
    const { id } = create();
    const said = () => {
      const h = lineHeaderBundle(s.state, { today: TODAY, lineId: id });
      if (!h) throw new Error("no header");
      return lineProgressView(h.progress, h.line, {
        kind: h.kind,
        month: h.month,
        home: true,
      }).remaining?.text;
    };
    expect(said()).toBe("Pas encore fait");
    pay(id);
    expect(said()).toBe("C’est fait");
  });
});

describe("the other screens", () => {
  it("À venir lists it in its month, after the dated ones, with no day", () => {
    const { id } = create({ anchorMonth: JAN, startMonth: JAN });
    const view = outlook(s.state, TODAY);
    if (view.kind !== "plan") throw new Error("empty");
    const tickets = view.months.find((m) => m.month === JAN)?.tickets ?? [];
    expect(tickets.at(-1)).toMatchObject({
      description: "Barbier",
      date: null,
      month: JAN,
      amount: 2500,
      reason: "sans date fixe",
      line: { id },
    });
  });

  it("Plan's menu moves it or takes it out, until it is made", () => {
    const line = create();
    const actions = () =>
      monthActions(monthInputFor(s.state, DEC), {
        closed: false,
        current: DEC,
        today: TODAY,
      });
    expect(actions().postpone(line)).toBe(JAN);
    expect(actions().skip(line)).toBe(0);
    pay(line.id);
    expect(actions().postpone(line)).toBeNull();
    expect(actions().skip(line)).toBeNull();
    expect(planHistory(monthInputFor(s.state, DEC), line, TODAY, 2500)).toBe(
      null,
    );
  });

  it("Activité filtered on it says it is done", () => {
    const { id } = create();
    pay(id);
    const bundle = activityBundle(s.state, {
      today: TODAY,
      query: { lineId: id, month: DEC } as never,
    });
    expect(JSON.stringify(bundle)).not.toContain("il reste 3");
  });

  it("Add's _à prévoir…_ takes what was typed to next month", () => {
    expect(
      planAheadStart({
        name: " Barbier ",
        amount: 2500,
        month: DEC,
        groups: W.groups,
        lines: W.lines,
      }),
    ).toMatchObject({
      name: "Barbier",
      amount: 2500,
      kind: "spending",
      undated: true,
      startMonth: JAN,
    });
  });
});

describe("Add's rows", () => {
  it("one not made comes first, one made after every other line", () => {
    const { id } = create();
    const at = () => {
      const rows = whatSuggestions({
        mode: "expense",
        month: DEC,
        today: TODAY,
        ctx: monthInputFor(s.state, DEC),
        query: "",
      }).filter((r) => r.kind === "line");
      return { i: rows.findIndex((r) => r.line.id === id), n: rows.length };
    };
    expect(at().i).toBe(0);
    pay(id);
    const after = at();
    expect(after.i).toBeOneOf([-1, after.n - 1]);
  });
});
