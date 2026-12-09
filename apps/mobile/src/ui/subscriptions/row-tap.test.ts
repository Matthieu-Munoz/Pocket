import { describe, expect, it } from "vitest";
import { subscriptionRowTap, subscriptionsRoute } from "./row-tap";

// Abonnements pushed from a line editor's _Voir tous les abonnements_: that
// line's row goes back to the editor already open, never a second editor on
// top of it. Any other row pushes its editor, as from Plan.
describe("subscriptionsRoute (the editor's link)", () => {
  it("names the line whose editor opened the page", () => {
    expect(subscriptionsRoute("l1")).toEqual({
      pathname: "/subscriptions",
      params: { from: "l1" },
    });
  });

  it("a new line (no id yet) opens the page as Plan does", () => {
    expect(subscriptionsRoute(null)).toEqual({ pathname: "/subscriptions" });
  });
});

describe("subscriptionRowTap", () => {
  it("the editor's own line goes back to it", () => {
    expect(
      subscriptionRowTap({ lineId: "l1", from: "l1", canGoBack: true }),
    ).toEqual({ kind: "back" });
  });

  it("another line pushes its editor", () => {
    expect(
      subscriptionRowTap({ lineId: "l2", from: "l1", canGoBack: true }),
    ).toEqual({ kind: "push", id: "l2" });
  });

  it("opened from Plan (no editor below): every row pushes", () => {
    expect(
      subscriptionRowTap({ lineId: "l1", from: undefined, canGoBack: true }),
    ).toEqual({ kind: "push", id: "l1" });
  });

  it("nothing to go back to (a cold deep link): pushes", () => {
    expect(
      subscriptionRowTap({ lineId: "l1", from: "l1", canGoBack: false }),
    ).toEqual({ kind: "push", id: "l1" });
  });
});
