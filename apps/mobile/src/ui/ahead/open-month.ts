// A coming month row opens that month's plan, line by line: Home's
// future-month view (ahead.md § Interactions). Home keeps its month as its
// own state (it isn't the month Activity and Plan share), so the row leaves
// a one-time request that Home takes when it sees it (`useRequestedMonth`).
import type { MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect } from "react";
import { focusedTab } from "../bars/chrome-store";
import { sessionStore, useSessionStore } from "../session-store";

/** The month a coming month row asked Home to show; null once taken. */
export const requestedMonth = sessionStore<MonthKey | null>(null);

export function openComingMonth(month: MonthKey): void {
  requestedMonth.set(month);
  router.navigate("/");
}

/** The tab that opened À venir, for Android Back (RC26, AP-14). */
export type AheadOrigin = "/" | "/accounts";

/** Where Back from À venir returns; null when Plan opened it itself. */
export const aheadOrigin = sessionStore<AheadOrigin | null>(null);

// Leaving the Plan tab (the dock, another tab's link) forgets who opened
// À venir: coming back later, Back stays on Plan instead of jumping to a
// tab long left. Set before the move to Plan, the origin survives it.
focusedTab.subscribe(() => {
  const tab = focusedTab.get();
  if (tab !== null && tab !== "plan") aheadOrigin.set(null);
});

/**
 * Carry the selected pot or loan through every forecast month. À venir is a
 * view of the Plan tab (ahead.md:7), opened from Home (no projection) or
 * from Comptes' _Voir la projection_ (a pot or a loan): Back returns there.
 */
export function openProjection(
  projection?: string,
  from: AheadOrigin = projection ? "/accounts" : "/",
): void {
  aheadOrigin.set(from);
  router.navigate({ pathname: "/plan", params: { view: "ahead", projection } });
}

/**
 * Android Back on À venir: the Plan tab goes back to its lines, then, when
 * another tab opened À venir, that tab shows again. The header arrow is
 * Plan's lines only (`aheadToLines`).
 */
export function backFromAhead(): void {
  const from = aheadOrigin.get();
  aheadToLines();
  if (from) router.navigate(from);
}

/** The header arrow, _Ouvrir le plan_: Plan's lines, the origin forgotten. */
export function aheadToLines(): void {
  aheadOrigin.set(null);
  router.setParams({ view: "lines", projection: undefined });
}

/** Hands the pending request to `onOpen` once, then clears it. */
export function takeRequestedMonth(onOpen: (month: MonthKey) => void): void {
  const month = requestedMonth.get();
  if (month === null) return;
  requestedMonth.set(null);
  onOpen(month);
}

/** Home: shows the month a coming month row asked for. */
export function useRequestedMonth(onOpen: (month: MonthKey) => void): void {
  const [month] = useSessionStore(requestedMonth);
  useEffect(() => {
    if (month !== null) takeRequestedMonth(onOpen);
  }, [month, onOpen]);
}
