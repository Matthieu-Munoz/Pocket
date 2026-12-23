import { describe, expect, it } from "vitest";
import type { RelaySyncStatus } from "@/data/local-store/sync-runner";
import {
  relayRangeView,
  relaySheetView,
  relayStatusWords,
  syncedAtLine,
} from "./relay-status";

const status = (s: Partial<RelaySyncStatus>): RelaySyncStatus => ({
  state: "idle",
  outbox: 0,
  quarantine: 0,
  lastSyncedAt: null,
  error: null,
  ...s,
});

describe("the relay's sync status, as the range line says it", () => {
  it("says nothing when caught up, on the data home, or when another screen speaks", () => {
    expect(relayRangeView(status({}))).toBeNull();
    expect(relayRangeView(status({ state: "local", outbox: 2 }))).toBeNull();
    // Sync turned off elsewhere: local-only's full screen replaces Home.
    expect(relayRangeView(status({ state: "syncOff", outbox: 2 }))).toBeNull();
    // Expired: Home's banner _Reconnecte-toi pour synchroniser_.
    expect(relayRangeView(status({ state: "expired", outbox: 2 }))).toBeNull();
  });

  it("offline, with and without changes waiting", () => {
    expect(relayRangeView(status({ state: "offline", outbox: 3 }))).toEqual({
      icon: "cloud_off",
      text: "hors ligne · 3 en attente",
      error: false,
      opensSheet: true,
    });
    expect(relayRangeView(status({ state: "offline" }))).toEqual({
      icon: "cloud_off",
      text: "hors ligne",
      error: false,
      opensSheet: false,
    });
  });

  it("sending", () => {
    expect(relayRangeView(status({ state: "sending", outbox: 3 }))).toEqual({
      icon: "sync",
      text: "envoi…",
      error: false,
      opensSheet: false,
    });
  });

  it("failed: the unsent count in error, or the component's name with none", () => {
    expect(relayRangeView(status({ state: "failed", outbox: 1 }))).toEqual({
      icon: "sync_problem",
      text: "1 non envoyée",
      error: true,
      opensSheet: true,
    });
    expect(relayRangeView(status({ state: "failed", outbox: 0 }))?.text).toBe(
      "Synchronisation",
    );
  });

  it("records from a newer Pocket open the sheet even when caught up", () => {
    expect(relayRangeView(status({ quarantine: 2 }))).toBeNull();
    expect(
      relayRangeView(status({ state: "offline", quarantine: 2 }))?.opensSheet,
    ).toBe(true);
  });
});

describe("the words", () => {
  it("speaks offline and failed in full", () => {
    expect(relayStatusWords(status({ state: "offline", outbox: 2 }))).toBe(
      "Hors ligne, 2 modifications pas encore envoyées",
    );
    expect(relayStatusWords(status({ state: "failed", outbox: 1 }))).toBe(
      "1 modification n’a pas pu être envoyée.",
    );
    expect(relayStatusWords(status({}))).toBeNull();
  });

  it("Synchronisé à, in Paris time", () => {
    expect(syncedAtLine(null)).toBeNull();
    expect(syncedAtLine("2026-12-13T13:32:10.000Z")).toBe(
      "Synchronisé à 14 h 32",
    );
  });
});

describe("the sheet Pas encore envoyées", () => {
  it("counts the outbox, puts the quarantine line above Réessayer", () => {
    expect(
      relaySheetView(status({ state: "failed", outbox: 3, quarantine: 2 })),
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
    // sync.md § Status sheet: the shared quarantine line, with `info`, one too.
    // A failed pull: never an empty sheet.
    expect(relaySheetView(status({ state: "failed" })).lines).toEqual([
      { icon: "sync_problem", text: "Synchronisation, en échec" },
    ]);
    expect(relaySheetView(status({ quarantine: 1 })).lines).toEqual([
      {
        icon: "info",
        text: "1 élément ne peut pas être lu sur cet appareil. Il est gardé de côté.",
      },
    ]);
    expect(relaySheetView(status({ state: "offline", outbox: 1 }))).toEqual({
      title: "Pas encore envoyées",
      lines: [{ icon: "sync", text: "1 modification pas encore envoyée" }],
      retry: false,
    });
  });
});
