import { describe, expect, it } from "vitest";
import { addDays, type IsoDate } from "../../domain/primitives";
import { exampleWorld } from "../../fixtures/example-world";
import { stateFromWorld } from "../../fixtures/state-from-world";
import { TestStore } from "../../views/testing";
import type { SlipView } from "../objects/slips";
import {
  DISCOVERY_DAYS,
  DISCOVERY_EMPTY,
  DISCOVERY_FROM,
  type DiscoveryFacts,
  type DiscoveryInput,
  type DiscoveryRecord,
  discoveryAway,
  discoveryFacts,
  discoveryOpen,
  discoveryPlanVisit,
  discoveryShown,
  discoverySlip,
  discoveryTour,
  discoveryTried,
  parseDiscovery,
  stackDiscovery,
} from "./discovery";
import { FEATURE_KEYS } from "./feature-keys";
import { FEATURES, triedFeatures } from "./features";

const doneAt = "2027-01-10T09:00:00.000Z";
const day = "2027-01-11" as IsoDate;
const facts: DiscoveryFacts = {
  setupDoneAt: doneAt,
  expense: false,
  monthChanged: false,
  savingsAccount: false,
  pot: false,
  closedMonth: false,
};
const ask = (i: Partial<DiscoveryInput> = {}) =>
  discoverySlip({
    screen: "home",
    record: DISCOVERY_EMPTY,
    facts,
    today: day,
    ...i,
  });
const id = (i: Partial<DiscoveryInput>) => ask(i)?.id ?? null;
const record = (r: Partial<DiscoveryRecord>): DiscoveryRecord => ({
  ...DISCOVERY_EMPTY,
  ...r,
});

describe("when a slip may show", () => {
  it("only in the 30 days after setup, in Paris days", () => {
    expect(discoveryOpen(null, day)).toBe(false);
    const first = "2027-01-10" as IsoDate;
    expect(discoveryOpen(doneAt, first)).toBe(true);
    expect(discoveryOpen(doneAt, addDays(first, DISCOVERY_DAYS - 1))).toBe(
      true,
    );
    expect(discoveryOpen(doneAt, addDays(first, DISCOVERY_DAYS))).toBe(false);
  });

  it("never for a Pocket set up before this release", () => {
    const before = new Date(Date.parse(DISCOVERY_FROM) - 1).toISOString();
    expect(
      id({
        facts: { ...facts, setupDoneAt: before },
        today: before.slice(0, 10) as IsoDate,
      }),
    ).toBeNull();
    const state = stateFromWorld(exampleWorld);
    expect(
      id({ facts: discoveryFacts(state), today: "2026-12-10" as IsoDate }),
    ).toBeNull();
  });

  it("one new a day in the whole app; one already shown stays", () => {
    const seen = discoveryShown(DISCOVERY_EMPTY, "expense", day);
    expect(id({ record: seen })).toBe("discovery:expense");
    expect(id({ record: seen, screen: "upcoming" })).toBeNull();
    const tomorrow = addDays(day, 1);
    expect(id({ record: seen, screen: "upcoming", today: tomorrow })).toBe(
      "discovery:project",
    );
    expect(id({ record: seen, today: tomorrow })).toBe("discovery:expense");
  });

  it("no new one where there is something to do; a shown one stays", () => {
    expect(id({ busy: true })).toBeNull();
    const seen = discoveryShown(DISCOVERY_EMPTY, "expense", day);
    expect(id({ busy: true, record: seen })).toBe("discovery:expense");
  });
});

