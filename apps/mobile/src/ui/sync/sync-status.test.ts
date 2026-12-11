import type { Id, Transaction } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { bootstrapFixture, ids, tid } from "@/data/test-fixtures";
import { joinParts, rowContext } from "../activity/days";
import {
  pendingRows,
  rangeSyncView,
  retryPending,
  retryRunner,
  sheetNotice,
  sheetRetry,
  sheetRowOpens,
  syncCounts,
  syncRowText,
  syncSheetOpen,
  syncStatusView,
} from "./sync-status";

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
    // The phone's storage failing before anything was queued: no count to give.
    expect(syncStatusView({ state: "failed", queued: 0, failed: 0 })).toEqual({
      icon: "sync_problem",
      label: "Synchronisation",
      badge: null,
      spinning: false,
      opensSheet: true,
    });
  });

  it("the phone's storage failing says so, never _0 opérations…_", () => {
    // The stored queue still unread: failed with nothing to count.
    expect(
      syncStatusView({
        state: "failed",
        queued: 0,
        failed: 0,
        storageTrouble: true,
      }),
    ).toEqual({
      icon: "sync_problem",
      label: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
      badge: null,
      spinning: false,
      opensSheet: true,
    });
    // What was queued meanwhile failed with it: the badge counts those.
    expect(
      syncStatusView({
        state: "failed",
        queued: 0,
        failed: 2,
        storageTrouble: true,
      }),
    ).toEqual({
      icon: "sync_problem",
      label: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
      badge: { count: 2, tone: "error" },
      spinning: false,
      opensSheet: true,
    });
  });
});

describe("sheetNotice: the sheet's line under its title", () => {
  it("the storage message while the phone's storage fails", () => {
    expect(
      sheetNotice({
        state: "failed",
        queued: 0,
        failed: 0,
        storageTrouble: true,
        unreadable: 3,
      }),
    ).toBe("Le téléphone n’a pas pu l’enregistrer. Réessaie.");
  });
  it("nothing otherwise", () => {
    expect(sheetNotice({ state: "failed", queued: 0, failed: 2 })).toBe(null);
    expect(sheetNotice({ state: "offline", queued: 1, failed: 0 })).toBe(null);
  });
});

describe("the sheet tells the truth (U4): a queued delete is shown as a deletion", () => {
  const b = bootstrapFixture();
  const ctx = rowContext(b);
  const croquettes = b.transactions.find(
    (t) => t.id === ids.transactions.croquettes,
  );
  if (!croquettes) throw new Error("fixture");
  const deleted = { ...croquettes, deletedAt: "2026-12-10T09:00:00.000Z" };
  const old = {
    ...croquettes,
    id: tid("old"),
    date: "2025-06-10",
  } as Transaction;
  const none = () => undefined;

  it("a queued delete of a cached row is listed as a deletion", () => {
    const rows = pendingRows(
      [deleted],
      { [deleted.id]: "queued" } as Record<Id, "queued">,
      none,
      new Set(),
    );
    expect(rows).toEqual([{ tx: deleted, delivery: "queued", deleted: true }]);
    const [row] = rows;
    if (!row) throw new Error("row");
    const text = syncRowText(row, ctx);
    // Two lines, so all of it can be read: the name, then the deletion and
    // its delivery.
    expect(text.lines.map(joinParts)).toEqual([
      "Croquettes",
      "dépense supprimée, pas encore envoyée",
    ]);
    expect(text.spoken).toContain("dépense supprimée, pas encore envoyée");
  });

  it("a queued delete of a fetched older-month row is counted the same way", () => {
    const rows = pendingRows(
      b.transactions,
      { [old.id]: "queued" } as Record<Id, "queued">,
      (id) => (id === old.id ? old : undefined),
      new Set([old.id]),
    );
    expect(rows).toEqual([{ tx: old, delivery: "queued", deleted: true }]);
  });

  it("a fetched row brought back (restore queued) is an ordinary row", () => {
    const rows = pendingRows(
      b.transactions,
      { [old.id]: "queued" } as Record<Id, "queued">,
      (id) => (id === old.id ? old : undefined),
      new Set(),
    );
    expect(rows).toEqual([{ tx: old, delivery: "queued", deleted: false }]);
  });

  it("failed first, then queued; rows it can't name are left out", () => {
    const failed = { ...croquettes, id: tid("f") };
    const rows = pendingRows(
      [deleted, failed],
      {
        [deleted.id]: "queued",
        [failed.id]: "failed",
        [tid("unknown")]: "queued",
      } as Record<Id, "queued" | "failed">,
      none,
      new Set(),
    );
    expect(rows.map((r) => r.tx.id)).toEqual([failed.id, deleted.id]);
  });
});

