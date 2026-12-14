import type { LocalState } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { firstRunHref } from "./first-run-gate";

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

describe("firstRunHref", () => {
  it("never opens Premiers pas on a store without settings before a pull went through (a new browser)", () => {
    expect(firstRunHref(withSettings(null), false)).toBeNull();
  });

  it("opens Premiers pas once the pull went through and setup hasn't begun", () => {
    expect(firstRunHref(withSettings(null), true)).toBe("/setup/start-day");
  });

  it("opens Premiers pas from the Pocket's own settings record, pulled or not", () => {
    expect(firstRunHref(withSettings(fresh), false)).toBe("/setup/start-day");
  });

  it("stays on the page once setup is done", () => {
    expect(firstRunHref(world, true)).toBeNull();
  });
});
