import { describe, expect, it } from "vitest";
import { leaveTurnOff, leaveUpload, type ModeNav } from "./nav";

function nav(canDismiss = true): ModeNav & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    canDismiss: () => canDismiss,
    dismissAll: () => calls.push("dismissAll"),
    dismissTo: (href) => calls.push(`dismissTo ${href}`),
    replace: (href) => calls.push(`replace ${href}`),
  };
}

describe("leaving the mode's flows: no step stays behind", () => {
  it("sync turned off with this phone the home: back to Réglages, steps 1 and 2 gone", () => {
    const n = nav();
    leaveTurnOff(n, { home: true });
    expect(n.calls).toEqual(["dismissTo /settings"]);
  });

  it("sync turned off with another home: the 'after' screen alone", () => {
    const n = nav();
    leaveTurnOff(n, { home: false });
    expect(n.calls).toEqual(["dismissAll", "replace /sync/elsewhere"]);
    const alone = nav(false);
    leaveTurnOff(alone, { home: false });
    expect(alone.calls).toEqual(["replace /sync/elsewhere"]);
  });

  it("the upload done: back to Réglages; new words first; the old phone to Home", () => {
    const n = nav();
    leaveUpload(n, { newWords: false, keep: false });
    expect(n.calls).toEqual(["dismissTo /settings"]);
    const words = nav();
    leaveUpload(words, { newWords: true, keep: false });
    expect(words.calls).toEqual(["replace /phrase?first=1"]);
    const keep = nav();
    leaveUpload(keep, { newWords: false, keep: true });
    expect(keep.calls).toEqual(["replace /"]);
  });
});
