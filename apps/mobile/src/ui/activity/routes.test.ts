// The closed summary's _Modifié après clôture_ opens Activity filtered to
// _Ajoutée après clôture_ on top of the summary, so Back returns to it as on
// the web (gate 5c: `router.navigate("/activity")` popped the summary away).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, month } from "@/data/test-fixtures";

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  navigate: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("expo-router", () => ({ router: nav, useIsFocused: () => true }));

const { openAdd, openAfterClose } = await import("./routes");
const { snackbarPanels } = await import("../system/snackbar/panel");
const { addOpened, keypadToCome } = await import("../add/opening");
const { afterCloseFiltersFor } = await import("./filters");

const NOV = month("2026-11");
const nov = bootstrapFixture().closes.find((c) => c.month === NOV);
if (!nov) throw new Error("the fixture has no novembre close");

// G-34: between the tabs and Add's first frame the snackbar dropped to the
// screen's bottom edge, _Annuler_ on the Add button: a second tap there
// undid the expense saved just before.
describe("openAdd", () => {
  beforeEach(() => keypadToCome(368));
  afterEach(addOpened);

  it("lifts the snackbar above the keypad to come, before the route changes", () => {
    let atPush: number | undefined;
    nav.push.mockImplementationOnce(() => {
      atPush = snackbarPanels.get()?.height;
    });
    openAdd();
    expect(nav.push).toHaveBeenCalledWith("/add");
    expect(atPush).toBe(368);
  });

  it("keeps it there until Add says it is open, however many taps", () => {
    openAdd();
    openAdd();
    expect(snackbarPanels.get()?.height).toBe(368);
    addOpened();
    expect(snackbarPanels.get()).toBeNull();
  });
});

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
