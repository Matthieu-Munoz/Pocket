import { describe, expect, it } from "vitest";
import { navSyncView } from "./nav-sync";

const status = (state: string, unsent = 0) => ({ state, unsent }) as const;

describe("navSyncView (patterns § Sync status, Decision 14)", () => {
  it("says nothing online with everything sent, or without a store", () => {
    expect(navSyncView({ online: true, sync: status("idle") })).toBeNull();
    expect(navSyncView({ online: true, sync: null })).toBeNull();
  });

  it("offline: cloud_off, with the queue in the spoken name", () => {
    expect(navSyncView({ online: false, sync: null })).toEqual({
      icon: "cloud_off",
      label: "Synchronisation, pas de connexion",
      error: false,
      turning: false,
    });
    expect(
      navSyncView({ online: true, sync: status("offline", 2) })?.label,
    ).toBe(
      "Synchronisation, pas de connexion, 2 opérations pas encore envoyées",
    );
    expect(navSyncView({ online: false, sync: status("idle", 1) })?.label).toBe(
      "Synchronisation, pas de connexion, 1 opération pas encore envoyée",
    );
  });

  it("sending, once shown (over 300 ms): sync, turning", () => {
    expect(
      navSyncView({ online: true, sync: status("syncing", 3), sending: true }),
    ).toEqual({
      icon: "sync",
      label: "Synchronisation…",
      error: false,
      turning: true,
    });
    expect(
      navSyncView({ online: true, sync: status("syncing", 3), sending: false }),
    ).toBeNull();
  });

  it("failed: sync_problem in error, with how many couldn't go", () => {
    expect(navSyncView({ online: true, sync: status("failed", 3) })).toEqual({
      icon: "sync_problem",
      label: "Synchronisation, 3 opérations n’ont pas pu être envoyées.",
      error: true,
      turning: false,
    });
    expect(
      navSyncView({ online: true, sync: status("failed", 1) })?.label,
    ).toBe("Synchronisation, 1 opération n’a pas pu être envoyée.");
    expect(
      navSyncView({ online: true, sync: status("failed", 0) })?.label,
    ).toBe("Synchronisation, en échec");
  });

  it("says nothing with sync off or the session gone (their own screens speak)", () => {
    for (const state of ["off", "signedOut"]) {
      expect(navSyncView({ online: false, sync: status(state, 2) })).toBeNull();
    }
  });
});