describe("syncSheetOpen (U4)", () => {
  it("stays open while a retry is sending, closes once nothing is left", () => {
    // Réessayer tapped: the status turns to sending, the row is still there.
    const sending = { state: "sending", queued: 1, failed: 0 } as const;
    expect(syncSheetOpen(true, 1, sending)).toBe(true);
    // Sent: the row leaves.
    const idle = { state: "idle", queued: 0, failed: 0 } as const;
    expect(syncSheetOpen(true, 0, idle)).toBe(false);
    expect(syncSheetOpen(false, 1, sending)).toBe(false);
  });

  it("stays open on a failed status with nothing to list, to offer Réessayer", () => {
    const failed = { state: "failed", queued: 0, failed: 0 } as const;
    expect(syncSheetOpen(true, 0, failed)).toBe(true);
  });
});

describe("sheetRetry: Réessayer whenever the status failed", () => {
  const row = (id: string, delivery: "queued" | "failed") => ({
    tx: { id } as unknown as Transaction,
    delivery,
    deleted: false,
  });
  it("retries the failed rows", () => {
    const status = { state: "failed", queued: 1, failed: 1 } as const;
    expect(
      sheetRetry(status, [row("a", "failed"), row("b", "queued")]),
    ).toEqual({ shown: true, failedIds: ["a"], storage: false });
  });
  it("the phone's storage failing: failed status, rows still queued, Réessayer still shows", () => {
    const status = { state: "failed", queued: 0, failed: 2 } as const;
    expect(sheetRetry(status, [row("a", "queued")])).toEqual({
      shown: true,
      failedIds: [],
      storage: false,
    });
  });
  it("storage in trouble: Réessayer retries the storage, offline included", () => {
    const status = {
      state: "failed",
      queued: 0,
      failed: 0,
      storageTrouble: true,
    } as const;
    expect(sheetRetry(status, [])).toEqual({
      shown: true,
      failedIds: [],
      storage: true,
    });
    expect(
      sheetRetry({ ...status, state: "offline" }, [row("a", "failed")]),
    ).toEqual({ shown: true, failedIds: ["a"], storage: true });
  });
  it("offline with a queue: nothing to retry", () => {
    const status = { state: "offline", queued: 1, failed: 0 } as const;
    expect(sheetRetry(status, [row("a", "queued")]).shown).toBe(false);
  });
});

describe("retryPending: the one Réessayer (sync sheet, close step 2)", () => {
  const deps = (calls: string[]) => ({
    retryStorage: async () => {
      calls.push("storage");
    },
    retryFailed: async (id: Id) => {
      calls.push(`row ${id}`);
    },
    retrySync: async () => {
      calls.push("sync");
    },
  });
  it("the storage first when in trouble, then each failed row, then a sync", async () => {
    const calls: string[] = [];
    await retryPending(
      { storage: true, failedIds: ["a", "b"] as unknown as Id[] },
      deps(calls),
    );
    expect(calls).toEqual(["storage", "row a", "row b", "sync"]);
  });
  it("storage fine, a failed op with no row (a skip): the sync alone", async () => {
    const calls: string[] = [];
    await retryPending({ storage: false, failedIds: [] }, deps(calls));
    expect(calls).toEqual(["sync"]);
  });
});

describe("retryRunner: busy while retrying, a second tap does nothing", () => {
  it("runs once until it settles, then can run again", async () => {
    let finish: () => void = () => {};
    const run = vi.fn(
      () =>
        new Promise<void>((r) => {
          finish = r;
        }),
    );
    const busy: boolean[] = [];
    const retry = retryRunner(
      run,
      (b) => busy.push(b),
      () => {},
    );
    const action = { storage: false, failedIds: [] };
    retry(action);
    retry(action);
    expect(run).toHaveBeenCalledOnce();
    expect(busy).toEqual([true]);
    finish();
    await new Promise((r) => setTimeout(r, 0));
    expect(busy).toEqual([true, false]);
    retry(action);
    expect(run).toHaveBeenCalledTimes(2);
  });
  it("a failure is reported and frees the button", async () => {
    const report = vi.fn();
    const busy: boolean[] = [];
    const retry = retryRunner(
      () => Promise.reject(new Error("nope")),
      (b) => busy.push(b),
      report,
    );
    retry({ storage: true, failedIds: [] });
    await new Promise((r) => setTimeout(r, 0));
    expect(report).toHaveBeenCalledOnce();
    expect(busy).toEqual([true, false]);
  });
});

