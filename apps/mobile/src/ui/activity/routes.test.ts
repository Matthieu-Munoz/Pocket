// The closed summary's _Modifié après clôture_ opens Activity filtered to
// _Ajoutée après clôture_ on top of the summary, so Back returns to it as on
// the web (gate 5c: `router.navigate("/activity")` popped the summary away).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, month } from "@/data/test-fixtures";

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  navigate: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("expo-router", () => ({ router: nav }));

const { openAdd, openAddOn, openAfterClose, openRefund, openTarget } =
  await import("./routes");
const { afterCloseFiltersFor } = await import("./filters");

const NOV = month("2026-11");
const nov = bootstrapFixture().closes.find((c) => c.month === NOV);
if (!nov) throw new Error("the fixture has no novembre close");

describe("openAfterClose", () => {
  beforeEach(() => {
    nav.push.mockClear();
    nav.navigate.mockClear();
  });

  it("pushes the month's after-close list over the summary: Back comes back to it", () => {
    openAfterClose(nov);
    expect(nav.push).toHaveBeenCalledWith({
      pathname: "/after-close/[month]",
      params: { month: "2026-11" },
    });
    expect(nav.navigate).not.toHaveBeenCalled();
  });
});

describe("openAdd", () => {
  it("navigates, so a double tap doesn't stack two Add screens", () => {
    nav.push.mockClear();
    openAdd();
    expect(nav.navigate).toHaveBeenCalledWith("/add");
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("an operation's ways out", () => {
  beforeEach(() => {
    nav.push.mockClear();
    nav.navigate.mockClear();
  });

  it("Add on a line, a type and a day; today's day and an expense go unsaid", () => {
    openAddOn({
      line: "l1" as never,
      type: "income",
      date: "2026-11-30" as never,
    });
    expect(nav.navigate).toHaveBeenLastCalledWith({
      pathname: "/add",
      params: { type: "income", line: "l1", date: "2026-11-30" },
    });
    openAddOn({ type: "expense", date: null });
    expect(nav.navigate).toHaveBeenLastCalledWith({
      pathname: "/add",
      params: {},
    });
  });

  it("Rembourser opens Add on the purchase", () => {
    openRefund("t1" as never);
    expect(nav.push).toHaveBeenCalledWith({
      pathname: "/add",
      params: { refund: "t1" },
    });
  });

  it("a line in its month, an account, a pot, a loan", () => {
    openTarget({ kind: "line", id: "l1" as never, month: NOV });
    expect(nav.push).toHaveBeenLastCalledWith({
      pathname: "/line/[id]",
      params: { id: "l1", month: NOV },
    });
    for (const kind of ["account", "pot", "loan"] as const)
      openTarget({ kind, id: "x1" as never });
    expect(
      JSON.stringify([
        ...nav.push.mock.calls,
        ...nav.navigate.mock.calls,
      ]).match(/x1/g),
    ).toHaveLength(3);
  });
});

describe("afterCloseFiltersFor", () => {
  it("the month's close gives the _Ajoutée après clôture_ filter from its closedAt", () => {
    expect(afterCloseFiltersFor([nov], NOV)?.afterClose).toEqual({
      month: NOV,
      since: nov.closedAt,
    });
  });

  it("a month with no close (reopened since, or never closed): nothing to filter", () => {
    expect(afterCloseFiltersFor([nov], month("2026-10"))).toBeNull();
    expect(
      afterCloseFiltersFor(
        [{ ...nov, reopenedAt: "2026-12-09T10:00:00.000Z" as never }],
        NOV,
      ),
    ).toBeNull();
  });
});
