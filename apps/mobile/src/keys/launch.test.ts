import { describe, expect, it } from "vitest";
import { handoverPath, launchAction } from "./launch";

describe("the keys at launch", () => {
  it("waits while key work runs on this phone, whatever it reads", () => {
    for (const phase of ["noKey", "ready", "keyMissing"] as const) {
      expect(
        launchAction({
          signedIn: true,
          phase,
          rotation: null,
          migration: "no",
          busy: true,
        }),
      ).toBe("wait");
    }
  });

  it("a rotation left at its switch goes on with the store gone, never the first run", () => {
    expect(
      launchAction({
        signedIn: true,
        phase: "noKey",
        rotation: "switch",
        migration: "no",
      }),
    ).toBe("resumeRotation");
    expect(
      launchAction({
        signedIn: true,
        phase: "noKey",
        rotation: "commit",
        migration: "no",
      }),
    ).toBe("resumeRotation");
  });

  it("a rotation before its commit needs the store open", () => {
    expect(
      launchAction({
        signedIn: true,
        phase: "ready",
        rotation: "upload",
        migration: "no",
      }),
    ).toBe("resumeRotation");
    expect(
      launchAction({
        signedIn: true,
        phase: "opening",
        rotation: "upload",
        migration: "no",
      }),
    ).toBe("wait");
  });

  it("leaves the restore alone while it has no key: a refused file must not lose the words (SY-55)", () => {
    const at = { signedIn: true, rotation: null, restoring: true } as const;
    for (const phase of ["noKey", "keyMissing"] as const) {
      expect(launchAction({ ...at, phase, migration: "no" })).toBe("none");
    }
    // Never over the owner's data, and the store open as anywhere else.
    expect(launchAction({ ...at, phase: "noKey", migration: "due" })).toBe(
      "migrate",
    );
    expect(launchAction({ ...at, phase: "ready", migration: "no" })).toBe(
      "checkStale",
    );
  });

  it("waits for the saved rotation to be read", () => {
    expect(
      launchAction({
        signedIn: true,
        phase: "noKey",
        rotation: undefined,
        migration: "no",
      }),
    ).toBe("wait");
  });

  it("no key: the first run; the key gone: the restore; open: the stale check", () => {
    expect(
      launchAction({
        signedIn: true,
        phase: "noKey",
        rotation: null,
        migration: "no",
      }),
    ).toBe("firstRun");
    expect(
      launchAction({
        signedIn: true,
        phase: "keyMissing",
        rotation: null,
        migration: "no",
      }),
    ).toBe("restoreKey");
    expect(
      launchAction({
        signedIn: true,
        phase: "ready",
        rotation: null,
        migration: "no",
      }),
    ).toBe("checkStale");
    expect(
      launchAction({
        signedIn: false,
        phase: "noKey",
        rotation: null,
        migration: "no",
      }),
    ).toBe("none");
  });
});

describe("the owner's migration at launch", () => {
  it("a Phase 6 phone with no key migrates, never the first run", () => {
    expect(
      launchAction({
        signedIn: true,
        phase: "noKey",
        rotation: null,
        migration: "due",
      }),
    ).toBe("migrate");
  });

  it("a migration begun goes on, its store open or not", () => {
    for (const phase of ["noKey", "ready"] as const) {
      expect(
        launchAction({
          signedIn: true,
          phase,
          rotation: null,
          migration: "begun",
        }),
      ).toBe("migrate");
    }
  });

  it("waits for the migration's state to be read", () => {
    expect(
      launchAction({
        signedIn: true,
        phase: "noKey",
        rotation: null,
        migration: undefined,
      }),
    ).toBe("wait");
  });
});

describe("a key that came", () => {
  it("moves a stale store under it; otherwise opens the store with it", () => {
    const P = "p";
    expect(
      handoverPath({ open: { pocketId: P, epoch: 1 }, pocketId: P, epoch: 2 }),
    ).toBe("move");
    expect(handoverPath({ open: null, pocketId: P, epoch: 2 })).toBe("start");
    expect(
      handoverPath({ open: { pocketId: P, epoch: 2 }, pocketId: P, epoch: 2 }),
    ).toBe("start");
  });

  it("moves a store whose first envelope was refused, at the same epoch: its key isn't the Pocket's", () => {
    const P = "p";
    expect(
      handoverPath({
        open: { pocketId: P, epoch: 1 },
        pocketId: P,
        epoch: 1,
        refused: true,
      }),
    ).toBe("move");
  });
});

describe("a new Pocket's first envelope at launch", () => {
  const open = {
    signedIn: true,
    phase: "ready",
    rotation: null,
    migration: "no",
  } as const;

  it("not on the relay yet: back to the first run, which sends it", () => {
    expect(launchAction({ ...open, firstEnvelope: "pending" })).toBe(
      "firstRun",
    );
  });

  it("refused (another device made the Pocket's key): pairing", () => {
    expect(launchAction({ ...open, firstEnvelope: "refused" })).toBe("pair");
  });

  it("a migration begun goes first (its own key, its own envelope)", () => {
    expect(
      launchAction({ ...open, migration: "begun", firstEnvelope: "pending" }),
    ).toBe("migrate");
  });

  it("none: the stale check", () => {
    expect(launchAction({ ...open, firstEnvelope: null })).toBe("checkStale");
  });
});
