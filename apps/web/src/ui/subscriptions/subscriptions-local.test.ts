// Abonnements from the browser's store (plan, Task WT1): the shared
// `subscriptionsBundle` as the screen's view.
import {
  type IsoDate,
  type MonthKey,
  subscriptionsBundle,
} from "@pocket/shared";
import {
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { subscriptionsViewFrom } from "./subscriptions-local";

const today = "2026-12-10" as IsoDate;

describe("subscriptionsViewFrom", () => {
  it("lists the example world's subscriptions", () => {
    const state = stateFromWorld(exampleWorld);
    const view = subscriptionsViewFrom(subscriptionsBundle(state, { today }));
    if (view.kind !== "list") throw new Error("no subscription");
    const subs = exampleWorld.lines.filter(
      (l) => l.kind === "bill" && l.subscription && l.archivedAt === null,
    );
    expect(view.items.map((i) => i.row.lineId).sort()).toEqual(
      subs.map((l) => l.id).sort(),
    );
  });

  it("a last payment its account's own month moved to janvier: listed and counted", () => {
    const own = ownMonthWorld(2, "2027-01" as MonthKey);
    const state = stateFromWorld({
      ...own,
      lines: own.lines.map((l) =>
        l.id === X.lines.netflix
          ? {
              ...l,
              defaultAccountId: X.accounts.carteTitresRestaurant,
              dueDay: 3,
              endMonth: "2026-12" as MonthKey,
            }
          : l,
      ),
    });
    const view = subscriptionsViewFrom(
      subscriptionsBundle(state, { today: "2027-01-06" as IsoDate }),
    );
    if (view.kind !== "list") throw new Error("no subscription");
    expect(view.items.map((i) => i.row.name)).toContain("Netflix");
    expect(view.totals.count).toBe("3 abonnements");
    expect(view.totals.yearly).toBe("235,36\u00a0€ par an");
  });

  it("before setup's start day: the none state", () => {
    const state = stateFromWorld({ ...exampleWorld, rules: [] });
    expect(
      subscriptionsViewFrom(subscriptionsBundle(state, { today })),
    ).toEqual({ kind: "none" });
  });
});
