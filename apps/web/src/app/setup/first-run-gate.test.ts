import type { LocalState } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { firstRunHref as hrefIn } from "@/ui/tour/first-run-href";
import { isFirstRun } from "./first-run-gate";

const world = stateFromWorld(exampleWorld);

/** The world with its settings record swapped (or gone: a part-pulled store). */
function withSettings(settings: Record<string, unknown> | null): LocalState {
  return {
    ...world,
    all: ((kind: string) =>
      kind === "settings"
        ? settings
          ? [settings]
          : []
        : world.all(kind as never)) as LocalState["all"],
  };
}

const fresh = {
  ...world.all("settings")[0],
  setupStep: "start-day",
  setupDoneAt: null,
};

/** The tour was finished or skipped in this browser. */
const SEEN = { tour: true, later: false };
const firstRunHref = (
  state: LocalState,
  pulled: boolean,
  pathname?: string,
  device = SEEN,
) => (isFirstRun(state, pulled, pathname) ? hrefIn(device) : null);

describe("firstRunHref", () => {
  it("never opens Premiers pas on a store without settings before a pull went through (a new browser)", () => {
    expect(firstRunHref(withSettings(null), false)).toBeNull();
  });

  it("opens Premiers pas once the pull went through and setup hasn't begun", () => {
    expect(firstRunHref(withSettings(null), true)).toBe("/setup/start-day");
  });

  it("never opens it before a complete pull, even from a settings record (the rest may not be in yet)", () => {
    expect(firstRunHref(withSettings(fresh), false)).toBeNull();
    expect(firstRunHref(withSettings(fresh), true)).toBe("/setup/start-day");
  });

  it("leaves the device's own pages alone (the 12 words, Réglages with Appareils): they're this browser's, not the budget's", () => {
    for (const path of ["/phrase", "/phrase/kit", "/settings"]) {
      expect(firstRunHref(withSettings(null), true, path), path).toBeNull();
    }
    expect(firstRunHref(withSettings(null), true, "/plan")).toBe(
      "/setup/start-day",
    );
    // The web has no /pair page (WX15): nothing to leave alone there.
    expect(firstRunHref(withSettings(null), true, "/pair")).toBe(
      "/setup/start-day",
    );
    expect(firstRunHref(withSettings(null), true, "/phrases")).toBe(
      "/setup/start-day",
    );
  });

  it("stays on the page once setup is done", () => {
    expect(firstRunHref(world, true)).toBeNull();
  });

  it("opens the tour first, once per browser (onboarding design § Who sees what)", () => {
    const device = { tour: false, later: false };
    expect(firstRunHref(withSettings(null), true, "/", device)).toBe("/tour");
    expect(firstRunHref(withSettings(fresh), true, "/plan", device)).toBe(
      "/tour",
    );
    expect(firstRunHref(withSettings(null), false, "/", device)).toBeNull();
    for (const path of ["/phrase", "/settings"])
      expect(firstRunHref(withSettings(null), true, path, device)).toBeNull();
  });

  it("never stops a Pocket whose setup is begun or done, on a second device either", () => {
    const device = { tour: false, later: false };
    expect(firstRunHref(world, true, "/", device)).toBeNull();
    expect(
      firstRunHref(
        withSettings({ ...fresh, setupStep: "accounts" }),
        true,
        "/",
        device,
      ),
    ).toBeNull();
  });

  it("stays quiet for the session once Plus tard was said", () => {
    expect(
      firstRunHref(withSettings(null), true, "/", { tour: true, later: true }),
    ).toBeNull();
  });
});