describe("each screen's slip", () => {
  it("Accueil: until the first expense", () => {
    expect(id({})).toBe("discovery:expense");
    expect(id({ facts: { ...facts, expense: true } })).toBeNull();
  });

  it("Activité: two colours, until one is touched", () => {
    expect(id({ screen: "activity", colours: 1 })).toBeNull();
    expect(id({ screen: "activity", colours: 2 })).toBe("discovery:colour");
    expect(
      id({
        screen: "activity",
        colours: 2,
        record: record({ tried: ["colour"] }),
      }),
    ).toBeNull();
  });

  it("Plan: the second visit, until one month's amount changes", () => {
    const once = discoveryPlanVisit(DISCOVERY_EMPTY);
    expect(id({ screen: "plan", record: once })).toBeNull();
    const twice = discoveryPlanVisit(once);
    expect(id({ screen: "plan", record: twice })).toBe("discovery:month");
    expect(discoveryPlanVisit(twice)).toBe(twice);
    expect(
      id({
        screen: "plan",
        record: twice,
        facts: { ...facts, monthChanged: true },
      }),
    ).toBeNull();
  });

  it("Plan: putting the amount back doesn't bring the slip back", () => {
    const r = record({ plan: 2, tried: ["month"] });
    expect(id({ screen: "plan", record: r })).toBeNull();
  });

  it("Comptes: the pot first, then the line", () => {
    const savings = { ...facts, savingsAccount: true };
    expect(id({ screen: "accounts" })).toBe("discovery:day");
    expect(id({ screen: "accounts", facts: savings })).toBe("discovery:pot");
    expect(id({ screen: "accounts", facts: { ...savings, pot: true } })).toBe(
      "discovery:day",
    );
    expect(
      id({
        screen: "accounts",
        facts: savings,
        record: record({ away: ["pot"] }),
      }),
    ).toBe("discovery:day");
    expect(
      id({ screen: "accounts", record: record({ tried: ["day"] }) }),
    ).toBeNull();
  });

  it("Comptes: the line already shown stays while the pot's slip must wait", () => {
    const today = addDays(day, 1);
    const savings = { ...facts, savingsAccount: true };
    const shown = { day, expense: today };
    const i = { screen: "accounts", facts: savings, today } as const;
    expect(id({ ...i, record: record({ shown }) })).toBe("discovery:day");
    expect(id({ ...i, busy: true, record: record({ shown: { day } }) })).toBe(
      "discovery:day",
    );
    expect(id({ ...i, record: record({ shown: { day } }) })).toBe(
      "discovery:pot",
    );
    // Neither was shown: a new one never jumps the one above it.
    expect(
      id({ ...i, record: record({ shown: { expense: today } }) }),
    ).toBeNull();
  });

  it("Rapports: opening the page isn't reading a month", () => {
    const r = record({ tried: ["reports"] });
    expect(
      id({
        screen: "reports",
        facts: { ...facts, closedMonth: true },
        record: r,
      }),
    ).toBe("discovery:compare");
  });

  it("the line: the finger, or the mouse", () => {
    expect(ask({ screen: "accounts" })?.detail).toContain("doigt");
    expect(ask({ screen: "accounts", mouse: true })?.detail).toContain(
      "souris",
    );
  });

  it("À venir and Rapports", () => {
    expect(id({ screen: "upcoming" })).toBe("discovery:project");
    expect(
      id({ screen: "upcoming", record: record({ tried: ["project"] }) }),
    ).toBeNull();
    expect(id({ screen: "reports" })).toBeNull();
    const closed = { ...facts, closedMonth: true };
    expect(id({ screen: "reports", facts: closed })).toBe("discovery:compare");
    expect(
      id({
        screen: "reports",
        facts: closed,
        record: record({ tried: ["compare"] }),
      }),
    ).toBeNull();
  });

  it("an action's slip has Plus tard, for good; Compris needs none", () => {
    expect(ask()?.more?.choices).toEqual([
      { kind: "later", label: "Plus tard", forGood: true },
    ]);
    expect(ask({ screen: "accounts" })?.more).toBeNull();
    expect(
      id({ record: discoveryAway(DISCOVERY_EMPTY, "expense") }),
    ).toBeNull();
  });
});

