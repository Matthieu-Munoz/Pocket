// Abonnements from the browser's store (plan, Task WT1): the shared
// `subscriptionsBundle` as the screen's view.
import { type IsoDate, subscriptionsBundle } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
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

  it("before setup's start day: the none state", () => {
    const state = stateFromWorld({ ...exampleWorld, rules: [] });
    expect(
      subscriptionsViewFrom(subscriptionsBundle(state, { today })),
    ).toEqual({ kind: "none" });
  });
});
