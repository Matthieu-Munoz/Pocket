// Abonnements from the browser's store (plan, Task WT1): the shared
// `subscriptionsBundle` as the screen's view and usual amounts.
import { type IsoDate, subscriptionsBundle } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { subscriptionsDataFrom } from "./subscriptions-local";

const today = "2026-12-10" as IsoDate;

describe("subscriptionsDataFrom", () => {
  it("lists the example world's subscriptions with their usual amounts", () => {
    const state = stateFromWorld(exampleWorld);
    const data = subscriptionsDataFrom(subscriptionsBundle(state, { today }));
    expect(data.view.kind).not.toBe("none");
    const subs = exampleWorld.lines.filter(
      (l) => l.kind === "bill" && l.subscription && l.archivedAt === null,
    );
    expect(Object.keys(data.amounts).sort()).toEqual(
      subs.map((l) => l.id).sort(),
    );
    for (const l of subs) expect(data.amounts[l.id]).toBe(l.amount);
  });

  it("before setup's start day: the none state", () => {
    const state = stateFromWorld({ ...exampleWorld, rules: [] });
    expect(
      subscriptionsDataFrom(subscriptionsBundle(state, { today })),
    ).toEqual({ view: { kind: "none" }, amounts: {} });
  });
});
