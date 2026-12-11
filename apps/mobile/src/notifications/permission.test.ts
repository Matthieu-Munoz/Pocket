// The permission flow (patterns.md § Permission; settings.md § States).
import { DEFAULT_REMINDERS } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  permissionOf,
  permissionRow,
  shouldExplain,
  switchChecked,
  toggleReminder,
} from "./permission";

describe("permissionOf", () => {
  it("reads Android's answer", () => {
    expect(
      permissionOf({ status: "granted", granted: true, canAskAgain: true }),
    ).toBe("granted");
    expect(
      permissionOf({
        status: "undetermined",
        granted: false,
        canAskAgain: true,
      }),
    ).toBe("undetermined");
    // Android 13+ answers `denied` before it has ever asked: while it can
    // still ask, Pocket counts it as not asked yet.
    expect(
      permissionOf({ status: "denied", granted: false, canAskAgain: true }),
    ).toBe("undetermined");
    expect(
      permissionOf({ status: "denied", granted: false, canAskAgain: false }),
    ).toBe("denied");
  });

  it("once refused, denied reads as denied though Android could ask once more", () => {
    const denied = { status: "denied", granted: false, canAskAgain: true };
    expect(permissionOf(denied, true)).toBe("denied");
    expect(permissionRow(permissionOf(denied, true))?.does).toBe("settings");
    // Allowed later from Android's settings: granted, refusal or not.
    expect(
      permissionOf(
        { status: "granted", granted: true, canAskAgain: true },
        true,
      ),
    ).toBe("granted");
  });
});

describe("the explanation dialog", () => {
  const base = {
    permission: "undetermined" as const,
    setupDone: true,
    explained: false,
    onHome: true,
  };

  it("over Home once setup is finished (on the phone or the web), undecided, once", () => {
    expect(shouldExplain(base)).toBe(true);
    expect(shouldExplain({ ...base, explained: true })).toBe(false);
  });

  it("never at first launch (setup not finished) nor away from Home", () => {
    expect(shouldExplain({ ...base, setupDone: false })).toBe(false);
    expect(shouldExplain({ ...base, onHome: false })).toBe(false);
  });

  it("not when Android has already answered (or below Android 13)", () => {
    expect(shouldExplain({ ...base, permission: "granted" })).toBe(false);
    expect(shouldExplain({ ...base, permission: "denied" })).toBe(false);
  });

  it("not before the phone knows (no permission read yet)", () => {
    expect(shouldExplain({ ...base, permission: null })).toBe(false);
  });
});

describe("Réglages' permission row", () => {
  it("granted: none", () => {
    expect(permissionRow("granted")).toBeNull();
  });

  it("not asked yet: Autoriser opens the system prompt", () => {
    expect(permissionRow("undetermined")).toEqual({
      text: "Les notifications sont désactivées pour Pocket.",
      action: "Autoriser",
      does: "ask",
    });
  });

  it("refused: Ouvrir les réglages", () => {
    expect(permissionRow("denied")).toEqual({
      text: "Les notifications sont désactivées pour Pocket.",
      action: "Ouvrir les réglages",
      does: "settings",
    });
  });
});

describe("the switches", () => {
  it("reflect reality: off while notifications aren't allowed", () => {
    expect(switchChecked(true, "granted")).toBe(true);
    expect(switchChecked(false, "granted")).toBe(false);
    expect(switchChecked(true, "denied")).toBe(false);
    expect(switchChecked(true, "undetermined")).toBe(false);
  });

  it("turning one off stores it", () => {
    expect(toggleReminder("daily", false, "granted")).toEqual({
      patch: { dailyEnabled: false },
      open: null,
    });
  });

  it("turning one on stores it; undecided asks once more, refused opens the settings", () => {
    expect(toggleReminder("weekly", true, "granted")).toEqual({
      patch: { weeklyEnabled: true },
      open: null,
    });
    expect(toggleReminder("close", true, "undetermined")).toEqual({
      patch: { closeEnabled: true },
      open: "ask",
    });
    expect(toggleReminder("daily", true, "denied")).toEqual({
      patch: { dailyEnabled: true },
      open: "settings",
    });
  });

  it("a switch shown off while denied turns on (it stays usable)", () => {
    const enabled = DEFAULT_REMINDERS.dailyEnabled;
    expect(switchChecked(enabled, "denied")).toBe(false);
    expect(toggleReminder("daily", true, "denied").open).toBe("settings");
  });
});
