import type { Id, Transaction } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { pendingTransactions, syncStatusView } from "./sync-status";

describe("syncStatusView", () => {
  it("hides when everything is sent and online", () => {
    expect(syncStatusView({ state: "idle", queued: 0, failed: 0 })).toBe(null);
  });

  it("offline with nothing queued: cloud_off, a tooltip, no badge", () => {
    expect(syncStatusView({ state: "offline", queued: 0, failed: 0 })).toEqual({
      icon: "cloud_off",
      label: "Pas de connexion",
      badge: null,
      spinning: false,
      opensSheet: false,
    });
  });

  it("offline with a queue: the count in a primary badge, and the sheet", () => {
    expect(syncStatusView({ state: "offline", queued: 2, failed: 0 })).toEqual({
      icon: "cloud_off",
      label: "Pas de connexion, 2 opérations pas encore envoyées",
      badge: { count: 2, tone: "primary" },
      spinning: false,
      opensSheet: true,
    });
    expect(
      syncStatusView({ state: "offline", queued: 1, failed: 0 })?.label,
    ).toBe("Pas de connexion, 1 opération pas encore envoyée");
  });

  it("sending: sync, turning, a tooltip", () => {
    expect(syncStatusView({ state: "sending", queued: 3, failed: 0 })).toEqual({
      icon: "sync",
      label: "Synchronisation…",
      badge: null,
      spinning: true,
      opensSheet: false,
    });
  });

  it("failed: sync_problem with an error badge, and the sheet", () => {
    expect(syncStatusView({ state: "failed", queued: 1, failed: 3 })).toEqual({
      icon: "sync_problem",
      label: "3 opérations n’ont pas pu être envoyées.",
      badge: { count: 3, tone: "error" },
      spinning: false,
      opensSheet: true,
    });
    expect(
      syncStatusView({ state: "failed", queued: 0, failed: 1 })?.label,
    ).toBe("1 opération n’a pas pu être envoyée.");
  });
});

describe("pendingTransactions", () => {
  const tx = (id: string, date: string, createdAt: string) =>
    ({ id, date, createdAt, deletedAt: null }) as unknown as Transaction;
  it("lists the queued and failed transactions, failed first, then newest first", () => {
    const txs = [
      tx("a", "2026-12-08", "2026-12-08T10:00:00Z"),
      tx("b", "2026-12-09", "2026-12-09T10:00:00Z"),
      tx("c", "2026-12-07", "2026-12-07T10:00:00Z"),
      tx("d", "2026-12-10", "2026-12-10T10:00:00Z"),
    ];
    const delivery = {
      a: "queued",
      b: "queued",
      c: "failed",
      d: "sent",
    } as Record<Id, "sent" | "queued" | "failed">;
    expect(pendingTransactions(txs, delivery).map((t) => t.id)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });
});