describe("behind what needs doing", () => {
  const other = (n: number): SlipView => ({
    id: `due:${n}`,
    key: "due",
    title: "Loyer",
    detail: "",
    button: "Valider",
    spoken: "",
    more: null,
  });
  it("goes last, and isn't shown inside the count", () => {
    const slip = ask();
    expect(stackDiscovery([], slip)).toMatchObject({
      named: true,
      stack: { front: slip },
    });
    const two = stackDiscovery([other(1), other(2)], slip);
    expect(two.named).toBe(true);
    expect(two.stack.behind.at(-1)).toBe(slip);
    const three = stackDiscovery([other(1), other(2), other(3)], slip);
    expect(three).toMatchObject({ named: false, stack: { rest: 2 } });
    expect(stackDiscovery([other(1)], null).named).toBe(false);
  });
});

describe("the device's record", () => {
  it("reads back what it wrote, and nothing else", () => {
    const r = discoveryTour(
      discoveryTried(
        discoveryAway(discoveryShown(DISCOVERY_EMPTY, "day", day), "day"),
        "colour",
        "test",
      ),
    );
    expect(parseDiscovery(JSON.stringify(r))).toEqual(r);
    for (const bad of [null, "", "{", "null", "3", "[]", '{"shown":3}'])
      expect(parseDiscovery(bad)).toEqual(DISCOVERY_EMPTY);
    expect(
      parseDiscovery(
        '{"tour":1,"shown":{"day":"x","z":"2027-01-01"},"away":["z"],"tried":["z","day"],"plan":-2}',
      ),
    ).toEqual(record({ tried: ["day"] }));
  });

  it("is the same object when nothing changed", () => {
    const r = discoveryTried(DISCOVERY_EMPTY, "day");
    expect(discoveryTried(r, "day")).toBe(r);
    const s = discoveryShown(r, "day", day);
    expect(discoveryShown(s, "day", addDays(day, 1))).toBe(s);
  });
});

describe("what the budget says", () => {
  const at = (month: string, amount: number, updatedAt: string, more = {}) => {
    const s = new TestStore(exampleWorld);
    const settings = s.all("settings")[0];
    const line = s.all("line")[0];
    for (const o of s.all("lineOverride"))
      s.apply([{ kind: "lineOverride", id: o.id, data: null }]);
    s.put("settings", { ...settings, setupDoneAt: doneAt });
    s.put("lineOverride", {
      id: s.ctx.newId(),
      lineId: line?.id,
      month,
      amount,
      createdAt: updatedAt,
      updatedAt,
      ...more,
    });
    return discoveryFacts(s.state).monthChanged;
  };
  const later = "2027-01-12T10:00:00.000Z";
  it("a month's amount changed: not a skip, not a split, not setup's own", () => {
    expect(at("2027-01", 4_000, later)).toBe(true);
    expect(at("2027-01", 0, later)).toBe(false);
    // A change for good from February keeps January as it was.
    expect(at("2027-01", 4_000, "2027-02-08T10:00:00.000Z")).toBe(false);
    expect(at("2027-03", 4_000, "2027-02-08T10:00:00.000Z")).toBe(true);
    expect(at("2027-01", 4_000, doneAt)).toBe(false);
    expect(at("2027-01", 4_000, later, { instalmentIndex: 1 })).toBe(false);
    expect(
      at("2027-01", 4_000, later, {
        instalmentIndex: 1,
        instalmentEdited: true,
      }),
    ).toBe(true);
  });

  it("a reopened month isn't closed", () => {
    const s = new TestStore(exampleWorld);
    expect(discoveryFacts(s.state).closedMonth).toBe(true);
    for (const c of s.all("monthClose"))
      s.put("monthClose", { ...c, reopenedAt: later });
    expect(discoveryFacts(s.state).closedMonth).toBe(false);
  });
});

describe("Découvrir Pocket", () => {
  it("lists every feature once", () => {
    expect(FEATURES.flatMap((g) => g.features.map((f) => f.key))).toEqual([
      ...FEATURE_KEYS,
    ]);
  });

  it("what the budget holds is tried, with the device's own", () => {
    const tried = triedFeatures(
      stateFromWorld(exampleWorld),
      record({ tried: ["colour", "test"] }),
    );
    for (const key of ["lines", "expense", "close", "test"] as const)
      expect(tried.has(key)).toBe(true);
    expect(tried.has("words")).toBe(false);
    expect(tried.has("colour" as never)).toBe(false);
  });
});
