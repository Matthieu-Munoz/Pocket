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
    expect(b.moves[HERO_MOVE]).toMatchObject({ target: null, over: 39215 });
  });
});
