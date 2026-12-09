// A past month the phone's cache doesn't hold (it keeps the current budget
// month and the 12 before it): fetched from the API when Activity shows it.
// A failure (offline included) is a section error with _Réessayer_
// (patterns § Errors: one section failed to load).
import type { Id, MonthKey, Transaction } from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/data/api";
import { sessionSet } from "../session-store";
import { revivedHidden } from "./month-rows";

export type OlderMonth =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; retrying: boolean }
  | { status: "ready"; transactions: Transaction[] };

/**
 * The fetched months' transactions, for the transaction screen opened from
 * one of their rows (the cache doesn't hold them). Kept for the session.
 */
const fetched = new Map<Id, Transaction>();

/** A transaction from a fetched older month, if one was shown. */
export function fetchedTransaction(id: Id): Transaction | undefined {
  return fetched.get(id);
}

/**
 * Fetched rows deleted on this phone, from the list's swipe or the
 * transaction screen: the queue can't take them out of a fetched month's
 * list (the cache doesn't hold them), so the list leaves them out. _Annuler_
 * brings them back.
 */
export const hiddenFetched = sessionSet<Id>();

/** Every page of a month's live transactions (the API pages by 500 at most). */
async function loadMonth(month: MonthKey): Promise<Transaction[]> {
  const all: Transaction[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.transactionsList({
      query: { month, limit: 500, ...(cursor ? { cursor } : {}) },
    });
    all.push(...page.transactions);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  for (const tx of all) fetched.set(tx.id, tx);
  return all;
}

export function useOlderMonth(
  month: MonthKey,
  needed: boolean,
  /** The queue's delivery, read when a fetch lands (`revivedHidden`). */
  delivery: Record<Id, "sent" | "queued" | "failed">,
): { state: OlderMonth; retry: () => void } {
  const [state, setState] = useState<OlderMonth>({ status: "idle" });
  const deliveryNow = useRef(delivery);
  deliveryNow.current = delivery;
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the fetch on _Réessayer_
  useEffect(() => {
    if (!needed) {
      setState({ status: "idle" });
      return;
    }
    let live = true;
    setState((s) =>
      s.status === "error" ? { ...s, retrying: true } : { status: "loading" },
    );
    loadMonth(month).then(
      (transactions) => {
        // A hidden row fetched alive with no delete pending shows again.
        for (const id of revivedHidden(
          hiddenFetched.get(),
          transactions,
          deliveryNow.current,
        ))
          hiddenFetched.remove(id);
        if (live) setState({ status: "ready", transactions });
      },
      () => {
        if (live) setState({ status: "error", retrying: false });
      },
    );
    return () => {
      live = false;
    };
  }, [month, needed, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
