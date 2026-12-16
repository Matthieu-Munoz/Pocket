// homeBundle on the example world: load-home.ts's reads (the server's JSON
// in fixtures/services.json, 10 December 2026), and the hero it feeds.
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { heroView } from "../ui/home";
import fixture from "./fixtures/services.json";
import { homeBundle } from "./home";
import { HERO_MOVE } from "./months";
import { TestStore, txRow } from "./testing";

const today = fixture.today as IsoDate;
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));
const NB = "\u00a0";

describe("homeBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-home.ts's reads on the seeded database", () => {
    const b = homeBundle(stateFromWorld(W), { today });
    if (b.kind !== "month") throw new Error("setup");
    expect(json(b.summary)).toEqual(fixture.summaries["2026-12"]);
    expect(b.summary.figures.leftToSpend).toBe(78565);
    expect(json(b.months)).toEqual(fixture.months.months);
    expect(json(b.lines)).toEqual([
      ...fixture.lines.lines,
      ...fixture.archivedLines.lines,
    ]);
    expect(json(b.groups)).toEqual([
      ...fixture.groups,
      ...fixture.archivedGroups,
    ]);
    expect(json(b.accounts)).toEqual(fixture.accounts);
    expect(json(b.pots)).toEqual([...fixture.pots, ...fixture.archivedPots]);
    expect(json(b.pendingTransfers)).toEqual(
      fixture.pendingTransfers.transfers,
    );
    expect(b).toMatchObject({
      current: "2026-12",
      monthKind: "current",
      monthToClose: null,
      defaultAccountId: X.accounts.compteCourant,
      moves: {},
    });
    // Another month: novembre, closed.
    const nov = homeBundle(stateFromWorld(W), {
      today,
      month: "2026-11" as MonthKey,
    });
    expect(nov).toMatchObject({
      monthKind: "closed",
      info: { month: "2026-11" },
    });
    if (nov.kind === "month")
      expect(json(nov.summary)).toEqual(fixture.summaries["2026-11"]);
  });

  it("before setup is done: setup's step", () => {
    const s = new TestStore(null, today);
    expect(homeBundle(s.state, { today })).toEqual({
      kind: "setup",
      step: "start-day",
    });
  });

  it("the hero's contributor: 114,35 € de plus que le plan, dont 942,50 € hors plan (a 900 € hors plan expense)", () => {
    const s = new TestStore(W, today);
    s.put(
      "transaction",
      txRow({
        id: "0193a5b2-7c00-7000-8000-0000000e0001" as Id,
        accountId: X.accounts.compteCourant,
        amount: 90000,
        date: today,
      }),
    );
    const b = homeBundle(s.state, { today });
    if (b.kind !== "month") throw new Error("setup");
    expect(b.summary.figures.leftToSpend).toBe(-11435);
    const v = heroView({
      ...b.summary,
      kind: b.monthKind,
      pots: b.potNames,
      lineNames: b.lines.map((l) => ({ id: l.id, name: l.name })),
    });
    expect(v.sentence).toBe(
      `114,35${NB}€ de plus que le plan ce mois-ci, dont 942,50${NB}€ hors plan.`,
    );
    // The short month offers a move covering what is missing:
    // 507,85 − 900 = −392,15.
    expect(b.moves[HERO_MOVE]).toMatchObject({
      target: null,
      over: 39215,
      sources: { preselected: X.lines.cadeaux },
    });
  });

  it("a month that has money but not enough for its plan is short too", () => {
    const s = new TestStore(W, today);
    s.put(
      "transaction",
      txRow({
        id: "0193a5b2-7c00-7000-8000-0000000e0001" as Id,
        accountId: X.accounts.compteCourant,
        amount: 56000,
        date: today,
      }),
    );
    const b = homeBundle(s.state, { today });
    if (b.kind !== "month") throw new Error("setup");
    expect(b.summary.figures).toMatchObject({
      leftToSpend: 22565,
      forecast: -5215,
    });
    expect(b.moves[HERO_MOVE]).toMatchObject({ target: null, over: 5215 });
    expect(b.pace).toBeNull();
    expect(b.breakdown?.total.label).toBe("Il manque");
  });

  it("gives Home its pace and its calculation: both now, the pace alone ahead, nothing behind", () => {
    const at = (month: string) => {
      const b = homeBundle(stateFromWorld(W), {
        today,
        month: month as MonthKey,
      });
      if (b.kind !== "month") throw new Error("setup");
      return b;
    };
    const dec = at("2026-12");
    expect(dec.pace?.day).toBe(`19,53${NB}€`);
    expect(dec.pace?.week).toBe(`78,13${NB}€`);
    expect(dec.breakdown?.total.amount).toBe(50785);
    const jan = at("2027-01");
    // 582,35 ÷ 31
    expect(jan.pace).toMatchObject({ day: `18,78${NB}€`, week: null });
    expect(jan.breakdown).toBeNull();
    expect(at("2026-11")).toMatchObject({ pace: null, breakdown: null });
  });

  it("a month ahead's pace divides the figure it shows, whatever already counts there", () => {
    const eve = "2026-12-31" as IsoDate;
    const ahead = (row: Parameters<typeof txRow>[0]) => {
      const s = new TestStore(W, eve);
      s.put("transaction", txRow(row));
      const b = homeBundle(s.state, {
        today: eve,
        month: "2027-01" as MonthKey,
      });
      if (b.kind !== "month") throw new Error("setup");
      const v = heroView({
        ...b.summary,
        kind: b.monthKind,
        pots: b.potNames,
        lineNames: b.lines.map((l) => ({ id: l.id, name: l.name })),
      });
      return { figure: v.amount, live: b.summary.figures.forecast, ...b.pace };
    };
    const row = {
      id: "0193a5b2-7c00-7000-8000-0000000e0002" as Id,
      accountId: X.accounts.compteCourant,
      date: eve,
      countsFor: "2027-01" as MonthKey,
    };
    // January's salary, in early: 2 550 € for 2 400 € planned. Still 582,35 ÷ 31.
    expect(
      ahead({
        ...row,
        amount: 255000,
        type: "income",
        lineId: X.lines.salaire,
      }),
    ).toMatchObject({
      figure: 58235,
      live: 73235,
      day: `18,78${NB}€`,
      week: null,
    });
    // 50 € hors plan, counted for January.
    expect(ahead({ ...row, amount: 5000 })).toMatchObject({
      figure: 58235,
      live: 53235,
      day: `18,78${NB}€`,
    });
  });
});
