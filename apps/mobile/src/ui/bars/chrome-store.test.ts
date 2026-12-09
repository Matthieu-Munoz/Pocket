import { describe, expect, it, vi } from "vitest";
import {
  accessoryFor,
  bottomChromeOf,
  NO_TAB_CHROME,
  reselectHandlers,
  type TabChromeState,
  withTab,
} from "./chrome-store";

const away = (label: string) =>
  withTab(NO_TAB_CHROME, "index", { away: label });

describe("the tabs' chrome state", () => {
  it("starts with no tab away and none hidden", () => {
    for (const tab of ["index", "activity", "plan", "accounts"] as const)
      expect(NO_TAB_CHROME[tab]).toEqual({ away: null, hidden: false });
  });

  it("changes one tab, keeping the same object when nothing changes", () => {
    const s = away("Revenir à décembre");
    expect(s.index.away).toBe("Revenir à décembre");
    expect(s.activity).toBe(NO_TAB_CHROME.activity);
    expect(withTab(s, "index", { away: "Revenir à décembre" })).toBe(s);
  });
});

describe("accessoryFor (bars spec § Back-to-now accessory)", () => {
  it("shows the focused month tab's way back while it is away", () => {
    expect(accessoryFor(away("Revenir à décembre"), "index")).toBe(
      "Revenir à décembre",
    );
  });

  it("shows nothing for another tab, on Comptes, or while the tab hides the chrome", () => {
    const s = away("Revenir à décembre");
    expect(accessoryFor(s, "activity")).toBeNull();
    expect(accessoryFor(s, null)).toBeNull();
    const accounts = withTab(NO_TAB_CHROME, "accounts", { away: "x" });
    expect(accessoryFor(accounts, "accounts")).toBeNull();
    expect(accessoryFor(withTab(s, "index", { hidden: true }), "index")).toBe(
      null,
    );
  });
});

describe("bottomChromeOf (the snackbar's offset)", () => {
  it("says whether the accessory shows and whether the focused tab hides the chrome", () => {
    const s: TabChromeState = withTab(away("Revenir à décembre"), "activity", {
      hidden: true,
    });
    expect(bottomChromeOf(s, "index")).toEqual({
      accessory: true,
      hidden: false,
    });
    expect(bottomChromeOf(s, "activity")).toEqual({
      accessory: false,
      hidden: true,
    });
    expect(bottomChromeOf(s, null)).toEqual({ accessory: false, hidden: true });
  });
});

describe("reselectHandlers", () => {
  it("calls the focused tab's handler, the latest registered", () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = reselectHandlers.set("plan", first);
    reselectHandlers.set("plan", second);
    offFirst();
    expect(reselectHandlers.call("plan")).toBe(true);
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(reselectHandlers.call("accounts")).toBe(false);
  });
});
