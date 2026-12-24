import { describe, expect, it } from "vitest";
import { syncSheetView } from "./sync-sheet";
import { syncSheetOpens } from "./sync-waits";

const status = (s: Partial<Parameters<typeof syncSheetView>[0]>) => ({
  state: "idle" as string | null,
  unsent: 0,
  quarantine: 0,
  ...s,
});

describe("what a press on the sync status opens (patterns § Sync status, decision 18)", () => {
  it("opens when changes wait offline, or something failed", () => {
    expect(syncSheetOpens(status({ state: "offline", unsent: 2 }))).toBe(true);
    expect(syncSheetOpens(status({ state: "failed", unsent: 3 }))).toBe(true);
    // A failed pull has nothing to send, and is worth trying again.
    expect(syncSheetOpens(status({ state: "failed" }))).toBe(true);
    // Records kept aside, with something already said.
    expect(syncSheetOpens(status({ state: "offline", quarantine: 1 }))).toBe(
      true,
    );
  });

  it("stays text with nothing to show", () => {
    expect(syncSheetOpens(status({ state: "offline" }))).toBe(false);
    for (const state of ["idle", "syncing", "sending", "off", "signedOut"])
      expect(syncSheetOpens(status({ state, unsent: 2, quarantine: 1 }))).toBe(
        false,
      );
    expect(syncSheetOpens(status({ state: null }))).toBe(false);
  });
});

describe("the sheet _Pas encore envoyées_", () => {
  it("failed: what couldn't go, what is kept aside, Réessayer", () => {
    expect(
      syncSheetView(status({ state: "failed", unsent: 3, quarantine: 2 })),
    ).toEqual({
      title: "Pas encore envoyées",
      lines: [
        {
          icon: "sync_problem",
          text: "3 modifications n’ont pas pu être envoyées.",
        },
        {
          icon: "info",
          text: "2 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté.",
        },
      ],
      retry: true,
    });
  });

  it("offline: what waits, nothing to retry", () => {
    expect(syncSheetView(status({ state: "offline", unsent: 1 }))).toEqual({
      title: "Pas encore envoyées",
      lines: [{ icon: "sync", text: "1 modification pas encore envoyée" }],
      retry: false,
    });
  });

  it("a failed pull says so: never an empty sheet, nor words of changes that all went", () => {
    expect(syncSheetView(status({ state: "failed" }))).toEqual({
      title: "Synchronisation",
      lines: [{ icon: "sync_problem", text: "Synchronisation, en échec" }],
      retry: true,
    });
  });

  it("all sent meanwhile: nothing is left to say", () => {
    expect(syncSheetView(status({})).lines).toEqual([]);
  });
});
