// The bundles of a first month started from today's balances (owner round 4,
// Task E3): the restart offered, then the figures every screen reads, equal.
import { describe, expect, it } from "vitest";
import { beginPreview } from "../commands/first-month";
import { addDays } from "../domain/primitives";
import type { MonthStartRule } from "../engine/calendar";
import { openingOf } from "../engine/first-month";
import { DEC, d, startOn } from "../engine/first-month.testkit";
import { planFor, planSummary } from "../engine/schedule";
import { exampleWorld as W } from "../fixtures/example-world";
import { checkInBannerOf } from "./checkin";
import { homeBundle } from "./home";
import { planBundle } from "./plan";
import { reportsBundle } from "./reports";
import { settingsBundle } from "./settings";
import { TestStore } from "./testing";

const TODAY = d("2026-12-15");
/** The example world from décembre on, set up the old way. */
const WORLD = {
  ...W,
  rules: [{ fromMonth: DEC, startDay: 5 }] as MonthStartRule[],
  settings: { ...W.settings, setupDoneAt: "2026-12-07T09:00:00.000Z" },
  closes: [],
  carried: [],
  transactions: [],
  pendingTransfers: [],
};
const home = (s: TestStore) => {
  const b = homeBundle(s.state, { today: TODAY });
  if (b.kind !== "month") throw new Error("setup");
  return b;
};

describe("a first month in the bundles", () => {
  it("offers the restart, then every screen starts from the opening", () => {
    const s = new TestStore(WORLD, TODAY);
    expect(home(s).restart).toBe(true);
    expect(home(s).summary.figures).not.toHaveProperty("opening");
    expect(settingsBundle(s.state, { today: TODAY }).restart).toEqual({
      until: "2027-01-04",
    });
    expect(reportsBundle(s.state, { today: TODAY })?.partial).toBeNull();

    const step = beginPreview(s.state, TODAY, s.ctx.now);
    const { start } = s.ok({
      type: "month.begin",
      body: {
        balances: step.accounts.map((a) => ({
          accountId: a.id,
          balance: 50000,
        })),
        kept: step.lines.filter((l) => l.ticked).map((l) => l.lineId),
        amounts: [],
        early: [],
      },
    });
    const b = home(s);
    expect(b.restart).toBe(false);
    expect(settingsBundle(s.state, { today: TODAY }).restart).toBeNull();
    expect(reportsBundle(s.state, { today: TODAY })?.partial).toEqual({
      month: DEC,
      since: "depuis le 15 décembre",
    });
    expect(start.opening).toBe(50000 * step.accounts.length);
    expect(b.summary.figures.opening).toBe(start.opening);
    // Home's planned margin is Plan's.
    const { ctx } = planBundle(s.state, { today: TODAY, month: DEC });
    const plan = planSummary(planFor(DEC, ctx), openingOf(DEC, ctx.rules));
    expect(plan.opening).toBe(start.opening);
    expect(b.summary.plannedMargin).toBe(plan.margin);
  });

  it("no check-in for a week that ended before the start", () => {
    // Sunday 13's week, reviewed on Monday 14 and Tuesday 15 without a start.
    const bannerOf = (world: typeof WORLD) => {
      const s = new TestStore(
        {
          ...world,
          settings: {
            ...world.settings,
            reminders: { ...world.settings.reminders, weeklyEnabled: true },
          },
        },
        TODAY,
      );
      return checkInBannerOf(
        s.state,
        addDays(TODAY, -1),
        new Date("2026-12-14T09:00:00.000Z"),
      );
    };
    expect(bannerOf(WORLD)).not.toBeNull();
    expect(
      bannerOf({
        ...WORLD,
        rules: [{ fromMonth: DEC, startDay: 5, start: startOn("2026-12-14") }],
      }),
    ).toBeNull();
  });
});