describe("sheetRowOpens: a failed delete stays actionable", () => {
  const row = (delivery: "queued" | "failed", deleted: boolean) => ({
    tx: { id: "a" } as unknown as Transaction,
    delivery,
    deleted,
  });
  it("an ordinary row opens its transaction", () => {
    expect(sheetRowOpens(row("queued", false))).toBe(true);
    expect(sheetRowOpens(row("failed", false))).toBe(true);
  });
  it("a queued deletion opens nothing; a failed one opens its note", () => {
    expect(sheetRowOpens(row("queued", true))).toBe(false);
    expect(sheetRowOpens(row("failed", true))).toBe(true);
  });
});

describe("syncCounts: the badge counts transactions, as the sheet's rows do", () => {
  it("an upsert then a delete of one row is 1 operation, not 2", () => {
    const status = { state: "offline", queued: 2, failed: 0 } as const;
    const counted = syncCounts(status, { [tid("a")]: "queued" });
    expect(counted).toEqual({ state: "offline", queued: 1, failed: 0 });
    expect(syncStatusView(counted)?.label).toBe(
      "Pas de connexion, 1 opération pas encore envoyée",
    );
    expect(syncStatusView(counted)?.badge).toEqual({
      count: 1,
      tone: "primary",
    });
  });
  it("failed and queued transactions, sent ones left out", () => {
    const status = { state: "failed", queued: 3, failed: 4 } as const;
    expect(
      syncCounts(status, {
        [tid("a")]: "failed",
        [tid("b")]: "failed",
        [tid("c")]: "queued",
        [tid("d")]: "sent",
      }),
    ).toEqual({ state: "failed", queued: 1, failed: 2 });
  });
  it("keeps the other fields (storage trouble)", () => {
    const status = {
      state: "failed",
      queued: 0,
      failed: 0,
      storageTrouble: true,
    } as const;
    expect(syncCounts(status, {})).toEqual(status);
  });
});

describe("storage trouble while offline: the sheet and Réessayer stay reachable", () => {
  const status = {
    state: "offline",
    queued: 0,
    failed: 0,
    storageTrouble: true,
  } as const;
  it("the icon says the storage failed and opens the sheet", () => {
    expect(syncStatusView(status)).toEqual({
      icon: "sync_problem",
      label: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
      badge: null,
      spinning: false,
      opensSheet: true,
    });
  });
  it("the sheet stays open with nothing to list", () => {
    expect(syncSheetOpen(true, 0, status)).toBe(true);
  });
});

describe("rangeSyncView: the segment at the end of the range line (bars spec § Sync status in the range line)", () => {
  it("says nothing online with nothing pending", () => {
    expect(rangeSyncView({ state: "idle", queued: 0, failed: 0 })).toBeNull();
  });

  it("offline: cloud_off _hors ligne_, text only while nothing waits", () => {
    expect(rangeSyncView({ state: "offline", queued: 0, failed: 0 })).toEqual({
      icon: "cloud_off",
      text: "hors ligne",
      error: false,
      opensSheet: false,
    });
  });

  it("offline with a queue: _hors ligne · 2 en attente_, which opens the sheet", () => {
    expect(rangeSyncView({ state: "offline", queued: 2, failed: 0 })).toEqual({
      icon: "cloud_off",
      text: "hors ligne · 2 en attente",
      error: false,
      opensSheet: true,
    });
  });

  it("sending: sync _envoi…_, nothing on tap", () => {
    expect(rangeSyncView({ state: "sending", queued: 1, failed: 0 })).toEqual({
      icon: "sync",
      text: "envoi…",
      error: false,
      opensSheet: false,
    });
  });

  it("failed: sync_problem _3 non envoyées_ in error, which opens the sheet", () => {
    expect(rangeSyncView({ state: "failed", queued: 0, failed: 3 })).toEqual({
      icon: "sync_problem",
      text: "3 non envoyées",
      error: true,
      opensSheet: true,
    });
    expect(rangeSyncView({ state: "failed", queued: 0, failed: 1 })?.text).toBe(
      "1 non envoyée",
    );
  });

  it("failed with nothing to count (the phone's storage): the component's name, never _0_", () => {
    expect(rangeSyncView({ state: "failed", queued: 0, failed: 0 })).toEqual({
      icon: "sync_problem",
      text: "Synchronisation",
      error: true,
      opensSheet: true,
    });
    expect(
      rangeSyncView({
        state: "offline",
        queued: 0,
        failed: 2,
        storageTrouble: true,
      }),
    ).toEqual({
      icon: "sync_problem",
      text: "2 non envoyées",
      error: true,
      opensSheet: true,
    });
  });
});
