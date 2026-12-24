// `+native-intent.tsx` (expo-router § Customizing links): the reminders'
// links `pocket://point` and `pocket://cloture` (Phase 6 plan, Decisions:
// Deep links), beside the quick-add shortcut's `pocket://ajouter`. The file
// lives in `src/app`, where every file is a route, so its tests live here.
import type { MonthKey, Settings } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkContext } from "./links";

const local = vi.hoisted(() => ({
  ctx: null as unknown as LinkContext,
  loads: 0,
}));

vi.mock("./link-context", () => ({
  currentLinkContext: async () => {
    local.loads++;
    return local.ctx;
  },
}));

const { redirectSystemPath } = await import("@/app/+native-intent");

const DONE: Pick<Settings, "setupStep" | "setupDoneAt"> = {
  setupStep: "already",
  setupDoneAt: "2026-07-05T10:00:00.000Z",
};

function go(path: string, initial = false) {
  return redirectSystemPath({ path, initial });
}

beforeEach(() => {
  local.loads = 0;
  local.ctx = { settings: DONE, monthToClose: "2026-11" as MonthKey };
});

describe("+native-intent", () => {
  it("pocket://point opens the weekly check-in", async () => {
    expect(await go("pocket://point")).toBe("/check-in");
    expect(await go("pocket:///point", true)).toBe("/check-in");
  });

  it("pocket://cloture opens the close of the earliest past month not closed", async () => {
    expect(await go("pocket://cloture")).toBe("/close/2026-11");
  });

  it("pocket://cloture with every month closed: Home", async () => {
    local.ctx = { settings: DONE, monthToClose: null };
    expect(await go("pocket://cloture")).toBe("/");
  });

  it("Android's notification settings open Réglages, where _Rappels_ is (SY-78)", async () => {
    expect(await go("pocket://rappels", true)).toBe("/settings");
  });

  it("setup not finished: setup, for either", async () => {
    local.ctx = {
      settings: { setupStep: "accounts", setupDoneAt: null },
      monthToClose: null,
    };
    expect(await go("pocket://point")).toBe("/setup/accounts");
    expect(await go("pocket://rappels")).toBe("/setup/accounts");
    expect(await go("pocket://cloture")).toBe("/setup/accounts");
  });

  it("before the phone has any data: the check-in, and Home for the close", async () => {
    local.ctx = { settings: null, monthToClose: null };
    expect(await go("pocket://point")).toBe("/check-in");
    expect(await go("pocket://cloture")).toBe("/");
  });

  it("the shortcut's link reads no data (the keypad's 1,5 s); any other link opens Home (S9)", async () => {
    expect(await go("pocket://ajouter")).toBe("/add?via=shortcut");
    expect(await go("/somewhere/else")).toBe("/");
    expect(local.loads).toBe(0);
  });

  it("a failure opens Home", async () => {
    local.ctx = null as unknown as LinkContext;
    expect(await go("pocket://point")).toBe("/");
  });
});
