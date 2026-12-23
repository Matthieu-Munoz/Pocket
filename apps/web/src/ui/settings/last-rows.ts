"use client";
// The rows Réglages last showed in this browser: how many devices, and
// which Budget rows, by name. The page draws as many while the store and the
// server answer, so nothing under them moves. A count and those names only:
// no device's name, no address, no amount. Kept here, never sent; for the
// tab only in a browser that isn't remembered, as its key (keys/remember.ts).
import type { Id } from "@pocket/shared";
import { useMemo, useSyncExternalStore } from "react";
import { remembersKey } from "@/keys/remember";
import { forgetLastRows, LAST_ROWS_ITEM } from "./last-rows-item";

const BUDGET_ROWS = ["startDay", "account", "restart"] as const;
export type BudgetRow = (typeof BUDGET_ROWS)[number];
export type LastRows = { devices: number; budget: readonly BudgetRow[] };

/** Never seen here, or not readable: a finished setup, this browser alone. */
const FIRST: LastRows = { devices: 1, budget: ["startDay", "account"] };
/** More devices than this wait as this many. */
const MOST = 12;

export function readLastRows(raw: string): LastRows {
  let kept: { devices?: unknown; budget?: unknown } | null = null;
  try {
    kept = JSON.parse(raw);
  } catch {}
  const { devices, budget } = kept ?? {};
  const names = Array.isArray(budget)
    ? BUDGET_ROWS.filter((row) => budget.includes(row))
    : [];
  return {
    devices:
      Number.isInteger(devices) && (devices as number) > 0
        ? Math.min(devices as number, MOST)
        : FIRST.devices,
    budget: names.length > 0 ? names : FIRST.budget,
  };
}

function stored(): string {
  try {
    return (
      sessionStorage.getItem(LAST_ROWS_ITEM) ??
      localStorage.getItem(LAST_ROWS_ITEM) ??
      ""
    );
  } catch {
    return "";
  }
}

/** Says what `pocketId`'s page shows now, once it does. */
export function noteLastRows(
  pocketId: Id | null,
  shown: Partial<LastRows>,
): void {
  // Whether to remember is the Pocket's: unknown, nothing is kept.
  if (!pocketId) return;
  try {
    const next = JSON.stringify({ ...readLastRows(stored()), ...shown });
    const storage = remembersKey(pocketId) ? localStorage : sessionStorage;
    if (storage.getItem(LAST_ROWS_ITEM) === next) return;
    // The other one's goes: the choice may have changed since.
    forgetLastRows();
    storage.setItem(LAST_ROWS_ITEM, next);
  } catch {
    // Storage refused: the next visit waits as the first one.
  }
}

const still = () => () => {};
const server = () => "";

/** What to wait with. The server knows none of it, and draws the first visit's. */
export function useLastRows(): LastRows {
  const raw = useSyncExternalStore(still, stored, server);
  return useMemo(() => readLastRows(raw), [raw]);
}
